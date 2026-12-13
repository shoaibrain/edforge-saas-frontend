/**
 * Each day's classification for the year's mini months (SET-B2, CalMarks), from
 * reads the page already makes: the ledger (school day or not, the weekly day
 * off), the year's calendar dates (their events and names), its calendar
 * blocks (holidays, breaks, exam blocks), the terms' exam weeks and the dates'
 * own bells (SET-B7, named from `bellNames` when the bells are already read). `markOf`
 * in the calendar kit turns each into one mark.
 */
import type { CalendarBlockDescriptor, CalendarEventDescriptor } from '@aibrains/shared-types'
import type { CalendarDayInput } from '@edforge/ui'
import type { CalendarDateLike, Ledger, PlanTerm } from './plan'

export interface BlockLike {
  blockName?: string
  blockDescriptor?: CalendarBlockDescriptor
  startDate: string
  endDate: string
}

const DAY_MS = 86_400_000
const day = (iso: string) => iso.slice(0, 10)

function eachDay(from: string, to: string, visit: (iso: string) => void) {
  const end = Date.parse(day(to))
  for (let t = Date.parse(day(from)); t <= end; t += DAY_MS) visit(new Date(t).toISOString().slice(0, 10))
}

const DOT_EVENTS = new Set(['school_program', 'conference_day', 'graduation', 'make_up_day', 'other'])

export function yearDayInputs({
  ledger,
  dates,
  blocks,
  terms,
  bellNames,
}: {
  ledger: Ledger | undefined
  dates: readonly CalendarDateLike[]
  blocks: readonly BlockLike[]
  terms: readonly PlanTerm[]
  bellNames?: ReadonlyMap<string, string>
}): Record<string, CalendarDayInput> {
  const out: Record<string, CalendarDayInput> = {}
  const at = (iso: string) => (out[iso] ??= {})
  for (const d of ledger?.days ?? []) {
    const input = at(day(d.date))
    input.isInstructionalDay = d.isInstructionalDay
    if (d.reason === 'weekend') input.isWeekend = true
    if (d.name) input.name = d.name
  }
  for (const d of dates) {
    const input = at(day(d.date))
    const events = d.calendarEvents ?? []
    input.events = [...(input.events ?? []), ...events.map((e) => e.eventType as CalendarEventDescriptor)]
    const dot = events.find((e) => DOT_EVENTS.has(e.eventType) && e.description?.trim())
    if (dot) input.eventName = dot.description!.trim()
    const named = events.find((e) => !DOT_EVENTS.has(e.eventType) && e.description?.trim())
    if (named && !input.name) input.name = named.description!.trim()
    if (d.bellScheduleId) input.bell = { name: bellNames?.get(d.bellScheduleId) }
  }
  for (const b of blocks) {
    if (!b.blockDescriptor) continue
    eachDay(b.startDate, b.endDate, (iso) => {
      const input = at(iso)
      input.blockDescriptor ??= b.blockDescriptor
      if (b.blockName && !input.name) input.name = b.blockName
    })
  }
  for (const term of terms) {
    if (!term.examStart || !term.examEnd) continue
    eachDay(term.examStart, term.examEnd, (iso) => {
      const input = at(iso)
      if (input.isWeekend) return
      if (!input.events?.includes('exam_window')) input.events = [...(input.events ?? []), 'exam_window']
    })
  }
  return out
}
