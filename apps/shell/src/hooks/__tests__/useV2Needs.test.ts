/** The v2 frame's Needs you figures (app/host.js NEEDS): a leader's People, a teacher's Classes, a parent's Fees, nothing else. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const state = vi.hoisted(() => ({ path: '/home', leave: 3 as number | undefined, notMarked: 2 as number | undefined, bills: 1 as number | undefined }))
const reads = vi.hoisted(() => ({ leave: vi.fn(), notMarked: vi.fn(), bills: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../useAttendanceMode', () => ({ useAttendanceMode: () => 'daily_presence' }))
vi.mock('@edforge/api-client/hooks', () => ({
  useStaffLeaveWaitingHeld: (_school: string, _today: string, access: { canRead: boolean }) => {
    reads.leave(access.canRead)
    return access.canRead ? state.leave : undefined
  },
}))
vi.mock('../useHomeData', () => ({
  useClassesNotMarkedCount: (_school: string, whose: string | null) => {
    reads.notMarked(whose)
    return whose ? state.notMarked : undefined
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
  Object.assign(state, { path: '/home', leave: 3, notMarked: 2, bills: 1 })
  reads.leave.mockClear()
  reads.notMarked.mockClear()
  reads.bills.mockClear()
})

describe('useV2Needs', () => {
  it.each(['admin', 'principal'] as const)('%s: leave waiting on People', (role) => {
    expect(needs(role)).toEqual({ people: 3 })
  })

  it('a teacher: classes not marked on Classes, and no leave read', () => {
    expect(needs('teacher')).toEqual({ classes: 2 })
    expect(reads.leave).toHaveBeenLastCalledWith(false)
  })

  it.each([null, 'vice-principal', 'staff', 'accountant', 'nurse', 'counselor', 'student'] as const)('%s: nothing, and nothing read for it', (role) => {
    expect(needs(role)).toEqual({})
    expect(reads.leave).toHaveBeenLastCalledWith(false)
    expect(reads.notMarked).toHaveBeenLastCalledWith(null)
    expect(reads.bills).toHaveBeenLastCalledWith(false)
  })

  it('a parent: bills waiting on Fees', () => {
    expect(needs('parent')).toEqual({ 'family-fees': 1 })
    expect(reads.leave).toHaveBeenLastCalledWith(false)
    expect(reads.notMarked).toHaveBeenLastCalledWith(null)
  })

  it('a leader who may not open People reads nothing', () => {
    expect(needs('principal', false)).toEqual({})
    expect(reads.leave).toHaveBeenLastCalledWith(false)
  })

  it('no figure until a page has read what it counts', () => {
    Object.assign(state, { leave: undefined, notMarked: undefined, bills: undefined })
    expect(needs('principal')).toEqual({})
    expect(needs('teacher')).toEqual({})
    expect(needs('parent')).toEqual({})
  })

  it('none on the Schools hub, and none for a count of nothing', () => {
    state.path = '/schools'
    expect(needs('principal')).toEqual({})
    Object.assign(state, { path: '/home', leave: 0 })
    expect(needs('principal')).toEqual({})
  })
})
