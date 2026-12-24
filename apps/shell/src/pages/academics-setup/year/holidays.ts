/**
 * Holidays and breaks on the planner (S5-02, P-8 screen 5) are calendar
 * blocks (`/calendar-blocks`): a block writes a CalendarDate for each day it
 * covers, so a holiday added here closes those days in the ADR-04 ledger, on
 * /calendar and in the planner's Closed row and school-day counts (#976 QA
 * P1-4). The list is the year's closing blocks (`GET /calendar-blocks`). School
 * events, monthly tests and short days are blocks that keep the day a school
 * day, listed apart (`eventsOf`); exam weeks are blocks too and stay off both.
 *
 * A block's PATCH changes its name and descriptor only. An edit that moves
 * the dates or changes who it closes for replaces the block. When the new
 * days don't touch the old ones, the new block is made first and the old one
 * deleted only once it exists (#1070), so a failure never leaves the days
 * without their holiday. When they overlap, the server refuses a block on
 * days another block's rows already hold (409 BLOCK_CONFLICTS_OPERATOR_DATES),
 * so the old block is deleted first and, if the create fails, created back.
 * The PABSON seed list for the year's BS year
 * (`GET /holiday-seeds?archetype=&region=&year=`) adds the public holidays, with the
 * seed's provenance (`source`) kept on each block.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  CalendarBlockDescriptor,
  CalendarBlockListItemDto,
  CalendarEventDescriptor,
  CreateCalendarBlockDto,
  HolidaySeedResponse,
  UpdateCalendarBlockDto,
} from '@aibrains/shared-types'
import { isRefusal } from '@edforge/api-client'
import { tenantService, type HolidaySource } from '@/services/tenant.service'
import { createCalendarBlock, deleteCalendarBlock, listCalendarBlocks, updateCalendarBlock } from '@/services/calendar.service'
import { invalidateAfterBlockWrite } from '@/lib/scheduling/invalidate'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { useTenant } from '@/lib/shell-context'
import { isClosed, type Ledger, type PlanTerm, type PlanYear } from './plan'

const holidaysKey = (schoolId: string, yearId: string) => ['calendar-blocks', schoolId, yearId] as const

/** The kinds the panel offers for a day off. */
export const HOLIDAY_KINDS = ['federal', 'break', 'school', 'professional_development'] as const
export type HolidayKind = (typeof HOLIDAY_KINDS)[number]

/** The kinds for a school day with something on: it stays a school day (school_program, monthly_test, early_release). */
export const EVENT_KINDS = ['event', 'monthly_test', 'short_day'] as const
export type EventKind = (typeof EVENT_KINDS)[number]
export type DayKind = HolidayKind | EventKind

function isEventKind(kind: DayKind): kind is EventKind {
  return (EVENT_KINDS as readonly string[]).includes(kind)
}

/** What each kind writes as a block: its descriptor and the event type on every day it covers. */
const KIND_BLOCK: Record<DayKind, { descriptor: CalendarBlockDescriptor; eventType: CalendarEventDescriptor }> = {
  federal: { descriptor: 'national_observance', eventType: 'holiday' },
  break: { descriptor: 'school_vacation', eventType: 'break' },
  school: { descriptor: 'other', eventType: 'holiday' },
  // A staff day closes the school to students; the staff still work.
  professional_development: { descriptor: 'other', eventType: 'student_holiday' },
  event: { descriptor: 'other', eventType: 'school_program' },
  monthly_test: { descriptor: 'other', eventType: 'monthly_test' },
  short_day: { descriptor: 'other', eventType: 'early_release' },
}

const STAFF_DAYS = new Set<CalendarEventDescriptor>(['student_holiday', 'teacher_only', 'in_service'])
const CLOSED_DAYS = new Set<CalendarEventDescriptor>(['holiday', 'non_instructional_day', 'weather_day'])

