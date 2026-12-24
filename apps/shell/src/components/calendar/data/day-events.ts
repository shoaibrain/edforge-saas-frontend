/**
 * What the school puts on a date itself: an assembly at 10:00, a staff meeting
 * after school. Days off, exams and anything a block already gives come from
 * the school's year.
 */
import type { CalendarDateResponseDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { CalendarItem } from '@edforge/ui'
import { EXAMS, FAMILIES, GRADES_DUE, isFamily, isFor, LEADERS, MEETINGS, SCHOOL_EVENTS, TEACHING } from './who-sees'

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
      // One about some grades is for those who teach them.
      return staff && (!event.gradeLevelScope?.length || isFor(personas, TEACHING))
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

/** About other grades than the person's. Staff meetings and staff work stay theirs whatever grade they are about. */
function isOtherGrades(event: DayEvent, personas: readonly string[], grades: readonly string[] | null): boolean {
  if (grades === null || !event.gradeLevelScope?.length || event.gradeLevelScope.some((grade) => grades.includes(grade))) return false
  return isFamily(personas) || (!isMeeting(event) && event.audience !== 'faculty')
}

/** A month's cell has room for what it is, not for what it is about: "Clubs", "Exams, 9 to 12". */
function shortOf(title: string): string | undefined {
  const short = title
    .split(': ')[0]!
    .replace(/, Grades /, ', ')
    .replace(/, Kindergarten to Grade /, ', K to ')
  return short === title ? undefined : short
}

/** `grades` are the ones the person teaches, is in or has a child in; null for whoever sees them all. */
export function dayEventItems(dates: readonly CalendarDateResponseDto[], personas: readonly string[], grades: readonly string[] | null): CalendarItem[] {
  return dates.flatMap(({ date, calendarEvents }) =>
    calendarEvents.flatMap((event, i): CalendarItem[] => {
      const { description, startTime, endTime } = event
      // An all-day one is the day's own name, which the year's blocks and closures give.
      if (!ON.has(event.eventType) || event.isAllDay || !startTime || !description || !isTheirs(event, personas) || isOtherGrades(event, personas, grades)) return []
      const short = shortOf(description)
      return [
        {
          id: `day-event:${date}:${i}`,
          kind: kindOf(event, personas),
          title: description,
          ...(short && { short }),
          start: date.slice(0, 10),
          startMinute: minutesOf(startTime),
          ...(endTime && { endMinute: minutesOf(endTime) }),
        },
      ]
    }),
  )
}
