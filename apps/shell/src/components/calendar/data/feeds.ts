/**
 * What the server knows, as calendar items. Each feed owns its kinds and
 * answers for the person looking; one read of the school's year serves all of
 * them but leave.
 *
 * Clubs, drills, health checks and fee dates are known once the server says what
 * kind each event was added as; until then an event is a school event.
 */
import type { CalendarDateListResponseDto, CalendarDateResponseDto, LeaveType, SchoolLeaveListResponse } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client'
import { isFeatureOn } from '@edforge/api-client/features'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import type { CalendarFeed, CalendarItem, CalendarRange, CalendarViewer, FeedResult } from '@edforge/ui'
import type { QueryClient } from '@tanstack/react-query'
import { apiGet } from '../../../lib/api'
import { closuresOf, isClosure, spanOf, type YearBlock } from './closures'
import { datedEvents, dayEventItems, withPlaces, type DatedEvent } from './day-events'
import { examsOf, examTermsOf, examWindowsOf, isExamBlock } from './exams'
import { roleRequest } from '../../../lib/portal-role'
import { billItems, openBills } from './family-fees'
import { ownChildren, ownGrades } from './own-grades'
import { schoolYearOf, type SchoolYear } from './school-year'
import { EXAMS, EXAMS_LAYER, FEES, GRADES_DUE, HEALTH_LAYER, isFamily, isFor, isPaying, LEADERS, MEETINGS, REPORT_CARDS, SCHOOL_EVENTS } from './who-sees'

const HIDDEN: FeedResult = { state: 'hidden' }
const UNREAD: FeedResult = { state: 'unavailable' }
const ready = (items: readonly CalendarItem[]): FeedResult => ({ state: 'ready', items })
const FIVE_MINUTES = 5 * 60 * 1000
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** A shorter or later day changes everyone's hours. */
const HOURS = new Set<string>(['early_release', 'late_start'])

function closureItems(year: SchoolYear): CalendarItem[] {
  return closuresOf(year).map(({ id, title, start, end, staffIn }) => ({
    id,
    kind: 'holiday',
    title,
    start,
    ...(end && { end }),
    ...(staffIn && { say: 'No classes. Staff are at school.' }),
  }))
}

function eventItems(blocks: readonly YearBlock[], personas: readonly string[]): CalendarItem[] {
  return blocks.flatMap((block): CalendarItem[] => {
    if (isClosure(block) || isExamBlock(block)) return []
    const type = block.childEventType ?? ''
    const meeting = type === 'conference_day'
    if (!HOURS.has(type) && !isFor(personas, meeting ? MEETINGS : SCHOOL_EVENTS)) return []
    // A family has no Staff layer to find it under.
    return [{ id: `event:${block.blockId}`, kind: meeting && !isFamily(personas) ? 'meeting' : 'school', title: block.blockName, ...spanOf(block.startDate, block.endDate) }]
  })
}

/** Everything due on one day is one item, however many fee plans it comes from. */
function feeItems(fees: NonNullable<SchoolYear['fees']>): CalendarItem[] {
  const byDay = new Map<string, Set<string>>()
  for (const fee of fees) {
    const day = fee.date.slice(0, 10)
    byDay.set(day, (byDay.get(day) ?? new Set()).add(fee.name))
  }
  return [...byDay].map(([day, names]) => {
    const [first, ...more] = names
    return {
      id: `fees:${day}`,
      kind: 'fees',
      title: more.length === 0 ? `${first} due` : `${names.size} fees due`,
      start: day,
      dayWord: 'Due',
      ...(more.length > 0 && { say: `${[...names].join(', ')}.` }),
    }
  })
}

interface GradingPeriod {
  termId: string
  name: string
  gradesDueDate?: string
  reportCardDate?: string
  isActive?: boolean
}

/** A date that comes with the terms, so a calendar holding only these is still empty. */
export function isTermDate(item: Pick<CalendarItem, 'id'>): boolean {
  return /^(grades-due|report-cards):/.test(item.id)
}

function gradeItems(periods: readonly GradingPeriod[], personas: readonly string[]): CalendarItem[] {
  return periods.flatMap(({ termId, name, gradesDueDate, reportCardDate, isActive }): CalendarItem[] => {
    if (isActive === false) return []
    return [
      ...(gradesDueDate && isFor(personas, GRADES_DUE) ? [{ id: `grades-due:${termId}`, kind: 'deadline', title: `Grades due, ${small(name)}`, start: gradesDueDate.slice(0, 10) }] : []),
      ...(reportCardDate && isFor(personas, REPORT_CARDS) ? [{ id: `report-cards:${termId}`, kind: 'academic', title: `Report cards, ${small(name)}`, start: reportCardDate.slice(0, 10) }] : []),
    ]
  })
}

