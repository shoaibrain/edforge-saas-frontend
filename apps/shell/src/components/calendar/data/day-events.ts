/**
 * What the school puts on a date itself: an assembly at 10:00, a staff meeting
 * after school. Days off, exams and anything a block already gives come from
 * the school's year.
 */
import type { CalendarDateResponseDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { CalendarItem } from '@edforge/ui'
import { FAMILIES, isFamily, isFor, MEETINGS, SCHOOL_EVENTS } from './who-sees'

type DayEvent = CalendarDateResponseDto['calendarEvents'][number]

const ON = new Set<DayEvent['eventType']>(['school_program', 'conference_day', 'graduation', 'other'])
const isMeeting = (event: DayEvent) => event.eventType === 'conference_day' || event.category === 'professional_development'

function isTheirs(event: DayEvent, personas: readonly string[]): boolean {
  const family = isFor(personas, FAMILIES)
  const staff = !isFamily(personas)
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

export function dayEventItems(dates: readonly CalendarDateResponseDto[], personas: readonly string[]): CalendarItem[] {
  return dates.flatMap(({ date, calendarEvents }) =>
    calendarEvents.flatMap((event, i): CalendarItem[] => {
      const { description, startTime, endTime } = event
      // An all-day one is the day's own name, which the year's blocks and closures give.
      if (!ON.has(event.eventType) || event.isAllDay || !startTime || !description || !isTheirs(event, personas)) return []
      return [
        {
          id: `day-event:${date}:${i}`,
          kind: isMeeting(event) && !isFamily(personas) ? 'meeting' : event.category === 'academic' ? 'academic' : 'school',
          title: description,
          start: date.slice(0, 10),
          startMinute: minutesOf(startTime),
          ...(endTime && { endMinute: minutesOf(endTime) }),
          ...(event.gradeLevelScope?.length && { who: gradeWords(event.gradeLevelScope) }),
        },
      ]
    }),
  )
}

function gradeWords(grades: readonly string[]): string {
  const names = grades.map((grade) => (/^\d+$/.test(grade) ? `Grade ${grade}` : grade))
  return names.length > 3 ? `${names.length} grades` : names.join(', ')
}
