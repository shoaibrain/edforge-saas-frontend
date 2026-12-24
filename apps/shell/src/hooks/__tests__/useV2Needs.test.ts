/** The v2 frame's Needs you figures (app/host.js NEEDS): a leader's People, a teacher's Classes, nothing else. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const state = vi.hoisted(() => ({ path: '/home', leave: 3 as number | undefined, notMarked: 2 as number | undefined, used: true }))
const reads = vi.hoisted(() => ({ approvals: vi.fn(), notMarked: vi.fn(), fetch: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.path } }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../useAttendanceMode', () => ({ useAttendanceMode: () => 'daily_presence' }))
vi.mock('../useAfterFirstUse', () => ({ useAfterFirstUse: () => state.used }))
vi.mock('@edforge/api-client/hooks', () => ({
  useApprovalsWaiting: (_school: string, access: { canRead: boolean; fetch: boolean }) => {
    reads.approvals(access.canRead)
    reads.fetch(access.fetch)
    return { groups: access.canRead && state.leave !== undefined ? { staffLeave: { state: 'known', value: state.leave } } : {} }
  },
}))
vi.mock('../useHomeData', () => ({
  useClassesNotMarkedCount: (_school: string, whose: string | null, _mode: string, access: { fetch: boolean }) => {
    reads.notMarked(whose)
    reads.fetch(access.fetch)
    return whose ? state.notMarked : undefined
  },
}))

import { useV2Needs } from '../useV2Needs'
import type { V2Role } from '../../config/nav-v2'

const needs = (role: V2Role | null, peopleOpen = true) => Object.fromEntries(renderHook(() => useV2Needs(role, peopleOpen)).result.current)

beforeEach(() => {
  Object.assign(state, { path: '/home', leave: 3, notMarked: 2, used: true })
  reads.approvals.mockClear()
  reads.notMarked.mockClear()
  reads.fetch.mockClear()
})

describe('useV2Needs', () => {
  it.each(['admin', 'principal', 'vice-principal'] as const)('%s: leave waiting on People', (role) => {
    expect(needs(role)).toEqual({ people: 3 })
  })

  it('a teacher: classes not marked on Classes, and no approvals read', () => {
    expect(needs('teacher')).toEqual({ classes: 2 })
    expect(reads.approvals).toHaveBeenLastCalledWith(false)
  })

  it.each([null, 'staff', 'accountant', 'nurse', 'counselor', 'parent', 'student'] as const)('%s: nothing, and nothing read for it', (role) => {
    expect(needs(role)).toEqual({})
    expect(reads.approvals).toHaveBeenLastCalledWith(false)
    expect(reads.notMarked).toHaveBeenLastCalledWith(null)
  })

  it('a leader who may not open People reads nothing', () => {
    expect(needs('principal', false)).toEqual({})
    expect(reads.approvals).toHaveBeenLastCalledWith(false)
  })

  it.each([false, true])('asks for either figure only once the person has used the page: %s', (used) => {
    state.used = used
    needs('principal')
    needs('teacher')
    expect(new Set(reads.fetch.mock.calls.flat())).toEqual(new Set([used]))
  })

  it('none on the Schools hub, and none for a count of nothing', () => {
    state.path = '/schools'
    expect(needs('principal')).toEqual({})
    Object.assign(state, { path: '/home', leave: 0 })
    expect(needs('principal')).toEqual({})
  })
})
