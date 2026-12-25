/** The v2 frame's Needs you figures (app/host.js NEEDS): a leader's People, a teacher's Classes, a parent's Fees, nothing else. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const state = vi.hoisted(() => ({ path: '/home', leave: 3 as number | undefined, bills: 1 as number | undefined, mode: 'daily_presence', loaded: true, schoolDay: true, marked: false, bare: false }))
const reads = vi.hoisted(() => ({ leave: vi.fn(), day: vi.fn(), classes: vi.fn(), bills: vi.fn() }))
/** A homeroom (no course) not started, a class that meets today half done, one that meets today done, one that doesn't meet today. */
const items = vi.hoisted(() => [
  { sectionId: 'home', state: 'not_started' },
  { sectionId: 'math', courseId: 'c1', state: 'in_progress' },
  { sectionId: 'science', courseId: 'c2', state: 'complete' },
  { sectionId: 'art', courseId: 'c3', state: 'not_started' },
])

vi.mock('@tanstack/react-router', () => ({ useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../useAttendanceMode', () => ({ useAttendanceMode: () => state.mode }))
vi.mock('@edforge/api-client/hooks', () => ({
  useStaffLeaveWaitingHeld: (_school: string, _today: string, access: { canRead: boolean }) => {
    reads.leave(access.canRead)
    return access.canRead ? state.leave : undefined
  },
  useTimetable: (_school: string, whose: unknown, _date: string, access: { canRead: boolean }) => {
    reads.day(whose, access.canRead)
    const answer = state.bare ? {} : { isSchoolDay: state.schoolDay, periods: [{ sectionId: 'math' }, { sectionId: 'science' }] }
    return { data: access.canRead && state.loaded ? answer : undefined }
  },
  useSectionsSummary: (_school: string, query: { mine: boolean }, access: { canRead: boolean }) => {
    reads.classes(query.mine, access.canRead)
    const rows = items.map(({ state: s, ...c }) => ({ ...c, attendance: { state: state.marked ? 'complete' : s } }))
    return { data: access.canRead && state.loaded ? (state.bare ? {} : { items: rows }) : undefined }
  },
}))

vi.mock('../../pages/v2/today/useParentToday', () => ({
  useBillsDueHeld: (_school: string, canRead: boolean) => {
    reads.bills(canRead)
    return canRead ? state.bills : undefined
  },
}))

import { useV2Needs } from '../useV2Needs'
import type { V2Role } from '../../config/nav-v2'

const needs = (role: V2Role | null, peopleOpen = true) => Object.fromEntries(renderHook(() => useV2Needs(role, peopleOpen)).result.current)

beforeEach(() => {
  Object.assign(state, { path: '/home', leave: 3, bills: 1, mode: 'daily_presence', loaded: true, schoolDay: true, marked: false, bare: false })
  reads.leave.mockClear()
  reads.day.mockClear()
  reads.classes.mockClear()
  reads.bills.mockClear()
})

describe('useV2Needs', () => {
  it.each(['admin', 'principal'] as const)('%s: leave waiting on People', (role) => {
    expect(needs(role)).toEqual({ people: 3 })
  })

  it('a teacher once a day: the homeroom still to mark, from their own day and classes, and no leave read', () => {
    expect(needs('teacher')).toEqual({ classes: 1 })
    expect(reads.day).toHaveBeenLastCalledWith({ mine: true }, true)
    expect(reads.classes).toHaveBeenLastCalledWith(true, true)
    expect(reads.leave).toHaveBeenLastCalledWith(false)
  })

  it('a teacher class by class: the homeroom and the classes meeting today that are not finished', () => {
    state.mode = 'per_section_granular'
    expect(needs('teacher')).toEqual({ classes: 2 })
  })

  it('a teacher: no figure on a day without school, or once everything is marked', () => {
    state.schoolDay = false
    expect(needs('teacher')).toEqual({})
    Object.assign(state, { schoolDay: true, marked: true })
    expect(needs('teacher')).toEqual({})
  })

  it.each([null, 'vice-principal', 'staff', 'accountant', 'nurse', 'counselor', 'student'] as const)('%s: nothing, and nothing read for it', (role) => {
    expect(needs(role)).toEqual({})
    expect(reads.leave).toHaveBeenLastCalledWith(false)
    expect(reads.classes).toHaveBeenLastCalledWith(true, false)
    expect(reads.bills).toHaveBeenLastCalledWith(false)
  })

  it('a parent: bills waiting on Fees', () => {
    expect(needs('parent')).toEqual({ 'family-fees': 1 })
    expect(reads.leave).toHaveBeenLastCalledWith(false)
    expect(reads.day).toHaveBeenLastCalledWith({ mine: true }, false)
  })

  it('a leader who may not open People reads nothing', () => {
    expect(needs('principal', false)).toEqual({})
    expect(reads.leave).toHaveBeenLastCalledWith(false)
  })

  it('no figure until what it counts is read', () => {
    Object.assign(state, { leave: undefined, loaded: false, bills: undefined })
    expect(needs('principal')).toEqual({})
    expect(needs('teacher')).toEqual({})
    expect(needs('parent')).toEqual({})
  })

  it('a teacher: an answer without its lists draws no figure and takes no page down', () => {
    state.bare = true
    expect(needs('teacher')).toEqual({})
    state.mode = 'per_section_granular'
    expect(needs('teacher')).toEqual({})
  })

  it('none on the Schools hub, and none for a count of nothing', () => {
    state.path = '/schools'
    expect(needs('principal')).toEqual({})
    Object.assign(state, { path: '/home', leave: 0 })
    expect(needs('principal')).toEqual({})
  })
})
