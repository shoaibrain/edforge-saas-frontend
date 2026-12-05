/**
 * The People phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, the count equal to
 * the rows the list then shows, and older links read as chips.
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import type { LeaveRow, LeaveState } from '../leave-board'
import type { PersonRow } from '../roster'
import { leaveFilters, leaveGroups, staffFilters, staffGroups } from '../list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

const person = (id: string, role: string, login: PersonRow['login'], flags: PersonRow['flags'] = []) => ({ id, staff: { role }, login, flags }) as unknown as PersonRow

describe('Staff', () => {
  const rows = [person('t1', 'teacher', 'active'), person('t2', 'substitute', 'invited', ['invited', 'noroom']), person('o1', 'admin_staff', 'none', ['nologin', 'nophone']), person('p1', 'principal', 'disabled')]

  it('Sign-in (Can’t sign in yet, Signed in) · Role (Teachers, Office); OR within, AND across', () => {
    const g = staffGroups(t, rows, false)
    expect(ids(g)).toEqual([
      ['signin', ['cant', 'signed']],
      ['role', ['teachers', 'office']],
    ])
    expect(run(rows, g, { signin: ['cant'] }).map((r) => r.id)).toEqual(['t2', 'o1', 'p1'])
    expect(run(rows, g, { signin: ['cant', 'signed'] })).toHaveLength(4)
    expect(run(rows, g, { signin: ['cant'], role: ['teachers'] }).map((r) => r.id)).toEqual(['t2'])
    expect(run(rows, g, { role: ['teachers', 'office'] }).map((r) => r.id)).toEqual(['t1', 't2', 'o1'])
  })

  it('a lead also gets Needs for what applies; nobody gets Sign-in when it is not known', () => {
    expect(ids(staffGroups(t, rows, true))[2]).toEqual(['needs', ['noroom', 'nophone']])
    expect(run(rows, staffGroups(t, rows, true), { needs: ['noroom'] }).map((r) => r.id)).toEqual(['t2'])
    expect(ids(staffGroups(t, [person('x', 'teacher', 'unknown')], true))).toEqual([['role', ['teachers']]])
  })

  it('reads older links as chips: a flag, a sign-in state, a job', () => {
    expect(staffFilters({ flag: 'invited' }, {})).toEqual({ signin: ['cant'] })
    expect(staffFilters({ flag: 'noroom' }, {})).toEqual({ needs: ['noroom'] })
    expect(staffFilters({ login: 'active', job: 'admin_staff' }, {})).toEqual({ signin: ['signed'], role: ['office'] })
    expect(staffFilters({ flag: 'invited', filters: 'role:office' }, { role: ['office'] })).toEqual({ role: ['office'] })
  })
})

const row = (id: string, state: LeaveState, leaveType: string, startDate: string) => ({ leave: { leaveId: id, leaveType, startDate } as LeaveRequestResponseDto, state, days: 1, overlaps: 0 }) as LeaveRow

describe('Leave', () => {
  const today = '2026-12-01'
  const rows = [row('away', 'away', 'sick', '2026-11-30'), row('wait', 'wait', 'personal', '2026-12-06'), row('ok', 'ok', 'maternity', '2026-12-10'), row('past', 'taken', 'sick', '2026-11-10')]

  it('When (Away today, Coming up) · Type in the school’s order; OR within, AND across', () => {
    const g = leaveGroups(t, rows, { today, archetype: null })
    expect(ids(g)).toEqual([
      ['when', ['away', 'coming']],
      ['type', ['sick', 'personal', 'maternity']],
    ])
    expect(run(rows, g, { when: ['coming'] }).map((r) => r.leave.leaveId)).toEqual(['wait', 'ok'])
    expect(run(rows, g, { when: ['away', 'coming'], type: ['sick', 'maternity'] }).map((r) => r.leave.leaveId)).toEqual(['away', 'ok'])
    expect(run(rows, g, { type: ['sick'] }).map((r) => r.leave.leaveId)).toEqual(['away', 'past'])
  })

  it('names a type the way the school does: Casual for personal at a PABSON school', () => {
    const g = leaveGroups((key) => key, rows, { today, archetype: 'PABSON' })
    expect(filterSections(g)[1].options.map((o) => o.label)).toEqual(['leaveTypes.pabson.personal', 'leaveTypes.sick', 'leaveTypes.maternity'])
  })

  it('reads older links as chips: Away now, a type', () => {
    expect(leaveFilters({ f: 'away' }, {})).toEqual({ when: ['away'] })
    expect(leaveFilters({ f: 'wait', type: 'sick' }, {})).toEqual({ type: ['sick'] })
    expect(leaveFilters({ f: 'away', filters: 'type:sick' }, { type: ['sick'] })).toEqual({ type: ['sick'] })
  })
})
