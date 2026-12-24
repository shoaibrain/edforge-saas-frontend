/**
 * One day's events for school staff: where each one is, who runs it, how many
 * are expected, and who has seen the latest change. Families are refused. The
 * server has this from edforge PR 2465.
 */
import { apiGet, apiPost, apiPut } from '../../index'
import { seg, useKindRead, useKindWrite, type Access, type Id } from './read'
import type { DayEvent, DayEventDetail, DayEvents } from './unpublished'

export const dayEventKeys = {
  /** Under 'calendar', so a save on the Calendar refreshes the day too. */
  day: (schoolId: Id, date: string) => ['calendar', 'day-events', schoolId, date] as const,
}

const path = (schoolId: Id, date: string) => `/schools/${seg(schoolId ?? '')}/calendar-dates/${seg(date)}/events`

export function useDayEvents(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: dayEventKeys.day(schoolId, date),
    fetch: () => apiGet<DayEvents>(path(schoolId, date), undefined, { meta: { gracefulDegradation: true } }),
    ready: !!schoolId && !!date, canRead, awaitsRelease: true,
  })
}

/** Replaces the whole detail, so send every field: one left out is cleared. */
export function useSaveDayEventDetail(schoolId: Id, date: string) {
  return useKindWrite(
    ({ eventKey, ...detail }: DayEventDetail & Pick<DayEvent, 'eventKey'>) => apiPut<DayEvent>(`${path(schoolId, date)}/${seg(eventKey)}/detail`, detail),
    [dayEventKeys.day(schoolId, date)],
  )
}

/** The signed-in person has seen the event as it is now. A later change makes it unseen again. */
export function useMarkDayEventSeen(schoolId: Id, date: string) {
  return useKindWrite((eventKey: string) => apiPost<Pick<DayEvent, 'eventKey' | 'changeStamp'> & { seenAt: string }>(`${path(schoolId, date)}/${seg(eventKey)}/seen`), [dayEventKeys.day(schoolId, date)])
}
