/**
 * A class page before anything has happened in it: today's register if nobody
 * has taken it, and the class's week.
 */

import { UserCheck } from 'lucide-react'
import { weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { StreamCard, StreamEvent, StreamSystemEvent, WeekCourseGrid } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { clock } from './ClassSchedule'
import { useClassDay } from './ClassStudents'
import { useClassTimetable } from './useClassTimetable'

export function FirstDay({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const { students, state } = useClassDay(section, schoolId)
  const { name: full, shortName, mine, periods, courses, week, weekday } = useClassTimetable(section, schoolId)
  const name = shortName ?? full
  const first = periods[0]
  const began = first ? clock(first.beginMinutes, i18n.language) : ''
  const shown = mine ? courses.filter((c) => mine.has(c.courseTitle)) : courses
  const count = shown.reduce((sum, c) => sum + c.periodsPerDay.reduce((a, b) => a + b, 0), 0)

  return (
    <>
      {state === 'notTaken' && students.length > 0 && (
        <StreamEvent timeLabel={began} quiet>
          <StreamSystemEvent
            icon={UserCheck}
            variant="strip"
            head={
              <>
                {t('classroom.register.head')} · <b>{t('classroom.register.notTaken')}</b>
              </>
            }
            detail={first ? t('classroom.register.began', { count: students.length, period: first.classPeriodName, time: began }) : t('classroom.students', { count: students.length })}
            timeLabel={began}
          />
        </StreamEvent>
      )}
      {shown.length > 0 && week.length > 0 && (
        <StreamEvent timeLabel="">
          <StreamCard title={mine ? t('classroom.schedule.yourWeek', { name }) : t('classroom.schedule.classWeek', { name })}>
            <p className="m-0 mb-3.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
              {mine ? t('classroom.schedule.yourWeekSummary', { count }) : t('classroom.schedule.weekSummary', { count })}
            </p>
            <WeekCourseGrid lite courses={shown} days={week.map((dow) => ({ label: weekdayName(dow, i18n.language, 'short'), name: weekdayName(dow, i18n.language, 'long'), isToday: dow === weekday }))} />
          </StreamCard>
        </StreamEvent>
      )}
    </>
  )
}
