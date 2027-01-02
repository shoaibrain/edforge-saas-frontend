import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
import { Answers } from '../Answers'

const state = vi.hoisted(() => ({ missing: 'ready', roomsFailed: false }))

const form = {
  formId: 'f', schoolId: 'sc', title: 'Museum trip, Grade 8', dueDate: '2099-03-01', status: 'published', requiresSignature: true,
  questions: [
    { id: 'go', type: 'yes_no', label: 'May your child join the trip?', required: true },
    { id: 'stop', type: 'yes_no', label: 'Is the bus stop still right?', required: true },
  ],
}
const answer = { formId: 'f', studentId: 'a', answers: { go: true, stop: false }, submittedBy: 'p', submittedAt: '2027-02-09T00:00:00Z', version: 1 }
const pages = (rows: unknown[], extra: object = {}) => ({ state: 'ready', rows, total: undefined, hasMore: false, moreFailed: false, stale: false, partial: false, loadMore: vi.fn(), refetch: vi.fn(), ...extra })

vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<typeof Hooks>()),
  useForm: () => ({ state: 'ready', data: form, stale: false, refetch: vi.fn() }),
  useFormAnswers: () => pages([answer]),
  useFormUnanswered: () => (state.missing === 'ready' ? pages(['b'], { total: 1 }) : pages([], { state: state.missing })),
}))
vi.mock('../useRooms', () => ({
  useRooms: () => ({ failed: state.roomsFailed, loading: false, retry: vi.fn(), rooms: [{ sectionId: 's', name: '8 B', students: [{ studentId: 'a', name: 'Ethan Carter' }, { studentId: 'b', name: 'Owen Wright' }] }] }),
}))
vi.mock('../useParents', () => ({ useParents: () => ({ parents: new Map([['b', ['Dana Wright']]]), failed: false, retry: vi.fn() }) }))
vi.mock('../../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../../stores/app.store', () => ({ useAppStore: (pick: (s: object) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('../../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: {} }) }))
vi.mock('../../../../../config/nav-v2', () => ({ v2Role: () => 'admin', placeHref: () => null }))
vi.mock('../../../PageTitle', () => ({ PageTitle: ({ title }: { title: string }) => <h1>{title}</h1> }))
vi.mock('../../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [], activeSchool: undefined }) }))

beforeEach(() => {
  cleanup()
  Object.assign(state, { missing: 'ready', roomsFailed: false })
})

describe('a form’s answers', () => {
  it('shows each child’s answer and narrows to those not yet', () => {
    render(<Answers formId="f" />)
    expect(screen.getByText('1 of 2 families said yes · 0 said no · 1 hasn’t answered')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ethan Carter, Yes' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Not yet/ }))
    const room = within(screen.getByRole('region', { name: '8 B' }))
    expect(room.getByRole('button', { name: 'Owen Wright, Not yet' })).toBeTruthy()
    expect(room.queryByRole('button', { name: 'Ethan Carter, Yes' })).toBeNull()
  })

  it('names the parents of those still to answer', () => {
    render(<Answers formId="f" />)
    expect(screen.queryByText(/Dana Wright/)).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Not yet/ }))
    expect(screen.getByText('Parent Dana Wright · no answer yet')).toBeTruthy()
  })

  it('names who said no to a later question every family answers', () => {
    render(<Answers formId="f" />)
    expect(within(screen.getByRole('complementary', { name: 'What they said' })).getByText('Ethan Carter')).toBeTruthy()
  })

  it('counts nothing when who has not answered could not be read', () => {
    state.missing = 'failed'
    render(<Answers formId="f" />)
    expect(screen.getByText('Couldn\'t load the answers')).toBeTruthy()
    expect(screen.queryByText(/families said/)).toBeNull()
  })

  it('offers no reminder', () => {
    render(<Answers formId="f" />)
    expect(screen.queryByRole('button', { name: /remind/i })).toBeNull()
  })
})
