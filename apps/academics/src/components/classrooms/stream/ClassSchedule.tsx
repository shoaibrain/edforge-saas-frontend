/**
 * Today, period by period, above the stream: what is on now, what is next, the
 * bell bar and the week in a sheet.
 */

import { useEffect, useState } from 'react'
import { periodClockLabel, weekdayName } from '@edforge/date-utils'
import { Trans, useTranslation } from '@edforge/i18n'
import { ErrorState, SchedulePattern, WeekSheet, type ClassPeriod } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { clockMinutes } from '../../../lib/teacher-classes'
import { dayWords } from './dayWords'
import { nowAndNext } from './classTimetable'
import { useClassTimetable } from './useClassTimetable'

const TICK = 30_000

export function useNowMinutes(timeZone: string | undefined) {
  const [now, setNow] = useState(() => clockMinutes(timeZone))
  useEffect(() => {
    setNow(clockMinutes(timeZone))
    const id = setInterval(() => setNow(clockMinutes(timeZone)), TICK)
    return () => clearInterval(id)
  }, [timeZone])
  return now
}

export const clock = (minutes: number, language: string) => periodClockLabel(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`, language)

export function ClassSchedule({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const { name, shortName, today, weekday, timeZone, periods, mine, courses, week, failed, retry } = useClassTimetable(section, schoolId)
  const now = useNowMinutes(timeZone)
  const [open, setOpen] = useState(false)
  if (failed) return <ErrorState size="inline" onRetry={retry} />
  if (periods.length === 0) return null

  const { current, next } = nowAndNext(periods, now)
  const who = (p: ClassPeriod) => p.substitute?.staffName ?? p.staffName ?? ''
  const lessons = periods.filter((p) => p.courseTitle)
  const covered = lessons.filter((p) => p.substitute && p.endMinutes > now)
  const said = t('classroom.schedule.day', { name, count: lessons.length, from: clock(periods[0].beginMinutes, i18n.language), to: clock(periods[periods.length - 1].endMinutes, i18n.language) })
  const short = (dow: number) => weekdayName(dow, i18n.language, 'short')

  // A teacher is told the bell, then their own lesson with the class.
  const ownLessons = mine ? periods.filter((p) => p.courseTitle && mine.has(p.courseTitle)) : []
  const own = ownLessons.find((p) => p.endMinutes > now) ?? ownLessons.at(-1)
  const when = !own || now >= own.endMinutes ? 'was' : now >= own.beginMinutes ? 'now' : 'at'
  const teacherSays = mine && {
    sentence: current ? t('classroom.schedule.bellIn', { period: current.classPeriodName, minutes: current.endMinutes - now }) : undefined,
    trailing: own ? (
      <Trans
        i18nKey={`classroom.schedule.own_${when}`}
        ns="portal"
        values={{ course: own.courseTitle, name: shortName ?? name, time: own.startTimeLabel }}
        components={{ b: <b className="font-semibold text-[rgb(var(--text-primary))]" /> }}
      />
    ) : undefined,
  }

  return (
    <>
      <SchedulePattern
        className="mb-2 lg:mt-2"
        classPeriods={periods}
        nowMinutes={now}
        dayLabel={current ? `${said} ${t('classroom.schedule.nowIs', { course: current.courseTitle })}` : said}
        current={current ? { classPeriodName: current.classPeriodName, courseTitle: current.courseTitle!, staffName: who(current), minutesToBell: current.endMinutes - now } : undefined}
        next={next ? { courseTitle: next.courseTitle!, staffName: who(next) } : undefined}
        onOpenWeek={() => setOpen(true)}
        {...teacherSays}
        exception={
          covered.length > 0
            ? covered.map((p) => t('classroom.schedule.cover', { staff: p.substitute!.staffName, course: p.courseTitle, time: p.startTimeLabel, absent: p.substitute!.forStaffName })).join(' ')
            : undefined
        }
      />
      <WeekSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('classroom.schedule.weekTitle', { name })}
        summary={t('classroom.schedule.weekSummary', { count: courses.reduce((sum, c) => sum + c.periodsPerDay.reduce((a, b) => a + b, 0), 0) })}
        todayTitle={t('classroom.schedule.today', { date: dayWords(today, i18n.language) })}
        classPeriods={periods}
        nowMinutes={now}
        courses={courses}
        days={week.map((dow) => ({ label: short(dow), name: weekdayName(dow, i18n.language, 'long'), isToday: dow === weekday }))}
      />
    </>
  )
}