/** A block's kind, or null for a block the planner doesn't list (an exam week, an unknown event type). */
export function kindOf(block: { descriptor: CalendarBlockDescriptor; eventType: CalendarEventDescriptor }): DayKind | null {
  if (block.descriptor === 'exam_block') return null
  if (block.eventType === 'school_program') return 'event'
  if (block.eventType === 'monthly_test') return 'monthly_test'
  if (block.eventType === 'early_release' || block.eventType === 'late_start') return 'short_day'
  if (block.eventType === 'break') return 'break'
  if (STAFF_DAYS.has(block.eventType)) return 'professional_development'
  if (CLOSED_DAYS.has(block.eventType)) return block.descriptor === 'other' ? 'school' : 'federal'
  return null
}

/** A day block on the planner: a holiday or break (it closes the days) or an event, test or short day (it doesn't). */
export interface PlanDay<K extends DayKind = DayKind> {
  /** The block's id. */
  holidayId: string
  name: string
  date: string
  /** The last day, when it runs more than one. */
  endDate?: string
  kind: K
  descriptor: CalendarBlockDescriptor
  eventType: CalendarEventDescriptor
  source?: HolidaySource
  /** The block's `version`, when the server sends it (edforge#1765). */
  version?: number
}

export type PlanHoliday = PlanDay<HolidayKind>
export type PlanEvent = PlanDay<EventKind>

/** A holiday to write, before the school and year are added. */
export interface HolidayBody {
  name: string
  date: string
  endDate?: string
  descriptor: CalendarBlockDescriptor
  eventType: CalendarEventDescriptor
  source?: HolidaySource
}

const versionOf = (b: object): number | undefined => (b as { version?: number }).version

