/**
 * The class's day and week for the schedule bar. A school leader reads the
 * school's timetable, which knows the day's own bell and who is covering. The
 * server does not let a teacher read other teachers' periods, so theirs has a
 * bar only when their own classrooms fill the whole week (a self-contained
 * class) and the day runs on the usual bell. No cover is said there.
 */

import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useSchoolTimetable, useTimetable } from '@edforge/api-client/hooks'
import type { SectionResponseDto, TimetablePeriodDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../lib/i18n'
import { DAY_IDS } from '../../../lib/classroom-rules'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { classPeriods, periodsUsed, taughtOn, weekCourses, wholeWeek, type BellPeriod, type TaughtPeriod } from './classTimetable'
import { useClassGroup } from './useClassGroup'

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
  const { today, weekday, timeZone } = group.classes
  const schoolDays = useSchoolDays(schoolId)
  const week = schoolDays.days.map((d) => DAY_IDS.indexOf(d))
  const bell = useSchoolClassPeriods(schoolId)
  const school = useSchoolTimetable(schoolId, today, { canRead: leader })
  const own = useTimetable(schoolId, { sectionId: section.sectionId }, today, { canRead: !leader })
  const day = leader ? school : own

  const ready = day.state === 'ready' && !!day.data && day.data.isSchoolDay !== false && !group.classes.loading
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
  } else if (ready && !ownBell && wholeWeek(items, group.rows, week)) {
    periods = classPeriods(items, periodsUsed(group.rows, week), taughtOn(group.rows, weekday), i18n.language)
  }

  return {
    failed: bell.isError,
    retry: () => void bell.refetch(),
    name: group.name,
    today,
    weekday,
    timeZone,
    // A day with nothing taught has no bar.
    periods: periods.some((p) => p.courseTitle) ? periods : [],
    courses: weekCourses(group.rows, week),
    week,
  }
}
