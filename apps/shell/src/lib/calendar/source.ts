/**
 * CalendarSource (#717 CK-05): what the calendar views read, kept apart from
 * where it comes from. A source names the reads one BS range needs for the
 * layers shown (one read per layer per range, each a query of its own), and
 * `mergeRange` turns their answers into the events and day statuses a view
 * draws. v1 reads today's data; a v2 source (events plus the ledger, behind a
 * future `calendarV2` flag) returns the same `SourceChunk`s from its own reads.
 */
import type { CalendarEvent } from '@edforge/ui'
import { addIsoDays, type IsoRange } from '@edforge/date-utils'
import type { LayerId } from './search'

export type NonInstructionalReason = 'holiday' | 'vacation' | 'weekend' | 'break' | 'non_instructional' | 'outside_year'

export interface DayStatus {
  instructional: boolean
  reason?: NonInstructionalReason
  /** The holiday, closure or event named on the day's calendar row. */
  name?: string
}

/** A term with its dates, for the toolbar's "Term 3". */
export interface TermSpan {
  id: string
  name: string
  start: string
  end: string
}

export interface LayeredEvent extends CalendarEvent {
  layer: LayerId
  /** Kept on an event added one at a time (`/calendar-events`). */
  location?: string
  notes?: string
}

/** One read's answer; every field is optional because each read fills only its own. */
export interface SourceChunk {
  events?: LayeredEvent[]
  /** By AD day. */
  days?: Record<string, DayStatus>
  /** The school's week, 0 = Sunday. */
  schoolWeek?: number[]
  /** School days in the range, from the ledger. */
  schoolDays?: number
  terms?: TermSpan[]
  /** Layers whose read failed on the server (`null` in the merged calendar): unknown, never empty. */
  unavailable?: LayerId[]
}

export interface SourceRead {
  /** Query key; holds the school id as its own segment, so a school switch clears it. */
  key: readonly unknown[]
  /** The layers this read feeds. */
  layers: readonly LayerId[]
  fetch: (signal?: AbortSignal) => Promise<SourceChunk>
  /** How long an answer stays fresh. */
  staleTime: number
}

export interface CalendarSource {
  version: 'v1' | 'v2'
  reads(schoolId: string, range: IsoRange, layers: readonly LayerId[]): SourceRead[]
  /** The days ledger alone for a range: the same read `reads` makes for closures, so both share its cache. */
  ledger(schoolId: string, range: IsoRange): SourceRead
}

/** The words a source needs for items that have no name of their own. */
export interface SourceWords {
  closed: (reason: NonInstructionalReason) => string
  /** A term's exam week, its own row apart from the term's band (L-20): "Exam week · Third term". */
  examWeek: (term: string) => string
  marksDue: (term: string) => string
  reportCards: (term: string) => string
  /** A day's approved staff leave: "3 on leave", or the names for a leader. */
  onLeave: (count: number, names: readonly string[]) => string
}

export interface RangeView {
  events: LayeredEvent[]
  days: Record<string, DayStatus>
  schoolWeek: number[] | null
  schoolDays: number | null
  terms: TermSpan[]
  /** Shown layers the server could not read for this range. */
  unavailable: LayerId[]
}

const CLOSED_REASONS: readonly NonInstructionalReason[] = ['holiday', 'vacation', 'break', 'non_instructional']

const endOf = (e: CalendarEvent) => (e.end && e.end > e.start ? e.end : e.start)

function overlaps(e: CalendarEvent, range: IsoRange) {
  return e.start <= range.end && endOf(e) >= range.start
}

/**
 * Closed days the ledger knows that no closure block covers, as one event per
 * run of days with the same reason and name: the day's name ("Bibah
 * Panchami"), else its reason ("Holiday", "Vacation").
 */
