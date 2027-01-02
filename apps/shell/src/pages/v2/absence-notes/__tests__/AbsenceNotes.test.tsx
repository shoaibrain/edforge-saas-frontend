import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
import { NotesView } from '../NotesView'
import { QueueView } from '../QueueView'
import { consentHold } from '../model'

const state = vi.hoisted(() => ({ items: [] as unknown[], stale: false, absences: 'ready', queue: [] as unknown[], readOnly: false, consents: new Map<string, unknown[]>(), consentsFailed: false, queueState: 'ready', done: [] as unknown[], doneState: 'ready' }))
const mutate = vi.hoisted(() => vi.fn())

vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  useSchoolAbsences: () => ({ state: state.absences, stale: state.stale, data: state.absences === 'ready' ? { items: state.items, readAt: 0 } : undefined, refetch: vi.fn() }),
  useSectionsSummary: () => ({ state: 'ready', data: { items: [] }, refetch: vi.fn() }),
  useSchoolDay: () => ({ state: 'ready', data: { sectionCompletion: { sections: [] } }, refetch: vi.fn() }),
  useAbsenceNoteTemplate: () => ({ state: 'ready', data: { body: '{studentFirstName} {date}', language: 'en', approvedAt: '2027-01-22T00:00:00Z' }, refetch: vi.fn() }),
  useRecipients: () => ({ rows: [], state: 'ready', refetch: vi.fn() }),
  useSaveAbsenceNoteTemplate: () => ({ mutate, isPending: false, isError: false }),
  useCheckAbsenceNotes: () => ({ mutate, isError: false }),
  useTextConsents: () => ({ byStudent: state.consents, failed: state.consentsFailed, refetch: vi.fn() }),
  useQueueAbsenceNotes: () => ({ mutate, isPending: false, isError: false }),
  useAbsenceNoteQueue: () => ({ state: state.queueState, stale: state.stale, data: { items: state.queue, readOnly: state.readOnly }, refetch: vi.fn() }),
  useMarkAbsenceNote: () => ({ mutate, isPending: false }),
  useAbsenceNoteDone: () => ({ state: state.doneState, stale: false, data: state.doneState === 'ready' ? state.done : undefined, refetch: vi.fn() }),
}))
vi.mock('../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [], activeSchool: { name: 'Alder Ridge School' } }) }))
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ data: { yearId: 'y' }, isLoading: false }) }))

const notes = (sends: boolean) => render(<NotesView schoolId="sc" date="2027-02-10" sends={sends} writes={sends} mine={false} onOpenQueue={() => {}} />)

beforeEach(() => {
  cleanup()
  mutate.mockClear()
  Object.assign(state, { items: [], stale: false, absences: 'ready', queue: [], readOnly: false, consents: new Map(), consentsFailed: false, queueState: 'ready', done: [], doneState: 'ready' })
  localStorage.clear()
})

describe('today’s absence notes', () => {
  it('says everyone is in only on a fresh read', () => {
    notes(true)
    expect(screen.getByText('Everyone is in school today')).toBeTruthy()
    cleanup()
    state.stale = true
    notes(true)
    expect(screen.queryByText('Everyone is in school today')).toBeNull()
  })

  it('does not say everyone is in when children are only excused', () => {
    state.items = [{ studentId: 'a', studentName: 'Zoe Lee', status: 'excused', classroomName: 'Grade 1' }]
    notes(true)
    expect(screen.queryByText('Everyone is in school today')).toBeNull()
    expect(screen.getByText('No absent children need a note')).toBeTruthy()
    expect(screen.getByText(/1 child is excused, so no note goes to that family/)).toBeTruthy()
  })

  it('tells a teacher of an excused child, not that none is marked absent', () => {
    state.items = [{ studentId: 'a', studentName: 'Zoe Lee', status: 'excused', classroomName: 'Grade 1' }]
    render(<NotesView schoolId="sc" date="2027-02-10" sends={false} writes={false} mine onOpenQueue={() => {}} />)
    expect(screen.queryByText('No children in your classes are marked absent')).toBeNull()
    expect(screen.getByText('No children in your classes need a note')).toBeTruthy()
  })

  it('leaves out a child whose class the dry run finds unfinished', () => {
    state.items = [
      { studentId: 'a', studentName: 'Zoe Lee', status: 'absent', classroomName: 'Grade 1' },
      { studentId: 'b', studentName: 'Theo Hunt', status: 'absent', classroomName: 'Grade 2' },
    ]
    mutate.mockImplementationOnce((_body, options) => options.onSuccess({ recipients: [{ studentId: 'b', reason: 'register_not_final' }] }))
    notes(true)
    expect(screen.getByText('Zoe Lee')).toBeTruthy()
    expect(screen.queryByText('Theo Hunt')).toBeNull()
    expect(screen.getByText('1 child absent so far,')).toBeTruthy()
  })

  it('does not say everyone is in when the absences could not be read', () => {
    state.absences = 'failed'
    notes(true)
    expect(screen.getByText("Couldn't load today’s absences")).toBeTruthy()
  })

  it('gives a leader no send button and runs no dry run', () => {
    state.items = [{ studentId: 'a', studentName: 'Zoe Lee', status: 'absent', classroomName: 'Grade 1' }]
    notes(false)
    expect(screen.getAllByText('Zoe Lee').length).toBeGreaterThan(0)
    expect(screen.queryByText(/on the text queue/)).toBeNull()
    expect(mutate).not.toHaveBeenCalled()
  })
})

