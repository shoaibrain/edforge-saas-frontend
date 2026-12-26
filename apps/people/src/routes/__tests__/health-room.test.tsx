import type * as AbacModule from '@edforge/abac'
import type * as HooksModule from '@edforge/api-client/hooks'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import HealthRoomRoute from '../residence/health-room'

const state = vi.hoisted(() => ({
  personas: ['nurse'] as string[],
  asked: { day: true, medicine: true },
  saved: [] as unknown[],
  off: false,
  lost: false,
}))

const written = { visitId: 'v1', studentId: 's1', studentName: 'Ashley Greene', gradeLevel: '7', arrivedAt: '2027-02-10T10:20:00Z', leftAt: null, status: 'resting' }
const unwritten = { ...written, visitId: 'v2', studentId: 's2', studentName: 'Ryan Miller', gradeLevel: '5', arrivedAt: '2027-02-10T10:45:00Z', status: 'not_written' }
const reason = { why: 'headache', whyNote: null, done: ['rested'], then: 'stays_to_rest', family: null }

vi.mock('@edforge/abac', async (actual) => ({ ...(await actual<typeof AbacModule>()), usePersonas: () => state.personas }))
vi.mock('@edforge/api-client/hooks', async (actual) => {
  const real = await actual<typeof HooksModule>()
  const ready = (data: unknown) => ({ state: 'ready', data, refetch: vi.fn() })
  const none = (kind: string) => ({ state: kind, data: undefined, refetch: vi.fn() })
  return {
    ...real,
    // The server's own cut: only the nurse's list carries reasons.
    useHealthDay: (_school: string, { canRead }: { canRead?: boolean }) => {
      state.asked.day = !!canRead
      if (!canRead) return none('refused')
      if (state.off) return none('off')
      const full = state.personas.includes('nurse')
      const open = full ? [{ ...written, ...reason }, { ...unwritten, why: null, whyNote: null, done: [], then: null, family: null }] : [written, unwritten]
      return ready({ date: '2027-02-10', view: full ? 'full' : 'limited', open, earlier: [], totalToday: 2 })
    },
    useMedicineDue: (_school: string, { canRead }: { canRead?: boolean }) => {
      state.asked.medicine = !!canRead
      return canRead
        ? ready({ items: [{ orderId: 'o1', studentId: 's3', studentName: 'Blake Bennett', gradeLevel: '10', medicine: 'Inhaler', dose: '2 puffs', instructions: null, writtenBy: 'family', dueTime: '12:30', given: [] }] })
        : none('refused')
    },
    useHealthVisit: (_school: string, visitId?: string) => (visitId ? ready({ ...written, ...reason }) : none('loading')),
    useRecordVisit: () => ({
      // A lost reply: the server kept the first save, and hands that one back to the retry.
      mutateAsync: async () => {
        if (state.lost) {
          state.lost = false
          throw new Error('Network error')
        }
        return { visitId: 'v9', family: null }
      },
      isPending: false,
    }),
    useUpdateVisit: () => ({ mutateAsync: async (input: object) => {
        state.saved.push(input)
        return { family: 'familyMessage' in input ? {} : null }
      }, isPending: false }),
    useGiveDose: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useStudentList: () => ({ state: 'ready', rows: [{ studentId: 's4', firstName: 'Lucy', lastName: 'James', currentGradeLevel: '6' }] }),
  }
})
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }) }))

describe('Health room', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['nurse'], asked: { day: true, medicine: true }, saved: [], off: false, lost: false })
  })

  it('shows the nurse who is here, why, the medicine and one filled button', () => {
    const { container } = render(<HealthRoomRoute />)
    expect(screen.getByRole('heading', { name: 'Ashley and Ryan are with you. Ryan’s visit isn’t written yet.' })).toBeInTheDocument()
    expect(screen.getByText('Grade 7 · Headache')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log Ryan’s visit' })).toBeInTheDocument()
    expect(screen.getByText('Medicine at school today')).toBeInTheDocument()
    expect(container.querySelectorAll('ul .ef-btn.filled')).toHaveLength(1)
  })

  it('tells the family the words shown, and nothing before the reason', async () => {
    render(<HealthRoomRoute />)
    fireEvent.click(screen.getByRole('button', { name: 'Log Ryan’s visit' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Back to class' }))
    expect(screen.getByText('Say why the student came before what happens next.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(state.saved).toEqual([])
    fireEvent.click(screen.getByRole('radio', { name: 'Injury' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cleaned and bandaged' }))
    const words = 'Ryan came to the health room at 10:45 AM: injury. What was done: cleaned and bandaged. Ryan is going back to class.'
    expect(screen.getByText(`“${words}”`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save and tell the family' }))
    await waitFor(() => expect(state.saved).toEqual([{ visitId: 'v2', why: 'injury', done: ['cleaned_bandaged'], then: 'back_to_class', familyMessage: words.replace(' AM', '\u00a0AM') }]))
  })

  it('writes what was added onto the first save when the reply to it was lost', async () => {
    state.lost = true
    render(<HealthRoomRoute />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Log a visit' })[0])
    fireEvent.click(await screen.findByRole('button', { name: /Lucy James/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Fever' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('alert')
    fireEvent.click(screen.getByRole('radio', { name: 'Going home' }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(state.saved).toEqual([expect.objectContaining({ visitId: 'v9', why: 'fever', then: 'going_home', familyMessage: expect.stringContaining('fever') })]))
  })

  it.each(['principal', 'vice-principal'])('shows a %s who and since when, with no reason, medicine or buttons', (persona) => {
    state.personas = [persona]
    render(<HealthRoomRoute />)
    expect(screen.getByRole('heading', { name: 'Ashley and Ryan are in the health room.' })).toBeInTheDocument()
    expect(screen.queryByText(/Headache|Rested|Inhaler/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Log|Change|Has left|has left|Give/ })).not.toBeInTheDocument()
    expect(state.asked.medicine).toBe(false)
  })

  it('opens an admin’s list without reasons, and reads one visit only when it is opened', async () => {
    state.personas = ['admin']
    render(<HealthRoomRoute />)
    expect(screen.queryByText(/Headache/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change Ashley’s visit' }))
    expect(await screen.findByRole('radio', { name: 'Headache', checked: true })).toBeInTheDocument()
  })

  it.each(['warden', 'teacher', 'staff', 'accountant', 'counselor', 'parent', 'student', 'driver', 'helper', 'librarian'])('asks nothing and shows nothing to a %s', (persona) => {
    state.personas = [persona]
    render(<HealthRoomRoute />)
    expect(screen.getByText('You cannot see the health room')).toBeInTheDocument()
    expect(screen.queryByText(/Ashley|Ryan|Blake/)).not.toBeInTheDocument()
    expect(state.asked).toEqual({ day: false, medicine: false })
  })

  it('says when the school has not turned it on', () => {
    state.off = true
    render(<HealthRoomRoute />)
    expect(screen.getByText('The health room is not turned on for this school')).toBeInTheDocument()
  })
})
