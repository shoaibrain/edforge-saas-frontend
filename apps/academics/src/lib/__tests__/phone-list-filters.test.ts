/**
 * The Academics phone lists' filter groups (#762, spec §6.5): each list's
 * groups per role, OR within a group and AND across groups, and the sheet's
 * count equal to the rows the list then shows (one matcher for both).
 */
import { describe, expect, it } from 'vitest'
import { applyFilters, filterMatchers, filterSections, type FilterGroup, type FilterValue } from '@edforge/ui'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { classLeadGroups, classTeacherGroups, examGroups, legacyStudentStatus, studentGroups, studentServerFilters, timetableDays, whenItMeets, type ClassRowLike } from '../phone-list-filters'

const t = (key: string) => key.split('.').pop() ?? key
const label = (g: string) => `Grade ${g}`
const ids = <T,>(groups: FilterGroup<T>[]) => filterSections(groups).map((s) => [s.id, s.options.map((o) => o.value)])
const run = <T,>(rows: T[], groups: FilterGroup<T>[], value: FilterValue) => applyFilters(rows, value, filterMatchers(groups))

describe('Students', () => {
  it('offers Class by the school’s grades, one at a time, and sends it as the server’s gradeLevel', () => {
    const groups = studentGroups(t, ['5', '6', '7'], label)
    expect(ids(groups)).toEqual([
      ['class', ['5', '6', '7']],
      ['status', ['suspended', 'all']],
    ])
    expect(filterSections(groups).map((g) => g.type)).toEqual(['single', 'single'])
    expect(studentServerFilters({ class: '6' })).toEqual({ gradeLevel: '6', status: 'active' })
    expect(studentServerFilters({ class: ['7'] })).toEqual({ gradeLevel: '7', status: 'active' })
  })

  it('with the phone reads: Left, Absent today and Back today (edforge#1770); without them the old values stay', () => {
    expect(ids(studentGroups(t, ['5'], label, true))[1]).toEqual(['status', ['suspended', 'all', 'left', 'absentToday', 'backToday']])
    expect(studentServerFilters({ status: 'left' }, true)).toEqual({ statuses: ['inactive', 'withdrawn', 'transferred', 'graduated'] })
    expect(studentServerFilters({ status: 'absentToday' }, true)).toEqual({ status: 'active', absentToday: true })
    expect(studentServerFilters({ class: '6', status: 'backToday' }, true)).toEqual({ gradeLevel: '6', status: 'active', backToday: true })
    expect(studentServerFilters({ status: 'absentToday' })).toEqual({ status: 'active' })
  })

  it('lists active students by default, and suspended or every student when Status says so', () => {
    expect(studentServerFilters({})).toEqual({ status: 'active' })
    expect(studentServerFilters({ status: 'suspended' })).toEqual({ status: 'suspended' })
    expect(studentServerFilters({ status: 'all', class: '5' })).toEqual({ gradeLevel: '5' })
    // An old ?status= link: what the phone can show is kept, the rest is the default.
    expect(legacyStudentStatus('suspended')).toBe('suspended')
    expect(legacyStudentStatus('all')).toBe('all')
    expect(legacyStudentStatus('active')).toBeUndefined()
    expect(legacyStudentStatus('left')).toBeUndefined()
    expect(legacyStudentStatus(undefined)).toBeUndefined()
  })
})

const row = (grade: string, recorded: number | null, meetsToday = true, meetsLater = true): ClassRowLike => ({ grade, recorded, meetsToday, meetsLater })

describe('Classes', () => {
  const rows = [row('5', 30), row('5', 0), row('6', 0, false), row('6', 12)]

  it('a lead filters by Attendance (Not marked, Taken) and Grade; OR within, AND across; the count is the rows', () => {
    const groups = classLeadGroups(t, rows, ['5', '6'], label)
    expect(ids(groups)).toEqual([
      ['attendance', ['not', 'taken']],
      ['grade', ['5', '6']],
    ])
    // A classroom that does not meet today owes no register: not "Not marked".
    expect(run(rows, groups, { attendance: ['not'] })).toEqual([rows[1]])
    expect(run(rows, groups, { attendance: ['not', 'taken'] })).toHaveLength(3)
    expect(run(rows, groups, { attendance: ['taken'], grade: ['6'] })).toEqual([rows[3]])
    expect(run(rows, groups, { grade: ['5', '6'] })).toHaveLength(4)
    // Meets today but not due under the school's register policy: not "Not marked" either.
    const subject = { ...row('5', 0), due: false }
    expect(run([subject], classLeadGroups(t, [subject], ['5'], label), { attendance: ['not'] })).toEqual([])
  })

  it('leaves out what it cannot know: no Attendance before the day’s overview, no Grade with one grade', () => {
    expect(ids(classLeadGroups(t, [row('5', null)], ['5'], label))).toEqual([])
  })

  it('a teacher filters by When (Today, Rest of the week) and Needs (Attendance not marked)', () => {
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

  it('upright, Rest of the week is the classes that do not meet today, as the list groups them (A5, #777 T-1)', () => {
    // Meets every day; meets today only; meets later only; meets on no day the phone can name.
    const mine = [row('7', 0, true, true), row('7', 0, true, false), row('8', 0, false, true), row('9', 0, false, false)]
    const groups = classTeacherGroups(t, mine, true)
    expect(run(mine, groups, { when: ['today'] })).toEqual([mine[0], mine[1]])
    expect(run(mine, groups, { when: ['week'] })).toEqual([mine[2], mine[3]])
    expect(run(mine, groups, { when: ['today', 'week'] })).toHaveLength(4)
  })

  it('reads When from the timetable days', () => {
    // Tuesday (2).
    expect(whenItMeets([2, 4], 2)).toEqual({ meetsToday: true, meetsLater: true })
    expect(whenItMeets([1, 2], 2)).toEqual({ meetsToday: true, meetsLater: false })
    expect(whenItMeets([0, 5], 2)).toEqual({ meetsToday: false, meetsLater: true })
  })

  it('meets on the school days with one period and no days, and on no day with neither', () => {
    const SUN_TO_FRI = [0, 1, 2, 3, 4, 5]
    expect(timetableDays({ meetings: [{ dayOfWeek: 4 }, { dayOfWeek: 2 }, { dayOfWeek: 4 }], classPeriodId: 'p1' }, SUN_TO_FRI)).toEqual([2, 4])
    expect(timetableDays({ meetings: [], classPeriodId: 'p1' }, SUN_TO_FRI)).toEqual(SUN_TO_FRI)
    expect(timetableDays({ meetings: [] }, SUN_TO_FRI)).toEqual([])
    // One period, no days: not on Saturday, the school's day off.
    expect(whenItMeets(timetableDays({ classPeriodId: 'p1' }, SUN_TO_FRI), 6)).toEqual({ meetsToday: false, meetsLater: false })
    // Unset: never Today, so never "Not marked", and not the rest of the week.
    const unset = { grade: '5', recorded: 0, ...whenItMeets(timetableDays({ meetings: [] }, SUN_TO_FRI), 2) }
    expect(unset).toMatchObject({ meetsToday: false, meetsLater: false })
    const groups = classTeacherGroups(t, [unset])
    expect(run([unset], groups, { needs: ['attendance'] })).toEqual([])
    expect(run([unset], groups, { when: ['today', 'week'] })).toEqual([])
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
