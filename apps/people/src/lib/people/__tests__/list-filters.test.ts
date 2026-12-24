/**
 * The People phone lists' filter groups (#762, spec §6.5): the groups each
 * list offers, OR within a group and AND across groups, and the count equal to
 * the rows the list then shows.
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { RegisterLine } from '../attendance'
import { attendanceGroups } from '../list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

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
