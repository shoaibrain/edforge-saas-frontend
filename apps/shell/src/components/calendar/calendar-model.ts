/**
 * What is on a day or a month, and how it is read aloud. Shared by
 * MonthGrid and YearStrip; every sentence goes through the caller's `t`.
 */

import {
  BS_MONTH_NAMES_EN,
  BS_MONTH_NAMES_NE,
  DAY_NAMES_EN,
  DAY_NAMES_NE,
  gregorianToBs,
  localDigits,
  schoolDateParts,
} from '@edforge/date-utils'
import { weekdayIndex } from './months'
import type { CalendarMark, CalendarMonth, CalendarSystem, CalendarTerm, TermColor } from './types'

export type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ExamOnDay {
  term: CalendarTerm
  name?: string
}

export interface DayFacts {
  day: string
  isToday: boolean
  terms: CalendarTerm[]
  exams: ExamOnDay[]
  holidays: CalendarMark[]
  events: CalendarMark[]
}

const SEPARATOR = ' · '

function overlaps(start: string, end: string, from: string, to: string): boolean {
  return start <= to && end >= from
}

function markEnd(mark: CalendarMark): string {
  return mark.end && mark.end >= mark.start ? mark.end : mark.start
}

/** Terms, exams, holidays and events in [from, to]. */
export function factsBetween(from: string, to: string, terms: CalendarTerm[], marks: CalendarMark[]) {
  const inTerms = terms.filter((term) => overlaps(term.start, term.end, from, to))
  const exams: ExamOnDay[] = []
  for (const term of terms) {
    for (const exam of term.exams ?? []) {
      if (overlaps(exam.start, exam.end, from, to)) exams.push({ term, name: exam.name })
    }
  }
  const inRange = marks.filter((mark) => overlaps(mark.start, markEnd(mark), from, to))
  return {
    terms: inTerms,
    exams,
    holidays: inRange.filter((mark) => mark.kind === 'holiday'),
    events: inRange.filter((mark) => mark.kind === 'event'),
  }
}

export function dayFacts(day: string, terms: CalendarTerm[], marks: CalendarMark[], today: string): DayFacts {
  return { day, isToday: day === today, ...factsBetween(day, day, terms, marks) }
}

function nepali(language: string): boolean {
  return /^ne(\b|[-_])/i.test(language)
}

export function weekdayName(day: string, language: string): string {
  return (nepali(language) ? DAY_NAMES_NE : DAY_NAMES_EN)[weekdayIndex(day)]
}

/** Column headers, starting on the school's week start: full and short names. */
export function weekdayHeaders(weekStartsOn: 'sunday' | 'monday', language: string) {
  const names = nepali(language) ? DAY_NAMES_NE : DAY_NAMES_EN
  const first = weekStartsOn === 'monday' ? 1 : 0
  return Array.from({ length: 7 }, (_, i) => {
    const full = names[(first + i) % 7]
    return { full, short: nepali(language) ? full.replace(/बार$/, '') : full.slice(0, 3) }
  })
}

function bsOf(day: string) {
  try {
    return gregorianToBs(day)
  } catch {
    return null
  }
}

/** The big and small date of a day cell: BS day over AD day in a BS school, the AD day alone otherwise. */
export function dayNumbers(day: string, calendar: CalendarSystem, language: string): { primary: string; secondary: string | null } {
  const adDay = Number(day.slice(8, 10))
  const bs = calendar === 'bikram_sambat' ? bsOf(day) : null
  if (!bs) return { primary: localDigits(adDay, language), secondary: null }
  if (adDay === 1) {
    const monthDay = schoolDateParts(day, 'monthDay', { calendar: 'gregorian', language })
    return { primary: localDigits(bs.day, language), secondary: monthDay?.primary ?? localDigits(adDay, language) }
  }
  return { primary: localDigits(bs.day, language), secondary: localDigits(adDay, language) }
}

