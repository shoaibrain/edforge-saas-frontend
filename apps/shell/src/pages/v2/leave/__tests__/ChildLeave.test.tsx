import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render as draw, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'

const state = vi.hoisted(() => ({ roles: [] as string[], asked: vi.fn(), items: [] as unknown[], family: {} as Record<string, unknown> }))

vi.mock('@edforge/api-client/hooks', async (orig) => {
  const real = await orig<typeof Hooks>()
  return {
    ...real,
    useStudentLeave: (_s: string, _c: string, o: { role: string }) => (state.roles.push(o.role), { state: 'ready', data: { items: state.items }, refetch: vi.fn() }),
    useAskStudentLeave: (_s: string, _c: string, role: string) => (state.roles.push(role), { mutate: state.asked, isPending: false, isPaused: false, isError: false }),
    useDecideStudentLeave: (_s: string, role: string) => (state.roles.push(role), { mutate: vi.fn(), isError: false }),
  }
})
vi.mock('../../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: [{ studentId: 's1', firstName: 'Ethan', lastName: 'Carter', gradeLevel: '8', section: 'B' }], isParent: true, isLoading: false, refetch: vi.fn(), ...state.family }) }))
vi.mock('../../today/useTermName', () => ({ useTerms: () => ({ data: [{ startDate: '2000-01-01', endDate: '2999-12-31', name: 'Term' }] }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('../../../../lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchool: { name: 'Alder Ridge School' } }), useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: vi.fn(), useFramePage: vi.fn() }))

vi.mock('../../../../services/calendar.service', () => ({ getCalendarDates: () => Promise.resolve({ items: [] }) }))

import ChildLeave from '../ChildLeave'

const render = (page: React.ReactElement) => draw(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>)

describe('ChildLeave', () => {
  beforeEach(() => {
    state.roles = []
    state.items = []
    state.family = {}
    state.asked.mockReset()
  })
  afterEach(cleanup)

  it('asks only with a reason, as a parent', () => {
    render(<ChildLeave childId="s1" onChild={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /ask for leave|leave\.ask/i }))
    const send = () => fireEvent.click(screen.getByRole('button', { name: /send to the school|leave\.send/i }))
    send()
    expect(state.asked).not.toHaveBeenCalled()
    fireEvent.change(screen.getAllByRole('textbox')[0]!, { target: { value: 'Fever since last night.' } })
    send()
    expect(state.asked.mock.calls[0]![0]).toMatchObject({ category: 'sick', reason: 'Fever since last night.' })
    expect(new Set(state.roles)).toEqual(new Set(['Parent']))
  })

  it('says so when the children cannot be read, or none is linked, instead of loading for ever', () => {
    state.family = { children: [], error: new Error('down') }
    render(<ChildLeave childId={undefined} onChild={vi.fn()} />)
    expect(screen.getByRole('button', { name: /try again|access\.retry/i })).toBeTruthy()
    cleanup()
    state.family = { children: [] }
    render(<ChildLeave childId={undefined} onChild={vi.fn()} />)
    expect(screen.getByText(/no child is linked|noChildren/i)).toBeTruthy()
  })

  it('masks the child’s name and counts the days of approved leave that is over', () => {
    state.items = [{ leaveId: 'l0', studentId: 's1', fromDate: '2020-02-02', toDate: '2020-02-02', days: 1, category: 'sick', status: 'approved', version: 2 }]
    render(<ChildLeave childId="s1" onChild={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1 }).closest('[data-clarity-mask="true"]')).toBeTruthy()
    expect(screen.getByText(/away 1 school day|leave\.away/i)).toBeTruthy()
  })

  it('offers to cancel a leave that is still ahead', () => {
    state.items = [{ leaveId: 'l1', studentId: 's1', fromDate: '2999-02-18', toDate: '2999-02-22', days: 2, category: 'family', status: 'pending', version: 1 }]
    render(<ChildLeave childId="s1" onChild={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Family/i }))
    expect(screen.getByRole('button', { name: /cancel leave|leave\.cancel/i })).toBeTruthy()
  })
})
