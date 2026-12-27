/**
 * Adding one thing to the calendar. The event goes on its own (edforge #2529),
 * so what else the day holds is never written over. A day with no school is the
 * day itself, so it goes through the day's own write with what it already holds.
 */
import type { CalendarDateListResponseDto, CalendarDateResponseDto } from '@aibrains/shared-types'
import { registerSaveHandler } from '@edforge/api-client/save-queue'
import { apiDelete, apiGet, apiPatch, apiPost } from '../../../lib/api'

export type AddKind = 'school' | 'club' | 'drill' | 'meeting' | 'deadline' | 'holiday' | 'fees'

export interface NewEvent {
  kind: AddKind
  title: string
  /** ISO day. */
  date: string
  isAllDay: boolean
  /** "12:30", both or neither. */
  startTime?: string
  endTime?: string
  location?: string
  notes?: string
  audience: 'whole_school' | 'staff'
  /** `false` keeps a whole-school event from parents and students. */
  familiesSee?: false
}

/** What puts the calendar back as it was. */
export type Undo = () => Promise<unknown>

const DAY = { eventType: 'holiday', isAllDay: true } as const

async function dayOf(schoolId: string, date: string): Promise<CalendarDateResponseDto | undefined> {
  const { items } = await apiGet<CalendarDateListResponseDto>(`/schools/${schoolId}/calendar-dates`, { startDate: date, endDate: date, limit: 1 })
  return items.find((day) => day.date.slice(0, 10) === date)
}

async function closeDay(schoolId: string, { date, title }: NewEvent): Promise<Undo> {
  const path = `/schools/${schoolId}/calendar-dates/${date}`
  const day = await dayOf(schoolId, date)
  const had = day?.calendarEvents ?? []
  if (!had.some((event) => event.eventType === DAY.eventType && event.description === title)) await apiPatch(path, { isInstructionalDay: false, calendarEvents: [...had, { ...DAY, description: title }] })
  return () => apiPatch(path, { isInstructionalDay: day?.isInstructionalDay ?? true, calendarEvents: had })
}

export async function addEvent(schoolId: string, event: NewEvent, key: string): Promise<Undo> {
  if (event.kind === 'holiday') return closeDay(schoolId, event)
  const { kind, ...rest } = event
  const { eventKey } = await apiPost<{ eventKey: string }>(`/schools/${schoolId}/calendar-events`, { ...rest, kind: kind === 'meeting' ? 'staff_meeting' : kind }, { headers: { 'Idempotency-Key': key } })
  return () => apiDelete(`/schools/${schoolId}/calendar-dates/${event.date}/events/${encodeURIComponent(eventKey)}`)
}

export interface WaitingEvent {
  schoolId: string
  event: NewEvent
}

/** One added with no connection waits on this device under this name. */
export const WAITING_EVENT = 'calendar-event'

registerSaveHandler<WaitingEvent, void>(WAITING_EVENT, {
  send: async ({ schoolId, event }, mutationId) => void (await addEvent(schoolId, event, mutationId)),
})