/** The rest say only "on leave": the reason is for the leave's own page. */
const LEAVE_WORDS: Partial<Record<LeaveType, string>> = { sick: 'sick leave', annual: 'vacation', professional_development: 'training', jury_duty: 'jury duty' }

/** Whole days only: the approved Calendar draws no mark for a morning or an afternoon away; the lessons it leaves say who covers. */
function leaveItems(leave: readonly SchoolLeaveListResponse['items'][number][]): CalendarItem[] {
  return leave.filter(({ durationType }) => !durationType?.startsWith('half_day')).map(({ leaveId, staffName, leaveType, startDate, endDate, substituteStaffName, substituteStaffId }) => ({
    id: `leave:${leaveId}`,
    kind: 'leave',
    title: `${staffName}, ${LEAVE_WORDS[leaveType] ?? 'on leave'}`,
    ...(leaveType === 'sick' && { short: `${staffName}, sick` }),
    ...spanOf(startDate, endDate),
    ...(substituteStaffName && { say: `${substituteStaffName} is covering.` }),
    ...(substituteStaffId && { status: { word: 'Covered' } }),
  }))
}

const DATES_PAGE = 400

async function everyDate(schoolId: string, months: CalendarRange, signal?: AbortSignal): Promise<CalendarDateResponseDto[]> {
  const dates: CalendarDateResponseDto[] = []
  let cursor: string | undefined
  do {
    const page: CalendarDateListResponseDto & { cursor?: string } = await apiGet(`/schools/${schoolId}/calendar-dates`, { ...months, limit: DATES_PAGE, ...(cursor && { cursor }) }, { signal })
    dates.push(...page.items)
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return dates
}

/** Whole months, so moving a week at a time stays in what was already read. */
export function monthsAround({ from, to }: CalendarRange): CalendarRange {
  const first = `${from.slice(0, 7)}-01`
  const next = addIsoDays(`${to.slice(0, 7)}-01`, 31).slice(0, 7)
  return { from: first, to: addIsoDays(`${next}-01`, -1) }
}

/** The events read holds this many days at a time. */
const DETAIL_DAYS = 42

/** Events with their details (edforge#2527); null where the server has no such read yet. */
async function everyEvent(schoolId: string, { from, to }: CalendarRange, signal?: AbortSignal): Promise<DatedEvent[] | null> {
  const parts: CalendarRange[] = []
  for (let start = from; start <= to; start = addIsoDays(start, DETAIL_DAYS)) {
    const end = addIsoDays(start, DETAIL_DAYS - 1)
    parts.push({ from: start, to: end < to ? end : to })
  }
  try {
    const answers = await Promise.all(parts.map((part) => apiGet<{ items: DatedEvent[] }>(`/schools/${schoolId}/calendar-events`, { ...part }, { signal })))
    return answers.flatMap((answer) => answer.items)
  } catch (error) {
    if (readApiError(error).status === 404) return null
    throw error
  }
}

/** Staff read each event whole; a family's read says only where the events it already sees are. */
export async function eventsOf(schoolId: string, months: CalendarRange, { family, detailed }: { family: boolean; detailed: boolean }, signal?: AbortSignal): Promise<DatedEvent[]> {
  const details = detailed ? everyEvent(schoolId, months, signal) : null
  if (!family) return (await details) ?? datedEvents(await everyDate(schoolId, months, signal))
  const [events, places] = await Promise.all([everyDate(schoolId, months, signal).then(datedEvents), details])
  return places ? withPlaces(events, places) : events
}

/** GET /academics/classwork/due (edforge#2679), as much of an item as a day's line says. */
interface DueWork {
  dueDate: string
  title: string
}

/** A student's work due between two dates; null where the server has no such read yet (off, it answers 404). */
async function workDue(schoolId: string, { from, to }: CalendarRange, signal?: AbortSignal): Promise<DueWork[] | null> {
  const parts: CalendarRange[] = []
  for (let start = from; start <= to; start = addIsoDays(start, DETAIL_DAYS)) {
    const end = addIsoDays(start, DETAIL_DAYS - 1)
    parts.push({ from: start, to: end < to ? end : to })
  }
  try {
    const answers = await Promise.all(parts.map((part) => apiGet<{ items: DueWork[] }>('/academics/classwork/due', { schoolId, ...part }, { ...roleRequest('Student'), signal })))
    return answers.flatMap((answer) => answer.items)
  } catch (error) {
    if (readApiError(error).status === 404) return null
    throw error
  }
}

/** Everything due on one day is one item. */
function dueItems(work: readonly DueWork[]): CalendarItem[] {
  const byDay = new Map<string, string[]>()
  for (const { dueDate, title } of work) byDay.set(dueDate, [...(byDay.get(dueDate) ?? []), title])
  return [...byDay].map(([day, titles]) => ({
    id: `due:${day}`,
    kind: 'academic',
    title: titles.length === 1 ? '1 assignment is due' : `${titles.length} assignments are due`,
    where: titles.join(' · '),
    start: day,
    dayWord: 'Due',
  }))
}

/** Every feed the calendar opens with. A module with dated things of its own adds one here. */
export function calendarFeeds(client: QueryClient): CalendarFeed[] {
  /** The part of the year a feed speaks of: null means the server could not read it, undefined that this person may not. */
  const fromYear = async <T>(schoolId: string, part: (year: SchoolYear) => T | null | undefined, items: (part: T, year: SchoolYear) => CalendarItem[]): Promise<FeedResult> => {
    const year = await schoolYearOf(client, schoolId)
    if (!year) return ready([])
    const found = part(year)
    if (found === null) return UNREAD
    return found === undefined ? HIDDEN : ready(items(found, year))
  }
  /** What the school put on the days of a range that this person sees. */
  const onDates = async (range: CalendarRange, { schoolId, personas, staffId }: CalendarViewer): Promise<CalendarItem[]> => {
    if (!(await schoolYearOf(client, schoolId))) return []
    const months = monthsAround(range)
    const read = { family: isFamily(personas), detailed: await isFeatureOn(client, 'acadCalendarEventDetail') }
    const [events, grades, children] = await Promise.all([
      client.fetchQuery({
        queryKey: ['calendar', 'day-events', schoolId, months.from, months.to, read],
        queryFn: ({ signal }) => eventsOf(schoolId, months, read, signal),
        staleTime: FIVE_MINUTES,
      }),
      ownGrades(client, schoolId, personas),
      ownChildren(client, schoolId, personas),
    ])
    return dayEventItems(events, { personas, staffId, grades, children })
  }
  return [
    { id: 'school.closures', kinds: ['holiday'], read: (_range, { schoolId }) => fromYear(schoolId, (year) => year, closureItems) },
    { id: 'school.events', kinds: ['school'], read: (_range, { schoolId, personas }) => fromYear(schoolId, (year) => year.blocks ?? [], (blocks) => eventItems(blocks, personas)) },
    {
      id: 'school.meeting-days',
      kinds: ['meeting'],
      read: async (_range, { schoolId, personas }) => (isFamily(personas) ? HIDDEN : fromYear(schoolId, (year) => year.blocks ?? [], (blocks) => eventItems(blocks, personas))),
    },
    { id: 'school.day-events', kinds: ['school', 'academic', 'club', 'drill', 'transport'], read: async (range, viewer) => ready(await onDates(range, viewer)) },
    // A family has no Staff layer: what it sees of these is under Events.
    { id: 'school.meetings', kinds: ['meeting'], read: async (range, viewer) => (isFamily(viewer.personas) ? HIDDEN : ready(await onDates(range, viewer))) },
    { id: 'school.exam-work', kinds: ['deadline'], read: async (range, viewer) => (isFor(viewer.personas, GRADES_DUE) ? ready(await onDates(range, viewer)) : HIDDEN) },
    {
      id: 'school.health',
      kinds: ['health'],
      read: async (range, viewer) => (isFor(viewer.personas, HEALTH_LAYER) && (await isFeatureOn(client, 'acadCalendarEventDetail')) ? ready(await onDates(range, viewer)) : HIDDEN),
    },
    {
      id: 'school.exam-dates',
      kinds: ['exam'],
      read: async (range, viewer) => {
        const { schoolId, personas } = viewer
        const dates = isFor(personas, EXAMS) ? examWindowsOf : examTermsOf
        const result = await fromYear(schoolId, (year) => (year.terms === null ? null : year), (year) => dates(year).map((each) => ({ ...each, kind: 'exam' })))
        if (result.state !== 'ready') return result
        const timed = isFor(personas, EXAMS) ? (await onDates(range, viewer)).filter((item) => item.kind === 'exam') : []
        // The run is the line over its first exam, not one more exam; a list reads the day they begin as one row.
        const runs: CalendarItem[] = []
        const folded = new Map<string, CalendarItem>()
        for (const run of result.items) {
          const firsts = timed.filter((exam) => exam.start === run.start && exam.end === undefined)
          const [first] = firsts
          // Someone who only reads when exams run has none of their own, so a week draws no chip for it.
          runs.push(first ? { ...run, opens: first.id } : { ...run, ...(!isFor(personas, EXAMS) && { uncounted: true }) })
          if (!first) continue
          const same = (part: 'where' | 'who') => (firsts.every((exam) => exam[part] === first[part]) ? first[part] : undefined)
          const fold = { key: run.id, title: `${run.title} begin`, where: same('where'), who: same('who'), opens: first.id }
          for (const exam of firsts) folded.set(exam.id, { ...exam, fold })
        }
        return { state: 'ready', items: [...runs, ...timed.map((exam) => folded.get(exam.id) ?? exam)], ...(!isFor(personas, EXAMS_LAYER) && { unlisted: true }) }
      },
    },
    {
      id: 'academics.exams',
      kinds: ['exam'],
      read: async (_range, { schoolId, personas }) =>
        isFor(personas, EXAMS) ? fromYear(schoolId, (year) => year.exams, (_exams, year) => examsOf(year).map(({ id, title, start, end }) => ({ id, kind: 'exam', title, start, ...(end && { end }) }))) : HIDDEN,
    },
    {
      id: 'academics.grades',
      kinds: ['deadline', 'academic'],
      read: async (_range, { schoolId, personas }) => {
        if (!isFor(personas, REPORT_CARDS)) return HIDDEN
        const year = await schoolYearOf(client, schoolId)
        if (!year?.academicYearId) return ready([])
        const { items } = await client.fetchQuery({
          queryKey: ['calendar', 'grading-periods', schoolId, year.academicYearId],
          queryFn: ({ signal }) => apiGet<{ items: GradingPeriod[] }>(`/schools/${schoolId}/academic-years/${year.academicYearId}/grading-periods`, undefined, { signal }),
          staleTime: FIVE_MINUTES,
        })
        return ready(gradeItems(items, personas))
      },
    },
    {
      id: 'academics.due',
      kinds: ['academic'],
      read: async (range, { schoolId, personas }) => {
        if (!personas.includes('student')) return HIDDEN
        const months = monthsAround(range)
        const work = await client.fetchQuery({ queryKey: ['calendar', 'work-due', schoolId, months.from, months.to], queryFn: ({ signal }) => workDue(schoolId, months, signal), staleTime: FIVE_MINUTES })
        return work ? ready(dueItems(work)) : HIDDEN
      },
    },
    { id: 'finance.fees', kinds: ['fees'], read: async (_range, { schoolId, personas }) => (isFor(personas, FEES) ? fromYear(schoolId, (year) => year.fees, feeItems) : HIDDEN) },
    { id: 'finance.fee-work', kinds: ['fees'], read: async (range, viewer) => (isFor(viewer.personas, FEES) ? ready(await onDates(range, viewer)) : HIDDEN) },
    {
      id: 'finance.family-bills',
      kinds: ['fees'],
      read: async (_range, { schoolId, personas }) => {
        if (!isPaying(personas)) return HIDDEN
        const bills = await client.fetchQuery({ queryKey: ['calendar', 'family-bills', schoolId], queryFn: async ({ signal }) => ({ open: await openBills(schoolId, signal) }), staleTime: FIVE_MINUTES })
        if (bills.open === null) return UNREAD
        return bills.open ? ready(billItems(bills.open, schoolToday())) : HIDDEN
      },
    },
    {
      id: 'people.leave',
      kinds: ['leave'],
      read: async (range, { schoolId, personas }) => {
        if (!isFor(personas, LEADERS)) return HIDDEN
        const months = monthsAround(range)
        try {
          const { items, truncated } = await client.fetchQuery({
            queryKey: ['calendar', 'leave', schoolId, months.from, months.to],
            queryFn: ({ signal }) => apiGet<SchoolLeaveListResponse>(`/schools/${schoolId}/leave`, { ...months, status: 'approved' }, { signal }),
            staleTime: FIVE_MINUTES,
          })
          return truncated ? UNREAD : ready(leaveItems(items))
        } catch (error) {
          if (readApiError(error).status === 403) return HIDDEN
          throw error
        }
      },
    },
  ]
}
