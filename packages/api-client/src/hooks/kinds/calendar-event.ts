/**
 * School events for staff: where each one is, who runs it, how many are
 * expected, and who has seen the latest change. Read by day or over a range,
 * and add or take off one event. These are the staff reads: the server sends a
 * family only the places of events, which is a different answer.
 */
import { useMemo, useState } from 'react'
import { apiDelete, apiGet, apiPost, apiPut } from '../../index'
import { IDEMPOTENCY_HEADER, IdempotencyKeys } from '../../idempotency'
import { seg, useKindRead, useKindWrite, type Access, type Id } from './read'
import type { AddCalendarEvent, DayEvent, DayEventDetail, DayEvents, RangeEvents } from './unpublished'

export const dayEventKeys = {
  /** Under 'calendar', so a save on the Calendar refreshes the day too. */
  day: (schoolId: Id, date: string) => ['calendar', 'day-events', schoolId, date] as const,
  range: (schoolId: Id, from: string, to: string) => ['calendar', 'day-events', schoolId, from, to] as const,
}

const DETAIL = 'acadCalendarEventDetail'
/** Everything on the calendar that an added or removed event, or a saved detail, can change. */
const touched = (schoolId: Id) => [['calendar'], ['calendar-dates', schoolId]]
const rangePath = (schoolId: Id) => `/schools/${seg(schoolId ?? '')}/calendar-events`

const path = (schoolId: Id, date: string) => `/schools/${seg(schoolId ?? '')}/calendar-dates/${seg(date)}/events`

export function useDayEvents(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: dayEventKeys.day(schoolId, date),
    fetch: () => apiGet<DayEvents>(path(schoolId, date), undefined, { meta: { gracefulDegradation: true } }),
    ready: !!schoolId && !!date, feature: DETAIL, canRead, awaitsRelease: true,
  })
}

/**
 * Every event from `from` to `to`, 42 days at most, in one read, each with its
 * date. Every section of a page that asks for the same span shares the request.
 */
export function useRangeEvents(schoolId: Id, from: string, to: string, { canRead }: Access = {}) {
  const read = useKindRead({
    queryKey: dayEventKeys.range(schoolId, from, to),
    fetch: () => apiGet<RangeEvents>(rangePath(schoolId), { from, to }, { meta: { gracefulDegradation: true } }),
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
    touched(schoolId),
  )
}

/** The signed-in person has seen the event as it is now. A later change makes it unseen again. */
export function useMarkDayEventSeen(schoolId: Id, date: string) {
  return useKindWrite((eventKey: string) => apiPost<Pick<DayEvent, 'eventKey' | 'changeStamp'> & { seenAt: string }>(`${path(schoolId, date)}/${seg(eventKey)}/seen`), [['calendar', 'day-events', schoolId]])
}

/**
 * Adds one event. Offer it only while `acadCalendarAddEvent` is on, to someone
 * the server lets add (`calendar-events:create`). Sending the same event again
 * after no answer adds it once.
 */
export function useAddCalendarEvent(schoolId: Id) {
  const [keys] = useState(() => new IdempotencyKeys())
  return useKindWrite(async (event: AddCalendarEvent) => {
    const url = rangePath(schoolId)
    try {
      const added = await apiPost<DayEvent & { date: string }>(url, event, { headers: { [IDEMPOTENCY_HEADER]: keys.keyFor([url, event]) } })
      keys.settle([url, event])
      return added
    } catch (error) {
      keys.settle([url, event], error)
      throw error
    }
  }, touched(schoolId))
}

/** Takes off an event someone added: offer it where `addedByMe` is true, and to school leaders for any event with a `kind`. */
export function useRemoveCalendarEvent(schoolId: Id) {
  return useKindWrite(({ date, eventKey }: { date: string; eventKey: string }) => apiDelete<void>(`${path(schoolId, date)}/${seg(eventKey)}`), touched(schoolId))
}
