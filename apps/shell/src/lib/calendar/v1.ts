/**
 * CalendarSource v1 (#717 CK-05): today's data, read only.
 *
 * - Day statuses and closed days: the academics school-calendar ledger (ADR-04),
 *   `GET /academics/attendance/school-calendar?schoolId&from&to&include=blocks`,
 *   one read per range. It says whether each day is a school day, why not and
 *   the name on the day's calendar row, so a closed day shows by its name
 *   ("Bibah Panchami"), else its reason ("Holiday"). With `include=blocks` it
 *   also carries the range's calendar blocks.
 * - Named closures, school events and staff days: calendar blocks. With the
 *   closures layer they come with the ledger; without it (no `attendance:view`)
 *   from `GET /calendar-blocks?schoolId&from&to`, one read per range. A ledger
 *   answer without blocks (an older server) reads them there too.
 * - Terms and exam weeks: the current year's grading periods, one read per
 *   school (`GET /schools/:id/academic-years/current`, then its grading periods).
 *
 * - Exams, fee due dates and staff leave (R4B-9): the same ledger read with
 *   `include=exams,fees,leave`. The server leaves out a layer the caller may
 *   not see and sends `null` for one it could not read: that layer is named
 *   unavailable, never drawn empty. Exams sit on the terms layer.
 *
 * Timetables have no calendar read and are not a layer here.
 */
import type { CalendarBlockListItemDto, CalendarBlockListResponseDto, SchoolCalendarResponseDto } from '@aibrains/shared-types'
import type { IsoRange } from '@edforge/date-utils'
import { rangeKey } from '@edforge/date-utils'
import type { QueryClient } from '@tanstack/react-query'
import { readApiError } from '@edforge/api-client'
import { currentAcademicYearKey, SCHOOL_READ_STALE_MS } from '@edforge/api-client/school-reads'
import { apiGet } from '../api'
import type { CalendarSource, DayStatus, LayeredEvent, SourceChunk, SourceRead, SourceWords, TermSpan } from './source'
import type { LayerId } from './search'

const FIVE_MINUTES = 5 * 60 * 1000
const BLOCK_PAGE = 200
const BLOCK_PAGES = 5

export interface GradingPeriodRow {
  termId?: string
  id?: string
  name: string
  startDate: string
  endDate: string
  gradesDueDate?: string
  reportCardDate?: string
  examStartDate?: string
  examEndDate?: string
  isActive?: boolean
}

const day = (value: string | undefined) => (value ? value.slice(0, 10) : undefined)

export function ledgerChunk(res: Pick<SchoolCalendarResponseDto, 'days' | 'schoolWeek' | 'instructionalDays'>): SourceChunk {
  const days: Record<string, DayStatus> = {}
  for (const d of res.days) {
    days[d.date.slice(0, 10)] = { instructional: d.isInstructionalDay, ...(d.reason && { reason: d.reason }), ...(d.name && { name: d.name }) }
  }
  return { days, schoolWeek: res.schoolWeek, schoolDays: res.instructionalDays }
}

const CLOSING = new Set<string>(['holiday', 'non_instructional_day', 'break', 'weather_day'])
const STAFF = new Set<string>(['teacher_only', 'student_holiday', 'in_service'])
const EXAM = new Set<string>(['exam_window', 'monthly_test'])

/** A block from the blocks list, or from the ledger's `include=blocks` (where the child event type is optional). */
type BlockFields = Pick<CalendarBlockListItemDto, 'blockId' | 'blockName' | 'blockDescriptor' | 'startDate' | 'endDate'> & {
  childEventType?: CalendarBlockListItemDto['childEventType']
}

export function blockEvent(block: BlockFields): LayeredEvent {
  const start = block.startDate.slice(0, 10)
  const end = block.endDate.slice(0, 10)
  const base = { id: `block:${block.blockId}`, title: block.blockName, start, ...(end > start && { end }) }
  const type = block.childEventType ?? ''
  if (block.blockDescriptor === 'exam_block' || EXAM.has(type)) return { ...base, layer: 'terms', role: 'exam' }
  if (STAFF.has(type)) return { ...base, layer: 'staff', role: 'staff' }
  if (CLOSING.has(type)) return { ...base, layer: 'closures', role: 'closure' }
  return { ...base, layer: 'events', role: 'event' }
}

