/**
 * What the school puts on a date itself: an assembly at 10:00, a staff meeting
 * after school. Days off, exams and anything a block already gives come from
 * the school's year.
 */
import type { CalendarDateResponseDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { CalendarItem } from '@edforge/ui'
import { EXAMS, FAMILIES, GRADES_DUE, isFamily, isFor, LEADERS, MEETINGS, SCHOOL_EVENTS } from './who-sees'

type DayEvent = CalendarDateResponseDto['calendarEvents'][number]

const ON = new Set<DayEvent['eventType']>(['school_program', 'conference_day', 'graduation', 'exam_window', 'other'])
const isExam = (event: DayEvent) => event.eventType === 'exam_window'
/** Work the staff hand in for an exam, not the exam. */
const isDue = (event: DayEvent) => !isExam(event) && event.category === 'assessment' && event.audience === 'faculty'
const isMeeting = (event: DayEvent) => event.eventType === 'conference_day' || event.category === 'professional_development'

function isTheirs(event: DayEvent, personas: readonly string[]): boolean {
  const family = isFor(personas, FAMILIES)
  const staff = !isFamily(personas)
  if (isExam(event)) return isFor(personas, EXAMS)
  if (isDue(event)) return isFor(personas, GRADES_DUE)
  // The office's own business, not the school's.
  if (event.category === 'administrative') return isFor(personas, LEADERS)
  switch (event.audience) {
    case 'faculty':
      return staff
    case 'students':
      return isFor(personas, ['student', 'parent']) || isFor(personas, SCHOOL_EVENTS)
    case 'parents':
      return personas.includes('parent') || (staff && isFor(personas, isMeeting(event) ? MEETINGS : SCHOOL_EVENTS))
    default:
      return family || isFor(personas, isMeeting(event) ? MEETINGS : SCHOOL_EVENTS)
  }
}

function kindOf(event: DayEvent, personas: readonly string[]): string {
  if (isExam(event)) return 'exam'
  if (isDue(event)) return 'deadline'
  if (isMeeting(event) && !isFamily(personas)) return 'meeting'
  return event.category === 'academic' ? 'academic' : 'school'
}

export function dayEventItems(dates: readonly CalendarDateResponseDto[], personas: readonly string[]): CalendarItem[] {
  return dates.flatMap(({ date, calendarEvents }) =>
    calendarEvents.flatMap((event, i): CalendarItem[] => {
      const { description, startTime, endTime } = event
      // An all-day one is the day's own name, which the year's blocks and closures give.
      if (!ON.has(event.eventType) || event.isAllDay || !startTime || !description || !isTheirs(event, personas)) return []
      return [
        {
          id: `day-event:${date}:${i}`,
          kind: kindOf(event, personas),
          title: description,
          start: date.slice(0, 10),
          startMinute: minutesOf(startTime),
          ...(endTime && { endMinute: minutesOf(endTime) }),
        },
      ]
    }),
  )
}
