/**
 * Data the school calendar components draw. They hold none of it: a page
 * passes the months, terms, holidays, events and today in.
 *
 * Every day is an ISO calendar day (YYYY-MM-DD, Gregorian); ranges are
 * inclusive. The school's calendar decides how days group into months.
 */

export type CalendarSystem = 'bikram_sambat' | 'gregorian'

/** One crayon per term, in order. */
export type TermColor = 'teal' | 'blue' | 'violet' | 'orange'

export interface CalendarTerm {
  id: string
  name: string
  start: string
  end: string
  color: TermColor
  exams?: { start: string; end: string; name?: string }[]
}

/** A holiday (school closed) or an event (school open). `end` absent = one day. */
export interface CalendarMark {
  id: string
  kind: 'holiday' | 'event'
  name: string
  start: string
  end?: string
}

/** A month of the school's calendar. `key` is its year-month there, e.g. '2083-08'. */
export interface CalendarMonth {
  key: string
  firstDay: string
  lastDay: string
}