describe('the text queue', () => {
  const item = (party: string, extra: object) => ({ sendId: 's', party, queuedAt: '2027-02-10T16:00:00Z', title: 'Absent today', guardianName: `Parent ${party}`, studentName: `Child ${party}`, ...extra })

  it('offers no chat and no call for a parent the school must not contact', () => {
    state.queue = [item('1', { blockedReason: 'contact_restricted' })]
    render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByText(/call/i)).toBeNull()
  })

  it('opens nothing on its own', () => {
    state.queue = [item('2', { link: 'https://wa.me/19705550101' })]
    render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://wa.me/19705550101')
    expect(mutate).not.toHaveBeenCalled()
  })

  it('says a skip did not happen when there is no internet, and records nothing', () => {
    state.queue = [item('2', { link: 'https://wa.me/19705550101' })]
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip this family' }))
    expect(screen.getByRole('alert').textContent).toContain('Couldn’t skip this family.')
    expect(mutate).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('counts the families already done today, and says when it could not read them', () => {
    state.done = [{ sendId: 'd', party: 'family:1', status: 'skipped', at: '2027-02-10T16:14:00Z', guardianName: 'Ana Ford', byName: 'Dana Reed' }]
    const view = () => render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    view()
    expect(screen.getByText('Done · 1')).toBeTruthy()
    expect(screen.getByText(/Skipped by Dana Reed/)).toBeTruthy()
    expect(screen.queryByText('No families waiting')).toBeNull()
    cleanup()
    state.doneState = 'failed'
    state.queue = [{ sendId: 's', party: 'family:2', queuedAt: '2027-02-10T16:00:00Z', title: 'Absent today', guardianName: 'Lee Ng', studentName: 'Bo Ng', link: 'https://wa.me/19705550100?text=a' }]
    view()
    expect(screen.getByText(/Couldn’t load the families already done today/)).toBeTruthy()
  })

  it('is closed to everyone who does not send', () => {
    render(<QueueView schoolId="sc" date="2027-02-10" sends={false} onSendNotes={() => {}} />)
    expect(screen.getByText('You can’t open the text queue')).toBeTruthy()
  })
})

describe('consent to the text queue', () => {
  const row = (over: object) => ({ guardianId: 'g1', channel: 'whatsapp', status: 'granted', coversCurrentPhone: true, ...over }) as never

  it('goes by the queue’s own channel, not texts by SMS', () => {
    expect(consentHold([row({})], 'g1')).toBeNull()
    expect(consentHold([row({ channel: 'sms' })], 'g1')).toBe('no_consent')
    expect(consentHold([row({ status: 'withdrawn' })], 'g1')).toBe('no_consent')
    expect(consentHold([row({ coversCurrentPhone: false })], 'g1')).toBe('phone_changed')
    expect(consentHold([row({ guardianId: 'g2' })], 'g1')).toBe('no_consent')
  })

  it('says when it could not check who agreed', () => {
    state.items = [{ studentId: 'a', studentName: 'Zoe Lee', status: 'absent', classroomName: 'Grade 1' }]
    state.consentsFailed = true
    notes(true)
    expect(screen.getByText(/Couldn’t check which families have agreed to texts/)).toBeTruthy()
  })
})

describe('putting families on the queue once', () => {
  const absent = { studentId: 'a', studentName: 'Zoe Lee', status: 'absent', classroomName: 'Grade 1' }
  const ready = () => {
    state.items = [absent]
    state.consents = new Map([['a', [{ channel: 'whatsapp', status: 'granted', coversCurrentPhone: true }]]])
    mutate.mockImplementation((body, options) => options?.onSuccess?.(body.requestId ? {} : { recipients: [] }))
  }

  it('does not offer the same families again after coming back', () => {
    ready()
    notes(true)
    fireEvent.click(screen.getByRole('button', { name: /on the text queue|^Queue/ }))
    expect(screen.getByText(/1 family is going on your text queue/)).toBeTruthy()
    cleanup()
    notes(true)
    expect(screen.getByText('These families are already on your text queue')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^(Put|Queue)/ })).toBeNull()
    cleanup()
    render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    expect(screen.getByText(/Absence notes for 1 family are on the way/)).toBeTruthy()
    mutate.mockReset()
  })

  it('keeps a family it could not reach to call, and never counts it as queued', () => {
    ready()
    state.items = [absent, { ...absent, studentId: 'b', studentName: 'Max Roe' }]
    state.consents.set('b', [])
    notes(true)
    fireEvent.click(screen.getByRole('button', { name: /on the text queue|^Queue/ }))
    cleanup()
    notes(true)
    expect(screen.queryByText('These families are already on your text queue')).toBeNull()
    expect(screen.getByText(/^1 family already is on your text queue today/)).toBeTruthy()
    expect(screen.getAllByText(/Max Roe/).length).toBeGreaterThan(0)
    expect(JSON.parse(localStorage.getItem(localStorage.key(0)!)!).ids).toEqual(['a'])
    mutate.mockReset()
  })

  it('offers nothing to queue while the text queue is switched off', () => {
    ready()
    state.queueState = 'off'
    notes(true)
    expect(screen.getByText(/text queue is off/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^(Put|Queue)/ })).toBeNull()
    mutate.mockReset()
  })

  it('claims no total when a full page may have more behind it', () => {
    state.queue = Array.from({ length: 25 }, (_, i) => ({ sendId: 's', party: `p${i}`, queuedAt: '2027-02-10T16:00:00Z', title: 'Absent today', guardianName: `Parent ${i}`, studentName: `Child ${i}`, link: 'https://wa.me/19705550128?text=a' }))
    render(<QueueView schoolId="sc" date="2027-02-10" sends onSendNotes={() => {}} />)
    expect(screen.getByText('0 families opened so far.')).toBeTruthy()
    expect(screen.getByText('Family 1')).toBeTruthy()
    expect(screen.getByText('More families come after these.')).toBeTruthy()
  })
})