function daysOf(blocks: readonly CalendarBlockListItemDto[], keep: (kind: DayKind) => boolean): PlanDay[] {
  const out: PlanDay[] = []
  for (const b of blocks) {
    const kind = kindOf({ descriptor: b.blockDescriptor, eventType: b.childEventType })
    if (!kind || !keep(kind)) continue
    const date = b.startDate.slice(0, 10)
    const end = b.endDate.slice(0, 10)
    out.push({
      holidayId: b.blockId,
      name: b.blockName,
      date,
      ...(end !== date ? { endDate: end } : {}),
      kind,
      descriptor: b.blockDescriptor,
      eventType: b.childEventType,
      ...(b.source ? { source: b.source } : {}),
      ...(typeof versionOf(b) === 'number' ? { version: versionOf(b) } : {}),
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** The year's holidays and breaks from its blocks, in date order. */
export function holidaysOf(blocks: readonly CalendarBlockListItemDto[]): PlanHoliday[] {
  return daysOf(blocks, (kind) => !isEventKind(kind)) as PlanHoliday[]
}

/** The year's events, monthly tests and short days from its blocks, in date order. */
export function eventsOf(blocks: readonly CalendarBlockListItemDto[]): PlanEvent[] {
  return daysOf(blocks, isEventKind) as PlanEvent[]
}

export interface HolidayDraft {
  name: string
  kind: DayKind
  from: string
  to: string
}

export type HolidayProblem = { field: 'name'; key: 'nameRequired' } | { field: 'dates'; key: 'datesRequired' | 'datesOrder' | 'outsideYear' }

export function holidayDraftOf(holiday: PlanDay | null, kind: DayKind = 'federal'): HolidayDraft {
  return {
    name: holiday?.name ?? '',
    kind: holiday?.kind ?? kind,
    from: holiday?.date.slice(0, 10) ?? '',
    to: (holiday?.endDate ?? holiday?.date ?? '').slice(0, 10),
  }
}

export function holidayProblems(draft: HolidayDraft, year: Pick<PlanYear, 'startDate' | 'endDate'>): HolidayProblem[] {
  const problems: HolidayProblem[] = []
  if (!draft.name.trim()) problems.push({ field: 'name', key: 'nameRequired' })
  const to = draft.to || draft.from
  if (!draft.from) problems.push({ field: 'dates', key: 'datesRequired' })
  else if (to < draft.from) problems.push({ field: 'dates', key: 'datesOrder' })
  else if (draft.from < year.startDate.slice(0, 10) || to > year.endDate.slice(0, 10)) problems.push({ field: 'dates', key: 'outsideYear' })
  return problems
}

/** The holiday to write; an edit that keeps the kind keeps the original's descriptor and event type. */
export function holidayBody(draft: HolidayDraft, original?: PlanDay | null): HolidayBody {
  const to = draft.to || draft.from
  const block = original && original.kind === draft.kind ? { descriptor: original.descriptor, eventType: original.eventType } : KIND_BLOCK[draft.kind]
  return {
    name: draft.name.trim(),
    date: draft.from,
    ...(to !== draft.from ? { endDate: to } : {}),
    ...block,
    ...(original?.source ? { source: original.source } : {}),
  }
}

/** The holiday as it was, to create it back. */
function restoreBody(holiday: PlanDay): HolidayBody {
  return {
    name: holiday.name,
    date: holiday.date,
    ...(holiday.endDate && holiday.endDate !== holiday.date ? { endDate: holiday.endDate } : {}),
    descriptor: holiday.descriptor,
    eventType: holiday.eventType,
    ...(holiday.source ? { source: holiday.source } : {}),
  }
}

/** POST /calendar-blocks for a holiday in the year. */
function blockBody(schoolId: string, yearId: string, body: HolidayBody): CreateCalendarBlockDto {
  return {
    schoolId,
    academicYearId: yearId,
    blockName: body.name,
    blockDescriptor: body.descriptor,
    startDate: body.date,
    endDate: body.endDate ?? body.date,
    childEventType: body.eventType,
    ...(body.source ? { source: body.source } : {}),
  }
}

/** The PATCH for an edit that keeps the dates and event type (only name and descriptor can change); null when it can't be a PATCH. */
function patchBody(body: HolidayBody, original: PlanDay): UpdateCalendarBlockDto | null {
  if (body.date !== original.date || (body.endDate ?? body.date) !== (original.endDate ?? original.date) || body.eventType !== original.eventType) return null
  return {
    ...(body.name !== original.name ? { blockName: body.name } : {}),
    ...(body.descriptor !== original.descriptor ? { blockDescriptor: body.descriptor } : {}),
  }
}

/** The single PATCH that moves a block's dates or event type (edforge#1765); the server rewrites the block and its days in one transaction. */
function atomicBody(body: HolidayBody, original: PlanDay): UpdateCalendarBlockDto {
  return {
    ...(body.name !== original.name ? { blockName: body.name } : {}),
    ...(body.descriptor !== original.descriptor ? { blockDescriptor: body.descriptor } : {}),
    startDate: body.date,
    endDate: body.endDate ?? body.date,
    childEventType: body.eventType,
    ...(original.version !== undefined ? { expectedVersion: original.version } : {}),
  } as UpdateCalendarBlockDto
}

export function unchanged(draft: HolidayDraft, holiday: PlanDay): boolean {
  const was = holidayDraftOf(holiday)
  return draft.name.trim() === was.name && draft.kind === was.kind && draft.from === was.from && (draft.to || draft.from) === was.to
}

/** Days from the first to the last, both counted. */
export function spanDays(from: string, to?: string): number {
  return Math.round((Date.parse((to || from).slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000) + 1
}

type Seed = NonNullable<HolidaySeedResponse['seed']>

/** The seed's holidays as blocks to write, in date order: single days are public holidays, blocks are breaks. */
export function seedHolidays(seed: Seed): HolidayBody[] {
  const descriptorOf = (category: string): CalendarBlockDescriptor =>
    category === 'religious' ? 'religious_festival' : category === 'national' ? 'national_observance' : 'other'
  return [
    ...seed.singleDay.map((d) => ({ name: d.name, date: d.date, descriptor: descriptorOf(d.category), eventType: 'holiday' as const, source: seed.source })),
    ...seed.blocks.map((b) => ({
      name: b.name,
      date: b.startDate,
      endDate: b.endDate,
      descriptor: b.category === 'school_specific' ? ('school_vacation' as const) : descriptorOf(b.category),
      eventType: 'break' as const,
      source: seed.source,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * The seed list for a BS year, read only while its panel is open. The server
 * finds an archetype's list only with the tenant's country as `region`.
 */
export function useHolidaySeedList(archetype: string, bsYear: number | null, open: boolean) {
  const region = useTenant().country ?? undefined
  return useQuery({
    queryKey: ['holiday-seeds', archetype, region ?? '', bsYear ?? 0],
    queryFn: () => tenantService.getHolidaySeeds({ archetype, region, year: bsYear! }),
    enabled: open && !!bsYear,
    staleTime: 60 * 60 * 1000,
  })
}

/** The year's holidays and breaks, from its calendar blocks. */
export function useYearHolidays(schoolId: string, yearId: string) {
  return useQuery({
    queryKey: holidaysKey(schoolId, yearId),
    queryFn: () => listCalendarBlocks(schoolId, yearId),
    enabled: !!yearId,
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * An edit that did not finish, and where it left the holiday: `unchanged`
 * (the new block could not be made; nothing was touched), `both` (the new one
 * was made, the old one could not be removed), `restored` (the old one was
 * removed first and put back), `lost` (removed first and could not be put back).
 */
export class HolidayReplaceError extends Error {
  constructor(
    readonly failure: unknown,
    readonly outcome: 'unchanged' | 'both' | 'restored' | 'lost',
  ) {
    super('holiday replace failed')
  }
}

const overlaps = (a: { date: string; endDate?: string }, b: { date: string; endDate?: string }) =>
  a.date.slice(0, 10) <= (b.endDate ?? b.date).slice(0, 10) && b.date.slice(0, 10) <= (a.endDate ?? a.date).slice(0, 10)
const sameName = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * Splits the seed list against the year's holidays (#1070): a seed holiday
 * is already there when any holiday or break of the year shares one of its
 * days, or has its name, so a moved, renamed or inside-a-break holiday is
 * never added twice. Only the rest are offered, and only they are written.
 */
export function seedAgainstYear(seed: readonly HolidayBody[], holidays: readonly PlanHoliday[]) {
  const add: HolidayBody[] = []
  const covered: { seed: HolidayBody; by: PlanHoliday }[] = []
  for (const body of seed) {
    const by = holidays.find((h) => overlaps(h, body)) ?? holidays.find((h) => sameName(h.name, body.name))
    if (by) covered.push({ seed: body, by })
    else add.push(body)
  }
  return { add, covered }
}

/** Each term with the calendar's exam block inside it, when the term has no exam week of its own (#1070). */
export function termsWithCalendarExams(terms: readonly PlanTerm[], blocks: readonly CalendarBlockListItemDto[]): PlanTerm[] {
  const exams = blocks
    .filter((b) => b.blockDescriptor === 'exam_block')
    .map((b) => ({ start: b.startDate.slice(0, 10), end: b.endDate.slice(0, 10) }))
    .sort((a, b) => a.start.localeCompare(b.start))
  return terms.map((term) => {
    if (term.examStart && term.examEnd) return term
    const exam = exams.find((e) => e.start >= term.start.slice(0, 10) && e.end <= term.end.slice(0, 10))
    return exam ? { ...term, examOnCalendar: exam } : term
  })
}

/** Adds holidays one block each; stops at a refusal. Returns the ones that failed. `onEach` hears how many were tried. */
export async function addHolidays(schoolId: string, yearId: string, bodies: readonly HolidayBody[], onEach?: (tried: number) => void, onExisted?: () => void) {
  const failed: { body: HolidayBody; error: unknown }[] = []
  for (const [i, body] of bodies.entries()) {
    onEach?.(i)
    try {
      const block = await createCalendarBlock(blockBody(schoolId, yearId, body), REFUSAL_SHOWN)
      // shared-types on npm does not type alreadyExisted yet (backend PR 1745).
      if ((block as { alreadyExisted?: unknown } | undefined)?.alreadyExisted === true) onExisted?.()
    } catch (error) {
      failed.push({ body, error })
      if (isRefusal(error)) break
    }
  }
  return failed
}

export function useHolidayWrites(schoolId: string, yearId: string, atomicEdit = false) {
  const queryClient = useQueryClient()
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: holidaysKey(schoolId, yearId) })
    void invalidateAfterBlockWrite(queryClient, schoolId)
  }
  const create = useMutation({
    mutationFn: (body: HolidayBody) => createCalendarBlock(blockBody(schoolId, yearId, body), REFUSAL_SHOWN),
    onSettled: settle,
  })
  const remove = useMutation({
    mutationFn: (holiday: PlanDay) => deleteCalendarBlock(schoolId, holiday.holidayId, REFUSAL_SHOWN),
    onSettled: settle,
  })
  /** An edit: a PATCH when only the name or descriptor changes, else delete and create again with rollback. */
  const replace = useMutation({
    mutationFn: async ({ original, body }: { original: PlanDay; body: HolidayBody }) => {
      const patch = patchBody(body, original)
      if (patch) return updateCalendarBlock(schoolId, original.holidayId, patch, REFUSAL_SHOWN)
      if (atomicEdit) return updateCalendarBlock(schoolId, original.holidayId, atomicBody(body, original), REFUSAL_SHOWN)
      if (overlaps(body, original)) {
        // The server keeps the old block's days from a new block: free them first, and put the old one back if the new one fails.
        await deleteCalendarBlock(schoolId, original.holidayId, REFUSAL_SHOWN)
        try {
          return await createCalendarBlock(blockBody(schoolId, yearId, body), REFUSAL_SHOWN)
        } catch (failure) {
          let restored = true
          try {
            await createCalendarBlock(blockBody(schoolId, yearId, restoreBody(original)), REFUSAL_SHOWN)
          } catch {
            restored = false
          }
          throw new HolidayReplaceError(failure, restored ? 'restored' : 'lost')
        }
      }
      // Separate days: the new block first, so a failure leaves the holiday as it was.
      let created
      try {
        created = await createCalendarBlock(blockBody(schoolId, yearId, body), REFUSAL_SHOWN)
      } catch (failure) {
        throw new HolidayReplaceError(failure, 'unchanged')
      }
      try {
        await deleteCalendarBlock(schoolId, original.holidayId, REFUSAL_SHOWN)
      } catch (failure) {
        throw new HolidayReplaceError(failure, 'both')
      }
      return created
    },
    onSettled: settle,
  })
  /** Adds seed holidays one by one; stops at a refusal. Returns the ones that failed. */
  const addMany = useMutation({
    mutationFn: (bodies: HolidayBody[]) => addHolidays(schoolId, yearId, bodies),
    onSettled: settle,
  })
  return { create, remove, replace, addMany }
}

/**
 * School days the closure takes: the ledger's school days in the range, and
 * the days this holiday itself already closes. A day another closure closes
 * (another holiday's block, or a named closure on the day) is not this
 * holiday's, so an edit counts the same date the way an add does (#976 QA P2).
 */
export function closesDays(ledger: Ledger, draft: HolidayDraft, holiday: PlanDay | null, holidays: readonly PlanHoliday[]): number {
  const to = draft.to || draft.from
  const was = holiday ? holidayDraftOf(holiday) : null
  const others = holidays.filter((h) => h.holidayId !== holiday?.holidayId)
  const closedByThis = (d: Ledger['days'][number], day: string) =>
    !!was &&
    was.from <= day &&
    day <= was.to &&
    isClosed(d) &&
    (!d.name || d.name === holiday!.name) &&
    !others.some((h) => h.date <= day && day <= (h.endDate ?? h.date))
  return ledger.days.filter((d) => {
    const day = d.date.slice(0, 10)
    if (day < draft.from || day > to) return false
    return d.isInstructionalDay || closedByThis(d, day)
  }).length
}
