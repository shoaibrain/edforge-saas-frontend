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
import type { RegisterLine } from '../attendance'
import { attendanceGroups, leaveFilters, leaveGroups, staffFilters, staffGroups, staffScope } from '../list-filters'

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
    expect(run(rows, g, { role: ['teachers', 'office'] }).map((r) => r.id)).toEqual(['t1', 't2', 'o1', 'p1'])
  })

  it('Office is everyone on staff who does not teach: leadership, the office and care (#777 QA 9b)', () => {
    const school = [person('t1', 'teacher', 'active'), person('p1', 'principal', 'active'), person('c1', 'librarian', 'active'), person('c2', 'support_staff', 'active')]
    const g = staffGroups(t, school, false)
    expect(ids(g)[1]).toEqual(['role', ['teachers', 'office']])
    expect(run(school, g, { role: ['office'] }).map((r) => r.id)).toEqual(['p1', 'c1', 'c2'])
    expect(staffFilters({ job: 'principal' }, {})).toEqual({ role: ['office'] })
    expect(staffFilters({ job: 'nurse' }, {})).toEqual({ role: ['office'] })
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

  it('reads “left, still signs in” as its own Sign-in chip, the one option that widens the list past who is on staff, for a lead', () => {
    // Neutral names only.
    const on = { ...person('s1', 'teacher', 'active'), name: 'Staff 01', onStaff: true } as PersonRow
    const gone = { ...person('s2', 'teacher', 'active', ['leftlogin']), name: 'Staff 02', onStaff: false } as PersonRow
    const goneNoLogin = { ...person('s3', 'teacher', 'none'), name: 'Staff 03', onStaff: false } as PersonRow
    const all = [on, gone, goneNoLogin]
    expect(staffFilters({ flag: 'leftlogin' }, {})).toEqual({ signin: ['left'] })
    expect(ids(staffGroups(t, [on], true, all))[0]).toEqual(['signin', ['cant', 'signed', 'left']])
    expect(ids(staffGroups(t, [on], false, all))[0]).toEqual(['signin', ['cant', 'signed']])
    expect(staffScope(all, undefined, {}, true).map((r) => r.id)).toEqual(['s1'])
    expect(staffScope(all, undefined, { signin: ['left'] }, true).map((r) => r.id)).toEqual(['s1', 's2'])
    expect(staffScope(all, undefined, { signin: ['left'] }, false).map((r) => r.id)).toEqual(['s1'])
    const g = staffGroups(t, staffScope(all, undefined, { signin: ['left'] }, true), true, all)
    expect(run(staffScope(all, undefined, { signin: ['left'] }, true), g, { signin: ['left'] }).map((r) => r.id)).toEqual(['s2'])
  })
})

const row = (id: string, state: LeaveState, leaveType: string, startDate: string) => ({ leave: { leaveId: id, staffId: id, leaveType, startDate } as LeaveRequestResponseDto, state, days: 1, overlaps: 0 }) as LeaveRow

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
    // A linked type no request has this month is still offered, so it shows as its chip over no rows (#777 QA 14).
    const linked = leaveGroups(t, rows, { today, archetype: null, chosen: leaveFilters({ type: 'unpaid' }, {}) })
    expect(ids(linked)[1][1]).toContain('unpaid')
    expect(run(rows, linked, { type: ['unpaid'] })).toEqual([])
    // Role comes from who is on staff, not who asked this month.
    expect(ids(leaveGroups(t, [], { today, archetype: null, staffJobs: ['teacher', 'principal'] }))).toEqual([
      ['when', ['away', 'coming']],
      ['role', ['teachers', 'office']],
    ])
  })

  it('keeps a job link’s narrowing as a Role chip, read from the roster’s job for each request', () => {
    const jobs: Record<string, string> = { away: 'teacher', wait: 'admin_staff', ok: 'teacher', past: 'accountant' }
    const g = leaveGroups(t, rows, { today, archetype: null, jobOf: (id) => jobs[id] })
    expect(ids(g)[2]).toEqual(['role', ['teachers', 'office']])
    expect(leaveFilters({ job: 'teacher' }, {})).toEqual({ role: ['teachers'] })
    expect(leaveFilters({ job: 'admin_staff', f: 'away' }, {})).toEqual({ when: ['away'], role: ['office'] })
    expect(run(rows, g, leaveFilters({ job: 'teacher' }, {})).map((r) => r.leave.leaveId)).toEqual(['away', 'ok'])
    // Without the roster's jobs there is nothing to offer, so nothing narrows.
    expect(ids(leaveGroups(t, rows, { today, archetype: null })).map(([id]) => id)).toEqual(['when', 'type'])
  })
})

describe('Staff attendance', () => {
  const line = (id: string, status: RegisterLine['status'], saved: boolean) => ({ row: { id }, status, saved }) as unknown as RegisterLine

  it('Status (In, Not in, On leave) from what was saved; before that only full-day leave is known', () => {
    const day = [line('p', 'present', true), line('l', 'late', true), line('h', 'half_day', true), line('a', 'absent', true), line('o', 'on_leave', true)]
    const g = attendanceGroups(t, day)
    expect(ids(g)).toEqual([['status', ['in', 'notIn', 'leave']]])
    expect(run(day, g, { status: ['in'] }).map((l) => l.row.id)).toEqual(['p', 'l', 'h'])
    expect(run(day, g, { status: ['notIn', 'leave'] }).map((l) => l.row.id)).toEqual(['a', 'o'])
    const before = [line('p', 'present', false), line('h', 'half_day', false), line('o', 'on_leave', false)]
    expect(ids(attendanceGroups(t, before))).toEqual([['status', ['leave']]])
  })
})
