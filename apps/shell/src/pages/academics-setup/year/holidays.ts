/**
 * Holidays and breaks on the planner (S5-02, P-8 screen 5). The server has
 * POST and DELETE for a holiday, no PATCH: an edit deletes the holiday and
 * creates it again in one action, and when the create fails the original is
 * created back (rollback). The PABSON seed list for the year's BS year
 * (`GET /holiday-seeds?archetype=&year=`) adds the public holidays, with the
 * seed's provenance (`source`) kept on each one.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { HolidaySeedResponse } from '@aibrains/shared-types'
import { isRefusal } from '@edforge/api-client'
import { tenantService, type CreateHolidayDto, type Holiday, type HolidayType } from '@/services/tenant.service'
import { calendarKeys } from '@/hooks/useCalendar'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import type { PlanYear } from './plan'

export const holidaysKey = (schoolId: string, yearId: string) => ['holidays', schoolId, yearId] as const

/** The kinds the panel offers; a `state` holiday reads as a public holiday. */
export const HOLIDAY_KINDS = ['federal', 'break', 'school', 'professional_development'] as const
export type HolidayKind = (typeof HOLIDAY_KINDS)[number]

export function kindOf(type: HolidayType): HolidayKind {
  return type === 'state' ? 'federal' : type
}

export interface HolidayDraft {
  name: string
  kind: HolidayKind
  from: string
  to: string
}

export type HolidayProblem = { field: 'name'; key: 'nameRequired' } | { field: 'dates'; key: 'datesRequired' | 'datesOrder' | 'outsideYear' }

export function holidayDraftOf(holiday: Holiday | null): HolidayDraft {
  return {
    name: holiday?.name ?? '',
    kind: holiday ? kindOf(holiday.holidayType) : 'federal',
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

/** A staff day closes the school to students only; every other kind closes it to everyone. */
function affects(kind: HolidayKind) {
  return kind === 'professional_development' ? { affectsStudents: true, affectsStaff: false } : { affectsStudents: true, affectsStaff: true }
}

/** POST body for a holiday; an edit that keeps the kind keeps the original's type and who it closes for. */
export function holidayBody(draft: HolidayDraft, original?: Holiday | null): CreateHolidayDto {
  const to = draft.to || draft.from
  const sameKind = original && kindOf(original.holidayType) === draft.kind
  return {
    name: draft.name.trim(),
    date: draft.from,
    ...(to !== draft.from ? { endDate: to } : {}),
    holidayType: sameKind ? original.holidayType : draft.kind,
    ...(sameKind ? { affectsStudents: original.affectsStudents, affectsStaff: original.affectsStaff } : affects(draft.kind)),
  }
}

/** The holiday as it was, to create it back. */
export function restoreBody(holiday: Holiday): CreateHolidayDto {
  return {
    name: holiday.name,
    date: holiday.date.slice(0, 10),
    ...(holiday.endDate && holiday.endDate.slice(0, 10) !== holiday.date.slice(0, 10) ? { endDate: holiday.endDate.slice(0, 10) } : {}),
    holidayType: holiday.holidayType,
    affectsStudents: holiday.affectsStudents,
    affectsStaff: holiday.affectsStaff,
    ...(holiday.source ? { source: holiday.source } : {}),
  }
}

export function unchanged(draft: HolidayDraft, holiday: Holiday): boolean {
  const was = holidayDraftOf(holiday)
  return draft.name.trim() === was.name && draft.kind === was.kind && draft.from === was.from && (draft.to || draft.from) === was.to
}

/** Days from the first to the last, both counted. */
export function spanDays(from: string, to?: string): number {
  return Math.round((Date.parse((to || from).slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000) + 1
}

type Seed = NonNullable<HolidaySeedResponse['seed']>

/** The seed's holidays as POST bodies, in date order: single days are public holidays, blocks are breaks. */
export function seedHolidays(seed: Seed): CreateHolidayDto[] {
  return [
    ...seed.singleDay.map((d) => ({
      name: d.name,
      date: d.date,
      holidayType: (d.category === 'school_specific' ? 'school' : 'federal') as HolidayType,
      source: seed.source,
    })),
    ...seed.blocks.map((b) => ({ name: b.name, date: b.startDate, endDate: b.endDate, holidayType: 'break' as HolidayType, source: seed.source })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** The seed list for a BS year, read only while its panel is open. */
export function useHolidaySeedList(archetype: string, bsYear: number | null, open: boolean) {
  return useQuery({
    queryKey: ['holiday-seeds', archetype, '', bsYear ?? 0],
    queryFn: () => tenantService.getHolidaySeeds({ archetype, year: bsYear! }),
    enabled: open && !!bsYear,
    staleTime: 60 * 60 * 1000,
  })
}

/** An edit whose create failed: whether the original holiday was created back. */
export class HolidayReplaceError extends Error {
  constructor(
    readonly failure: unknown,
    readonly restored: boolean,
  ) {
    super('holiday replace failed')
  }
}

/** Adds holidays one POST each; stops at a refusal. Returns the ones that failed. */
export async function addHolidays(schoolId: string, yearId: string, bodies: readonly CreateHolidayDto[]) {
  const failed: { body: CreateHolidayDto; error: unknown }[] = []
  for (const body of bodies) {
    try {
      await tenantService.createHoliday(schoolId, yearId, body, REFUSAL_SHOWN)
    } catch (error) {
      failed.push({ body, error })
      if (isRefusal(error)) break
    }
  }
  return failed
}

export function useHolidayWrites(schoolId: string, yearId: string) {
  const queryClient = useQueryClient()
  const settle = () => {
    void queryClient.invalidateQueries({ queryKey: holidaysKey(schoolId, yearId) })
    void queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] })
    void queryClient.invalidateQueries({ queryKey: calendarKeys.dates(schoolId) })
  }
  const create = useMutation({
    mutationFn: (body: CreateHolidayDto) => tenantService.createHoliday(schoolId, yearId, body, REFUSAL_SHOWN),
    onSettled: settle,
  })
  const remove = useMutation({
    mutationFn: (holiday: Holiday) => tenantService.deleteHoliday(schoolId, yearId, holiday.holidayId, REFUSAL_SHOWN),
    onSettled: settle,
  })
  const replace = useMutation({
    mutationFn: async ({ original, body }: { original: Holiday; body: CreateHolidayDto }) => {
      await tenantService.deleteHoliday(schoolId, yearId, original.holidayId, REFUSAL_SHOWN)
      try {
        return await tenantService.createHoliday(schoolId, yearId, body, REFUSAL_SHOWN)
      } catch (failure) {
        let restored = true
        try {
          await tenantService.createHoliday(schoolId, yearId, restoreBody(original), REFUSAL_SHOWN)
        } catch {
          restored = false
        }
        throw new HolidayReplaceError(failure, restored)
      }
    },
    onSettled: settle,
  })
  /** Adds seed holidays one by one; stops at a refusal. Returns the ones that failed. */
  const addMany = useMutation({
    mutationFn: (bodies: CreateHolidayDto[]) => addHolidays(schoolId, yearId, bodies),
    onSettled: settle,
  })
  return { create, remove, replace, addMany }
}
