import { useMemo } from 'react'
import { WeekTimetable, weekFromMeetings } from '@edforge/ui'
import { localDigits, periodClockLabel, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useStudentSections } from '../../../hooks/useSections'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import { useSchoolDays } from '../../../hooks/useSchoolDays'
import { DAY_IDS } from '../../../lib/classroom-rules'

/** The student's week: every classroom they sit in, by day and period (#1051). */
export function StudentWeek({ studentId, schoolId, academicYearId }: { studentId: string; schoolId: string; academicYearId?: string }) {
  const { t, i18n } = useAcademicsI18n()
  const sections = useStudentSections({ studentId, schoolId, academicYearId: academicYearId ?? '' })
  const timetabled = (sections.data ?? []).some((s) => s.meetings?.length || s.periodId)
  const periods = useSchoolClassPeriods(timetabled ? schoolId : '')
  const { days } = useSchoolDays(schoolId, timetabled)
  const week = useMemo(
    () =>
      weekFromMeetings(
        (sections.data ?? []).map((s) => ({
          title: s.courseName?.trim() || s.sectionName?.trim() || s.courseCode || '',
          // No meetings means one period on every school day.
          meetings: s.meetings?.length
            ? s.meetings
            : s.periodId
              ? days.map((d) => ({ dayOfWeek: DAY_IDS.indexOf(d), classPeriodId: s.periodId as string }))
              : [],
        })),
        periods.data?.items ?? [],
        days.map((d) => DAY_IDS.indexOf(d)),
        (weekday) => weekdayName(weekday, i18n.language, 'short'),
        (time) => localDigits(periodClockLabel(time, i18n.language), i18n.language),
      ),
    [sections.data, periods.data, days, t, i18n.language],
  )
  if (week.cells.length === 0) return null
  const title = t('studentProfile.week.title')
  return (
    <section data-testid="student-week">
      <h3 className="mb-4 text-sm font-semibold text-text-primary">{title}</h3>
      <WeekTimetable label={title} {...week} />
    </section>
  )
}