export function termsChunk(periods: readonly GradingPeriodRow[], words: Pick<SourceWords, 'examWeek' | 'marksDue' | 'reportCards'>): SourceChunk {
  const terms: TermSpan[] = []
  const events: LayeredEvent[] = []
  for (const p of periods) {
    if (p.isActive === false) continue
    const id = p.termId ?? p.id ?? p.name
    const start = day(p.startDate)
    const end = day(p.endDate)
    if (start && end) terms.push({ id, name: p.name, start, end })
    const examStart = day(p.examStartDate)
    const examEnd = day(p.examEndDate) ?? examStart
    if (examStart && examEnd) {
      // Named as the exam week, never as the term: the term is the band (L-20).
      events.push({ id: `term:${id}:exams`, layer: 'terms', role: 'exam', title: words.examWeek(p.name), start: examStart, ...(examEnd > examStart && { end: examEnd }) })
    }
    const due = day(p.gradesDueDate)
    if (due) events.push({ id: `term:${id}:marks`, layer: 'terms', role: 'exam', title: words.marksDue(p.name), start: due })
    const cards = day(p.reportCardDate)
    if (cards) events.push({ id: `term:${id}:cards`, layer: 'terms', role: 'exam', title: words.reportCards(p.name), start: cards })
  }
  terms.sort((a, b) => a.start.localeCompare(b.start))
  return { terms, events }
}

type Merged = Pick<SchoolCalendarResponseDto, 'exams' | 'fees' | 'leave'>

/** The merged calendar's exams, fee due dates and leave days (R4B-9); a `null` layer is unavailable. */
export function mergedChunk(res: Merged, words: Pick<SourceWords, 'onLeave'>): Pick<SourceChunk, 'events' | 'unavailable'> {
  const events: LayeredEvent[] = []
  const unavailable: LayerId[] = []
  if (res.exams === null) unavailable.push('terms')
  for (const e of res.exams ?? []) {
    const start = e.startDate.slice(0, 10)
    const end = e.endDate.slice(0, 10)
    events.push({ id: `exam:${e.examId}`, layer: 'terms', role: 'exam', title: e.examName, start, ...(end > start && { end }) })
  }
  if (res.fees === null) unavailable.push('fees')
  for (const f of res.fees ?? []) {
    events.push({ id: `fee:${f.feeStructureId}:${f.date.slice(0, 10)}`, layer: 'fees', role: 'fee', title: f.name, start: f.date.slice(0, 10) })
  }
  if (res.leave === null) unavailable.push('leave')
  for (const l of res.leave ?? []) {
    if (l.count <= 0) continue
    const day = l.date.slice(0, 10)
    events.push({ id: `leave:${day}`, layer: 'leave', role: 'leave', title: words.onLeave(l.count, (l.staff ?? []).map((s) => s.staffName)), start: day })
  }
  return { events, ...(unavailable.length > 0 && { unavailable }) }
}

async function readBlocks(schoolId: string, range: IsoRange, signal?: AbortSignal): Promise<BlockFields[]> {
  const items: CalendarBlockListItemDto[] = []
  let cursor: string | undefined
  for (let page = 0; page < BLOCK_PAGES; page++) {
    const res = await apiGet<CalendarBlockListResponseDto>(
      '/calendar-blocks',
      { schoolId, from: range.start, to: range.end, limit: BLOCK_PAGE, ...(cursor && { cursor }) },
      { signal },
    )
    items.push(...(res.items ?? []))
    if (!res.hasMore || !res.cursor) break
    cursor = res.cursor
  }
  return items
}

type CurrentYear = { yearId?: string; id?: string } | null

/**
 * With the app's query client, the current year comes from the one entry the
 * shell already read at boot (S4-01), so the calendar does not ask again.
 */
async function readTerms(schoolId: string, signal?: AbortSignal, client?: QueryClient): Promise<GradingPeriodRow[]> {
  const read = (s?: AbortSignal) => orEmpty(apiGet<CurrentYear>(`/schools/${schoolId}/academic-years/current`, undefined, { signal: s }), null)
  const year = client
    ? await client.fetchQuery<CurrentYear>({ queryKey: currentAcademicYearKey(schoolId), queryFn: ({ signal: s }) => read(s), staleTime: SCHOOL_READ_STALE_MS })
    : await read(signal)
  const yearId = year?.yearId ?? year?.id
  if (!yearId) return []
  const res = await apiGet<{ items?: GradingPeriodRow[] }>(`/schools/${schoolId}/academic-years/${yearId}/grading-periods`, undefined, { signal })
  return res?.items ?? []
}

