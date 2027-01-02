/**
 * The class's day and week for the schedule bar. A school leader reads the
 * school's timetable, which knows the day's own bell and who is covering. A
 * teacher reads the class's day, where the school has it turned on; their bar
 * names only their own courses and every other period by its name. Without that
 * read they have a bar only when their own classrooms fill the whole week.
 */

import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useSchoolTimetable, useTimetable } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import type { SectionResponseDto, TimetablePeriodDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../lib/i18n'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { classPeriods, periodsUsed, taughtOn, weekCourses, wholeWeek, type BellPeriod, type TaughtPeriod } from './classTimetable'
import { useClassGroup } from './useClassGroup'
import { useTeachingHere } from './useTeachingHere'

const fromServer = (p: TimetablePeriodDto): TaughtPeriod => {
  const teacher = p.staff.find((s) => s.role === 'primary') ?? p.staff[0]
  const absent = p.staff.find((s) => s.staffId === p.cover?.absentStaffId)
  return {
    periodId: p.classPeriodId,
    course: p.courseName ?? p.sectionName,
    teacher: teacher?.name,
    ...(p.cover?.substituteName && { substitute: { staffName: p.cover.substituteName, forStaffName: (absent ?? teacher)?.name ?? '' } }),
  }
}

export function useClassTimetable(section: SectionResponseDto, schoolId: string) {
  const { i18n } = useAcademicsI18n()
  const lead = useIsSchoolLead(schoolId)
  const admin = useIsTenantAdmin()
  const leader = lead || admin
  const group = useClassGroup(section)
  const teaching = useTeachingHere(group.rows, !leader)
  const teacherView = teaching.ids.length > 0
  const { today, weekday, timeZone } = group.classes
  const schoolDays = useSchoolDays(schoolId)
  const week = schoolDays.days.map((d) => DAY_IDS.indexOf(d))
  const bell = useSchoolClassPeriods(schoolId)
  const school = useSchoolTimetable(schoolId, today, { canRead: leader })
  const classDay = useTimetable(schoolId, { classOf: section.sectionId }, today, { canRead: !leader })
  const classDayOff = readApiError(classDay.error).code === 'CLASS_DAY_DISABLED'
  const own = useTimetable(schoolId, { sectionId: section.sectionId }, today, { canRead: !leader && classDayOff })
  const day = leader ? school : classDayOff ? own : classDay
  const wholeClass = !leader && !classDayOff

  const ready = day.state === 'ready' && !!day.data && day.data.isSchoolDay !== false && !group.classes.loading && !teaching.pending
  const ownBell = day.data?.bell?.source === 'calendar_date'
  const mine = ready ? day.data!.periods.filter((p) => group.ids.includes(p.sectionId)) : []
  const items = (bell.data?.items ?? []) as BellPeriod[]

  let periods: ReturnType<typeof classPeriods> = []
  if (ready && leader) {
    // On a day with its own bell the server's times are the only true ones.
    const skeleton = ownBell
      ? mine.flatMap((p) => (p.startTime && p.endTime ? [{ periodId: p.classPeriodId, classPeriodName: p.periodName ?? '', startTime: p.startTime, endTime: p.endTime }] : []))
      : items
    const unique = [...new Map(skeleton.map((p) => [p.periodId, p])).values()]
    const used = ownBell ? new Set(mine.map((p) => p.classPeriodId)) : new Set([...periodsUsed(group.rows, week), ...mine.map((p) => p.classPeriodId)])
    periods = classPeriods(unique, used, mine.map(fromServer), i18n.language)
  } else if (ready && wholeClass) {
    const theirs = day.data!.periods
    const skeleton = ownBell
      ? theirs.flatMap((p) => (p.startTime && p.endTime ? [{ periodId: p.classPeriodId, classPeriodName: p.periodName ?? '', startTime: p.startTime, endTime: p.endTime }] : []))
      : items
    const unique = [...new Map(skeleton.map((p) => [p.periodId, p])).values()]
    // A teacher of the class is told their own lessons by name and every other period by its number.
    const taught = theirs.map((p) =>
      !teacherView ? fromServer(p) : teaching.ids.includes(p.sectionId) ? fromServer(p) : { periodId: p.classPeriodId, course: p.periodName ?? '' },
    )
    periods = classPeriods(unique, new Set(theirs.map((p) => p.classPeriodId)), taught, i18n.language)
  } else if (ready && !ownBell && wholeWeek(items, group.rows, week)) {
    periods = classPeriods(items, periodsUsed(group.rows, week), taughtOn(group.rows, weekday), i18n.language)
  }

  return {
    failed: bell.isError || teaching.failed || (day.state === 'failed' && !leader),
    retry: () => {
      void bell.refetch()
      day.refetch()
      if (teaching.failed) teaching.retry()
    },
    /** Set for a teacher of the class: the courses they take with it. */
    mine: teacherView ? new Set(group.rows.filter((r) => teaching.ids.includes(r.id)).map((r) => r.subject)) : undefined,
    name: group.name,
    shortName: group.shortName,
    today,
    weekday,
    timeZone,
    // A day with nothing taught has no bar.
    periods: periods.some((p) => p.courseTitle) ? periods : [],
    courses: weekCourses(group.rows, week),
    week,
  }
}