export function closureRuns(
  days: Readonly<Record<string, DayStatus>>,
  covered: ReadonlySet<string>,
  words: Pick<SourceWords, 'closed'>,
): LayeredEvent[] {
  const runs: LayeredEvent[] = []
  let open: LayeredEvent | null = null
  let openReason: NonInstructionalReason | undefined
  let openName: string | undefined
  for (const day of Object.keys(days).sort()) {
    const status = days[day]
    const closed = !status.instructional && !!status.reason && CLOSED_REASONS.includes(status.reason) && !covered.has(day)
    if (closed && open && openReason === status.reason && openName === status.name && addIsoDays(endOf(open), 1) === day) {
      open.end = day
      continue
    }
    if (open) runs.push(open)
    open = closed
      ? { id: `closed:${day}`, layer: 'closures', role: 'closure', title: status.name || words.closed(status.reason!), start: day, end: day }
      : null
    openReason = closed ? status.reason : undefined
    openName = closed ? status.name : undefined
  }
  if (open) runs.push(open)
  return runs.map((e) => (e.end === e.start ? { ...e, end: undefined } : e))
}

const examStem = (title: string) => title.toLowerCase().replace(/exam week\s*·/g, '').replace(/\bexams?\b/g, '').replace(/\s+/g, ' ').trim()

function sameExamName(a: string, b: string): boolean {
  const x = examStem(a)
  const y = examStem(b)
  return x !== '' && y !== '' && (x === y || x.includes(y) || y.includes(x))
}

/** The answers of one range's reads, joined for the layers shown. */
export function mergeRange(
  chunks: readonly SourceChunk[],
  range: IsoRange,
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
): RangeView {
  const days: Record<string, DayStatus> = {}
  let schoolWeek: number[] | null = null
  let schoolDays: number | null = null
  const terms: TermSpan[] = []
  const named: LayeredEvent[] = []
  const unavailable = new Set<LayerId>()
  for (const chunk of chunks) {
    for (const id of chunk.unavailable ?? []) if (layers.includes(id)) unavailable.add(id)
    Object.assign(days, chunk.days)
    if (chunk.schoolWeek) schoolWeek = chunk.schoolWeek
    if (chunk.schoolDays !== undefined) schoolDays = chunk.schoolDays
    if (chunk.terms) terms.push(...chunk.terms)
    if (chunk.events) named.push(...chunk.events)
  }

  const seen = new Set<string>()
  const events: LayeredEvent[] = []
  for (const e of named) {
    if (!layers.includes(e.layer) || !overlaps(e, range)) continue
    // An exam block and its term's exam window are the same week.
    const sameAs = e.role === 'exam' ? `exam|${e.start}|${endOf(e)}` : e.id
    if (seen.has(sameAs)) continue
    seen.add(sameAs)
    if (e.role === 'exam') {
      // The term's block and the exam itself carry one name over spans that meet: one row, the wider span.
      const twin = events.findIndex((o) => o.role === 'exam' && sameExamName(o.title, e.title) && o.start <= endOf(e) && e.start <= endOf(o))
      if (twin >= 0) {
        const o = events[twin]!
        if (endOf(e) > endOf(o) || e.start < o.start) events[twin] = { ...o, start: e.start < o.start ? e.start : o.start, ...(endOf(e) > endOf(o) ? { end: endOf(e) } : {}) }
        continue
      }
    }
    events.push(e)
  }

  if (layers.includes('closures')) {
    const covered = new Set<string>()
    for (const e of events) {
      if (e.role !== 'closure') continue
      for (let d = e.start; d <= endOf(e); d = addIsoDays(d, 1)) covered.add(d)
    }
    events.push(...closureRuns(days, covered, words))
  }

  events.sort((a, b) => a.start.localeCompare(b.start) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
  return { events, days, schoolWeek, schoolDays, terms, unavailable: [...unavailable] }
}

/**
 * The terms a range overlaps, in date order: a month's header names the terms
 * that cover the month shown, never the term today is in (#976 QA P1-6).
 * Two when the month spans two terms, none when no term covers it.
 */
export function termsIn(terms: readonly TermSpan[], range: IsoRange): TermSpan[] {
  return terms.filter((t) => t.start <= range.end && t.end >= range.start).sort((a, b) => a.start.localeCompare(b.start))
}

/** The term a day falls in, else the one that holds most of the range. */
export function termFor(terms: readonly TermSpan[], day: string, range: IsoRange): TermSpan | undefined {
  const holding = terms.find((t) => t.start <= day && t.end >= day)
  if (holding) return holding
  return terms.find((t) => t.start <= range.end && t.end >= range.start)
}
