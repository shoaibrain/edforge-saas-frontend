/**
 * One day's events for school staff: where each one is, who runs it, how many
 * are expected, and who has seen the latest change. Families are refused. The
 * server has this from edforge PR 2465.
 */
import { useMemo } from 'react'
import { apiGet, apiPost, apiPut } from '../../index'
import { seg, useKindRead, useKindWrite, type Access, type Id } from './read'
import type { DayEvent, DayEventDetail, DayEvents, RangeEvents } from './unpublished'

export const dayEventKeys = {
  /** Under 'calendar', so a save on the Calendar refreshes the day too. */
  day: (schoolId: Id, date: string) => ['calendar', 'day-events', schoolId, date] as const,
  range: (schoolId: Id, from: string, to: string) => ['calendar', 'day-events', schoolId, from, to] as const,
}

const path = (schoolId: Id, date: string) => `/schools/${seg(schoolId ?? '')}/calendar-dates/${seg(date)}/events`

export function useDayEvents(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: dayEventKeys.day(schoolId, date),
    fetch: () => apiGet<DayEvents>(path(schoolId, date), undefined, { meta: { gracefulDegradation: true } }),
    ready: !!schoolId && !!date, canRead, awaitsRelease: true,
  })
}

/**
 * The same events for every day from `from` to `to`, in one read, each with its
 * date. Every section of a page that asks for the same span shares the request.
 */
export function useRangeEvents(schoolId: Id, from: string, to: string, { canRead }: Access = {}) {
  const read = useKindRead({
    queryKey: dayEventKeys.range(schoolId, from, to),
    fetch: () => apiGet<RangeEvents>(`/schools/${seg(schoolId ?? '')}/calendar-events`, { from, to }, { meta: { gracefulDegradation: true } }),
    ready: !!schoolId && !!from && !!to, canRead, awaitsRelease: true,
  })
  const byDate = useMemo(() => {
    const days = new Map<string, DayEvent[]>()
    for (const e of read.data?.items ?? []) days.set(e.date, [...(days.get(e.date) ?? []), e])
    return days
  }, [read.data])
  return useMemo(() => ({ ...read, byDate }), [read, byDate])
}

/** Replaces the whole detail, so send every field: one left out is cleared. */
export function useSaveDayEventDetail(schoolId: Id, date: string) {
  return useKindWrite(
    ({ eventKey, ...detail }: DayEventDetail & Pick<DayEvent, 'eventKey'>) => apiPut<DayEvent>(`${path(schoolId, date)}/${seg(eventKey)}/detail`, detail),
    [['calendar', 'day-events', schoolId]],
  )
}

/** The signed-in person has seen the event as it is now. A later change makes it unseen again. */
export function useMarkDayEventSeen(schoolId: Id, date: string) {
  return useKindWrite((eventKey: string) => apiPost<Pick<DayEvent, 'eventKey' | 'changeStamp'> & { seenAt: string }>(`${path(schoolId, date)}/${seg(eventKey)}/seen`), [['calendar', 'day-events', schoolId]])
}
