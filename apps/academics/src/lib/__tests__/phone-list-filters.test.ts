/**
 * The Academics phone lists' filter groups (#762, spec §6.5): each list's
 * groups per role, OR within a group and AND across groups, and the sheet's
 * count equal to the rows the list then shows (one matcher for both).
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { classLeadGroups, classTeacherGroups, examGroups, studentGroups, studentServerFilters, whenItMeets, type ClassRowLike } from '../phone-list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const label = (g: string) => `Grade ${g}`
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

describe('Students', () => {
  it('offers Class by the school’s grades, one at a time, and sends it as the server’s gradeLevel', () => {
    const groups = studentGroups(t, ['5', '6', '7'], label)
    expect(ids(groups)).toEqual([['class', ['5', '6', '7']]])
    expect(filterSections(groups)[0].type).toBe('single')
    expect(studentServerFilters({ class: '6' })).toEqual({ gradeLevel: '6' })
    expect(studentServerFilters({ class: ['7'] })).toEqual({ gradeLevel: '7' })
    expect(studentServerFilters({})).toEqual({})
  })
})

const row = (grade: string, recorded: number | null, meetsToday = true, meetsLater = true): ClassRowLike => ({ grade, recorded, meetsToday, meetsLater })

describe('Classes', () => {
  const rows = [row('5', 30), row('5', 0), row('6', 0, false), row('6', 12)]

  it('a lead filters by Attendance (Not taken, Taken) and Grade; OR within, AND across; the count is the rows', () => {
    const groups = classLeadGroups(t, rows, ['5', '6'], label)
    expect(ids(groups)).toEqual([
      ['attendance', ['not', 'taken']],
      ['grade', ['5', '6']],
    ])
    // A classroom that does not meet today owes no register: not "Not taken".
    expect(run(rows, groups, { attendance: ['not'] })).toEqual([rows[1]])
    expect(run(rows, groups, { attendance: ['not', 'taken'] })).toHaveLength(3)
    expect(run(rows, groups, { attendance: ['taken'], grade: ['6'] })).toEqual([rows[3]])
    expect(run(rows, groups, { grade: ['5', '6'] })).toHaveLength(4)
  })

  it('leaves out what it cannot know: no Attendance before the day’s overview, no Grade with one grade', () => {
    expect(ids(classLeadGroups(t, [row('5', null)], ['5'], label))).toEqual([])
  })

  it('a teacher filters by When (Today, Rest of the week) and Needs (Attendance not taken)', () => {
    const mine = [row('7', 0, true, false), row('7', 34, true, true), row('8', 0, false, true), row('8', 0, false, false)]
    const groups = classTeacherGroups(t, mine)
    expect(ids(groups)).toEqual([
      ['when', ['today', 'week']],
      ['needs', ['attendance']],
    ])
    expect(run(mine, groups, { when: ['today'] })).toEqual([mine[0], mine[1]])
    expect(run(mine, groups, { when: ['week'] })).toEqual([mine[1], mine[2]])
    expect(run(mine, groups, { when: ['today', 'week'] })).toHaveLength(3)
    expect(run(mine, groups, { when: ['today', 'week'], needs: ['attendance'] })).toEqual([mine[0]])
  })

  it('reads When from the timetable days; a classroom with one period for every day meets every day', () => {
    // Tuesday (2).
    expect(whenItMeets([2, 4], 2)).toEqual({ meetsToday: true, meetsLater: true })
    expect(whenItMeets([1, 2], 2)).toEqual({ meetsToday: true, meetsLater: false })
    expect(whenItMeets([0, 5], 2)).toEqual({ meetsToday: false, meetsLater: true })
    expect(whenItMeets([], 2)).toEqual({ meetsToday: true, meetsLater: true })
    // Saturday ends the week.
    expect(whenItMeets([], 6)).toEqual({ meetsToday: true, meetsLater: false })
  })
})

describe('Exams', () => {
  const exams: Pick<ExamResponseDto, 'status' | 'gradeLevels'>[] = [
    { status: 'closed', gradeLevels: ['8'] },
    { status: 'in_progress', gradeLevels: ['8', '9'] },
    { status: 'published', gradeLevels: ['10'] },
    { status: 'draft', gradeLevels: ['9'] },
  ]

  it('Stage (Ready to publish, Entering marks, Published) · Grade in the school’s order', () => {
    const groups = examGroups(t, exams, ['8', '9', '10'], label)
    expect(ids(groups)).toEqual([
      ['stage', ['ready', 'marking', 'published']],
      ['grade', ['8', '9', '10']],
    ])
    expect(run(exams, groups, { stage: ['ready'] })).toEqual([exams[0]])
    expect(run(exams, groups, { stage: ['ready', 'marking'] })).toHaveLength(2)
    expect(run(exams, groups, { stage: ['ready', 'marking'], grade: ['9'] })).toEqual([exams[1]])
    // A draft is in no stage.
    expect(run(exams, groups, { stage: ['ready', 'marking', 'published'] })).not.toContain(exams[3])
  })
})
