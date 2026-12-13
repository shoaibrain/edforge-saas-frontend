/**
 * Calendar marks (SET-A5, calendar spec §4.2): one key for every calendar.
 * `markOf` turns a calendar date's server classification into ONE mark and an
 * optional event dot; `MARK_CLASSES` draws it on the day number.
 */
import type { CalendarBlockDescriptor, CalendarEventDescriptor } from '@aibrains/shared-types'

export type CalendarMark = 'vacation' | 'holiday' | 'exam' | 'staff' | 'test' | 'short' | 'off'

export interface CalendarDayInput {
  eventType?: CalendarEventDescriptor
  /** The other events on the date (`calendarEvents[].eventType`). */
  events?: readonly CalendarEventDescriptor[]
  blockDescriptor?: CalendarBlockDescriptor
  isInstructionalDay?: boolean
  isHoliday?: boolean
  isWeekend?: boolean
  /** The day's name ("Dashain", "Winter vacation"), said with its mark. */
  name?: string
  /** The school event's name, said with the dot. */
  eventName?: string
  /** A bell set on the date itself (SET-B7), with the bell's name when known. */
  bell?: { name?: string }
}

export interface DayMark {
  mark: CalendarMark | null
  /** A school event on the day: a green dot under the number. */
  dot: boolean
  closed: boolean
}

/** Highest first. A closed day beats an exam week around it; events only add the dot. */
export const MARK_PRIORITY: readonly CalendarMark[] = ['vacation', 'holiday', 'exam', 'staff', 'test', 'short', 'off']

const BY_EVENT: Partial<Record<CalendarEventDescriptor, CalendarMark>> = {
  exam_window: 'exam',
  monthly_test: 'test',
  holiday: 'holiday',
  non_instructional_day: 'holiday',
  weather_day: 'holiday',
  break: 'vacation',
  teacher_only: 'staff',
  in_service: 'staff',
  student_holiday: 'staff',
  early_release: 'short',
  late_start: 'short',
}

const BY_BLOCK: Partial<Record<CalendarBlockDescriptor, CalendarMark>> = {
  religious_festival: 'holiday',
  national_observance: 'holiday',
  school_vacation: 'vacation',
  exam_block: 'exam',
}

const EVENTS = new Set<CalendarEventDescriptor>(['school_program', 'conference_day', 'graduation', 'make_up_day', 'other'])

export function markOf(day: CalendarDayInput): DayMark {
  const types = [day.eventType, ...(day.events ?? [])].filter((t): t is CalendarEventDescriptor => !!t)
  const found = new Set<CalendarMark>()
  for (const t of types) {
    const m = BY_EVENT[t]
    if (m) found.add(m)
  }
  const fromBlock = day.blockDescriptor && BY_BLOCK[day.blockDescriptor]
  if (fromBlock) found.add(fromBlock)
  if (day.isHoliday) found.add('holiday')
  if (day.isWeekend) found.add('off')
  const dot = types.some((t) => EVENTS.has(t))
  if (day.isInstructionalDay === false && !day.isWeekend && !dot && found.size === 0) found.add('holiday')
  const mark = MARK_PRIORITY.find((m) => found.has(m)) ?? null
  return { mark, dot, closed: mark === 'holiday' || mark === 'vacation' }
}

/** i18n keys (`calendar` namespace) and English defaults for each mark's spoken words. */
export const MARK_LABELS: Record<CalendarMark | 'event', { key: string; en: string }> = {
  vacation: { key: 'marks.vacation', en: 'Vacation, school closed' },
  holiday: { key: 'marks.holiday', en: 'Holiday, school closed' },
  exam: { key: 'marks.exam', en: 'Exam day' },
  staff: { key: 'marks.staff', en: 'Staff only' },
  test: { key: 'marks.test', en: 'Monthly test' },
  short: { key: 'marks.short', en: 'Short day' },
  off: { key: 'marks.off', en: 'No school' },
  event: { key: 'marks.event', en: 'School event' },
}

/** The day number's look for each mark; the number is a circle. */
export const MARK_CLASSES: Record<CalendarMark, string> = {
  exam: 'bg-[rgb(var(--cal-exam-bg))] text-[rgb(var(--cal-exam-fg))]',
  test: 'bg-[rgb(var(--cal-test-bg))] text-[rgb(var(--cal-test-fg))] shadow-[inset_0_0_0_1.5px_rgb(var(--cal-exam))]',
  holiday: 'bg-[rgb(var(--cal-holiday-bg))] text-[rgb(var(--cal-holiday-fg))]',
  vacation: 'bg-[rgb(var(--cal-vacation-bg))] text-[rgb(var(--cal-vacation-fg))]',
  staff: 'bg-[rgb(var(--cal-staff-bg))] text-[rgb(var(--cal-staff-fg))]',
  short: 'bg-[linear-gradient(to_top,rgb(var(--cal-short))_50%,transparent_50%)] text-[rgb(var(--cal-short-fg))]',
  off: 'text-[rgb(var(--cal-day-off-text))]',
}

export const TODAY_CLASSES =
  'bg-[rgb(var(--cal-today))] font-bold text-[rgb(var(--cal-on-today))] shadow-[0_0_0_2px_rgb(var(--cal-surface)),0_0_0_3.5px_rgb(var(--cal-today))]'

/** A bell set on the date itself: a small bell at the day's top corner. */
export const BELL_PIN_CLASSES = 'pointer-events-none absolute start-0.5 top-0.5 h-2.5 w-2.5 text-[rgb(var(--tint-ink))]'

export const EVENT_DOT_CLASSES = 'absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[rgb(var(--cal-event))]'
