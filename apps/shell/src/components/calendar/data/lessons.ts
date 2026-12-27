/** The bell and the lessons on it, in the shapes the calendar's views draw. */
import type { TimetableOccurrenceDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { BellPeriod, OwnPeriod } from '@edforge/ui'

interface RungPeriod {
  id: string
  name: string
  startTime: string
  endTime: string
  periodType: string
}

const BREAKS = new Set(['lunch', 'recess'])

/** In time order, without the minutes between classes. */
export function bellOf(periods: readonly RungPeriod[]): BellPeriod[] {
  return periods
    .filter((period) => period.periodType !== 'passing')
    .map(({ id, name, startTime, endTime, periodType }): BellPeriod => ({ id, name, start: minutesOf(startTime), end: minutesOf(endTime), ...(BREAKS.has(periodType) && { isBreak: true }) }))
    .sort((a, b) => a.start - b.start)
}

export interface OwnLesson extends OwnPeriod {
  /** The bell period it is in. */
  period: string
  subject?: string
  /** The classroom's teacher of record, when it has one stored. */
  teacher?: string
}

/** "6 A" for "Grade 6 A"; a grade with one class keeps its whole name. */
export const edgeLabel = (name: string) => (/^Grade \S+ \S/.test(name) ? name.slice('Grade '.length) : name === 'Kindergarten' ? 'K' : name)

export function ownLessons(meetings: readonly TimetableOccurrenceDto[], formatTime: (minute: number) => string): OwnLesson[] {
  return meetings.flatMap((meeting): OwnLesson[] => {
    const { date, startTime, endTime, classPeriodId, sectionId, sectionName, courseName, room } = meeting
    // Without its times a lesson has no place on the day.
    if (!startTime || !endTime) return []
    const start = minutesOf(startTime)
    const end = minutesOf(endTime)
    const subject = courseName ?? undefined
    const teacher = meeting.staff.find((each) => each.role === 'primary')?.name
    return [
      {
        id: `lesson:${date}:${classPeriodId}:${sectionId}`,
        date,
        period: classPeriodId,
        start,
        end,
        title: edgeLabel(sectionName),
        ...(subject && { subject }),
        ...(teacher && { teacher }),
        where: room ?? '',
        label: [subject, sectionName, `${formatTime(start)} to ${formatTime(end)}`, room].filter(Boolean).join(', '),
      },
    ]
  })
}