/** No current academic year is a 404: the school has nothing to show yet, not a failure. */
async function orEmpty<T>(read: Promise<T>, empty: T): Promise<T> {
  try {
    return await read
  } catch (err) {
    if (readApiError(err).status === 404) return empty
    throw err
  }
}

const any = (layers: readonly LayerId[], ...ids: LayerId[]) => ids.some((id) => layers.includes(id))

/** `lang` keys the reads whose items carry words ("Marks due · Term 3"). */
/** An event added one at a time; the other rows of the range are the blocks' own days. */
interface AddedEvent {
  date: string
  eventKey: string
  kind?: string
  description?: string
  startTime?: string
  location?: string
  notes?: string
}

function addedEvent(e: AddedEvent): LayeredEvent {
  const layer = e.kind === 'staff_meeting' ? 'staff' : e.kind === 'fees' ? 'fees' : 'events'
  return {
    id: `added:${e.date}:${e.eventKey}`,
    title: e.description ?? '',
    start: e.date,
    layer,
    role: layer === 'events' ? 'event' : layer === 'staff' ? 'staff' : 'fee',
    ...(e.startTime && { time: e.startTime }),
    ...(e.location && { location: e.location }),
    ...(e.notes && { notes: e.notes }),
  }
}

export function createV1Source(words: SourceWords, lang = 'en', client?: QueryClient, added = false): CalendarSource {
  const source: CalendarSource = {
    version: 'v1',
    ledger(schoolId, range) {
      return {
        key: ['calendar', 'v1', 'ledger', schoolId, rangeKey(schoolId, range), lang],
        layers: ['closures', 'events', 'staff', 'terms', 'fees', 'leave'],
        staleTime: FIVE_MINUTES,
        fetch: async (signal) => {
          const res = await orEmpty(
            apiGet<SchoolCalendarResponseDto | null>(
              '/academics/attendance/school-calendar',
              { schoolId, from: range.start, to: range.end, include: 'blocks,exams,fees,leave' },
              { signal },
            ),
            null,
          )
          if (!res) return {}
          const blocks = res.blocks ?? (await readBlocks(schoolId, range, signal))
          const merged = mergedChunk(res, words)
          return { ...ledgerChunk(res), events: [...blocks.map(blockEvent), ...(merged.events ?? [])], ...(merged.unavailable && { unavailable: merged.unavailable }) }
        },
      }
    },
    reads(schoolId, range, layers) {
      const reads: SourceRead[] = []
      const key = rangeKey(schoolId, range)
      // The ledger also gives the school week, the range's school days for the toolbar, the range's blocks, and
      // (R4B-9) its exams, fee due dates and staff leave.
      if (any(layers, 'closures', 'fees', 'leave')) reads.push(source.ledger(schoolId, range))
      else if (any(layers, 'events', 'staff', 'terms')) {
        reads.push({
          key: ['calendar', 'v1', 'blocks', schoolId, key],
          layers: ['events', 'staff', 'terms'],
          staleTime: FIVE_MINUTES,
          fetch: async (signal) => ({ events: (await readBlocks(schoolId, range, signal)).map(blockEvent) }),
        })
      }
      if (added && any(layers, 'events', 'staff', 'fees')) {
        reads.push({
          key: ['calendar', 'v1', 'added', schoolId, key],
          layers: ['events', 'staff', 'fees'],
          staleTime: FIVE_MINUTES,
          fetch: async (signal) => {
            const res = await apiGet<{ items?: AddedEvent[] }>(`/schools/${schoolId}/calendar-events`, { from: range.start, to: range.end }, { signal })
            return { events: (res.items ?? []).filter((e) => e.kind).map(addedEvent) }
          },
        })
      }
      if (layers.includes('terms')) {
        reads.push({
          key: ['calendar', 'v1', 'terms', schoolId, lang],
          layers: ['terms'],
          staleTime: FIVE_MINUTES,
          fetch: async (signal) => termsChunk(await readTerms(schoolId, signal, client), words),
        })
      }
      return reads
    },
  }
  return source
}