/** A day's full date: "Friday 12 Mangsir 2083, November 28, 2026" (BS) or "Saturday November 28, 2026". */
export function dayDate(day: string, calendar: CalendarSystem, language: string, t: Translate): string {
  const weekday = weekdayName(day, language)
  const ad = schoolDateParts(day, 'long', { calendar: 'gregorian', language })?.primary ?? day
  const bs = calendar === 'bikram_sambat' ? bsOf(day) : null
  if (!bs) return t('calendar.dayDateAd', { weekday, ad })
  const names = nepali(language) ? BS_MONTH_NAMES_NE : BS_MONTH_NAMES_EN
  const bsText = `${localDigits(bs.day, language)} ${names[bs.month - 1]} ${localDigits(bs.year, language)}`
  return t('calendar.dayDateBs', { weekday, bs: bsText, ad })
}

export function examName(exam: ExamOnDay, t: Translate): string {
  return exam.name ?? t('calendar.examOfTerm', { term: exam.term.name })
}

/** The lines the details row lists, in reading order. */
export function factLines(facts: DayFacts, t: Translate): string[] {
  return [
    ...(facts.isToday ? [t('calendar.today')] : []),
    ...facts.holidays.map((mark) => t('calendar.holiday', { name: mark.name })),
    ...facts.events.map((mark) => t('calendar.event', { name: mark.name })),
    ...facts.exams.map((exam) => t('calendar.exam', { name: examName(exam, t) })),
    ...facts.terms.map((term) => term.name),
  ]
}

/** "Friday 12 Mangsir 2083, November 28, 2026 · Today · Holiday: Tihar · Term 1". */
export function dayLabel(facts: DayFacts, calendar: CalendarSystem, language: string, t: Translate): string {
  return [dayDate(facts.day, calendar, language, t), ...factLines(facts, t)].join(SEPARATOR)
}

/** "Mangsir 2083 · Term 1 · Exams: Midterm · 2 holidays · 1 event · Today". */
export function monthLabel(
  title: string,
  month: CalendarMonth,
  terms: CalendarTerm[],
  marks: CalendarMark[],
  today: string,
  language: string,
  t: Translate,
): string {
  const facts = factsBetween(month.firstDay, month.lastDay, terms, marks)
  const parts = [title]
  if (today >= month.firstDay && today <= month.lastDay) parts.push(t('calendar.today'))
  parts.push(facts.terms.length ? facts.terms.map((term) => term.name).join(', ') : t('calendar.year.noTerm'))
  if (facts.exams.length) parts.push(t('calendar.year.exams', { names: uniqueNames(facts.exams.map((exam) => examName(exam, t))) }))
  if (facts.holidays.length) parts.push(t('calendar.year.holidays', { count: facts.holidays.length, n: localDigits(facts.holidays.length, language) }))
  if (facts.events.length) parts.push(t('calendar.year.events', { count: facts.events.length, n: localDigits(facts.events.length, language) }))
  return parts.join(SEPARATOR)
}

function uniqueNames(names: string[]): string {
  return [...new Set(names)].join(', ')
}

/** Static class names per crayon, so Tailwind sees every one. */
export const TERM_CLASSES: Record<TermColor, { band: string; chip: string }> = {
  teal: {
    band: 'bg-[rgb(var(--crayon-teal))]',
    chip: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  },
  blue: {
    band: 'bg-[rgb(var(--crayon-blue))]',
    chip: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  },
  violet: {
    band: 'bg-[rgb(var(--crayon-violet))]',
    chip: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  },
  orange: {
    band: 'bg-[rgb(var(--crayon-orange))]',
    chip: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  },
}

export const INK_CLASSES: Record<TermColor, string> = {
  teal: 'text-[rgb(var(--crayon-teal-ink))]',
  blue: 'text-[rgb(var(--crayon-blue-ink))]',
  violet: 'text-[rgb(var(--crayon-violet-ink))]',
  orange: 'text-[rgb(var(--crayon-orange-ink))]',
}
