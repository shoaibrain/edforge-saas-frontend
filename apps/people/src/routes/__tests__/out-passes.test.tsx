import type * as AbacModule from '@edforge/abac'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import OutPassesView from '../residence/out-passes'

const state = vi.hoisted(() => ({ personas: ['warden'] as string[], admin: false, staffId: 'st-head' as string, decided: [] as unknown[], headTakes: false, refusal: undefined as unknown, reread: vi.fn() }))
const ready = <T,>(data: T) => ({ state: 'ready', data, refetch: vi.fn() })
const pass = (leaveId: string, status: string, studentName: string, extra = {}) => ({
  leaveId, status, studentName, studentId: leaveId, residenceId: 'r1', reason: 'Dentist', destination: 'Ridgeton Center',
  expectedOut: '2027-02-11T17:00:00Z', expectedReturn: '2027-02-11T20:00:00Z', createdAt: '2027-02-10T17:00:00Z', overdue: false, ...extra,
})

vi.mock('@edforge/abac', async (actual) => ({
  ...(await actual<typeof AbacModule>()),
  useIsTenantAdmin: () => state.admin,
  usePersonas: () => state.personas,
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useOwnAccount: () => ready({ staffId: state.staffId }),
  useResidences: () => ready([{ residenceId: 'r1', name: 'Girls’ residence', isActive: true, wardenStaffIds: ['st-head'] }]),
  useResidenceRooms: () => ready({ rooms: [] }),
  useStudentList: () => ({ state: 'ready', rows: [], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  usePasses: () => ({ state: 'ready', refetch: state.reread, data: [pass('p1', 'requested', 'Rosa Shepherd'), pass('p2', 'out', 'Summer Porter', { overdue: true })] }),
  useDecidePass: () => ({
    mutateAsync: (body: unknown) => {
      state.decided.push(body)
      return state.refusal ? Promise.reject(state.refusal) : Promise.resolve()
    },
    isPending: false,
  }),
  useMarkPassOut: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarkPassReturned: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('../residence/useHeadTakes', () => ({ useHeadTakes: () => state.headTakes }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }), useSchoolToday: () => '2027-02-10' }))

describe('Weekend passes: who sees what', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['warden'], admin: false, staffId: 'st-head', decided: [], headTakes: false, refusal: undefined })
  })

  it('lets the organization admin agree to a pass', async () => {
    Object.assign(state, { personas: ['admin'], admin: true })
    render(<OutPassesView />)
    expect(screen.getByText('Late back')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    fireEvent.click(await screen.findByRole('button', { name: 'Let Rosa go' }))
    await waitFor(() => expect(state.decided).toEqual([{ leaveId: 'p1', decision: 'approve' }]))
  })

  it('reads the passes again, and reports no failed save, when a parent has yet to agree', async () => {
    Object.assign(state, { personas: ['admin'], admin: true, refusal: { response: { status: 409, data: { code: 'RESIDENTIAL_LEAVE_AWAITING_FAMILY' } } } })
    render(<OutPassesView />)
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    fireEvent.click(await screen.findByRole('button', { name: 'Let Rosa go' }))
    await waitFor(() => expect(state.reread).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sends one decision for a double press', async () => {
    Object.assign(state, { personas: ['admin'], admin: true })
    render(<OutPassesView />)
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    const go = await screen.findByRole('button', { name: 'Let Rosa go' })
    fireEvent.click(go)
    fireEvent.click(go)
    await waitFor(() => expect(state.decided).toHaveLength(1))
  })

  // The server admits the administration only when a request is decided.
  it('lets a residence head mark students back but offers no yes or no', async () => {
    render(<OutPassesView />)
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    expect(await screen.findByText('Weekend pass')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /let|say no/i })).not.toBeInTheDocument()
  })

  it('lets the residence head agree once the school has that switched on', async () => {
    state.headTakes = true
    render(<OutPassesView />)
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    expect(await screen.findByRole('button', { name: 'Let Rosa go' })).toBeInTheDocument()
  })

  it('shows the principal the passes with no decision to make', async () => {
    Object.assign(state, { personas: ['principal'], staffId: 'st-other' })
    render(<OutPassesView />)
    fireEvent.click(screen.getByText('Rosa Shepherd'))
    expect(await screen.findByText('Weekend pass')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /let|say no/i })).not.toBeInTheDocument()
  })

  it.each(['teacher', 'parent', 'student', 'nurse', 'accountant'])('gives a %s nothing about who is out', (persona) => {
    Object.assign(state, { personas: [persona], staffId: 'st-other' })
    render(<OutPassesView />)
    expect(screen.queryByText('Summer Porter')).not.toBeInTheDocument()
    expect(screen.queryByText('Rosa Shepherd')).not.toBeInTheDocument()
  })
})
