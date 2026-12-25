/**
 * A whole day of staff attendance saved from the roll (FR-2). Online it is
 * sent at once; offline it waits in the shared save queue
 * (`@edforge/api-client/save-queue`) and sends itself when the browser is
 * back online.
 *
 * The day's PUT replaces the whole day and takes no idempotency key, so every
 * send reads the day first and lays only the person's own changes over it
 * (`mergeDay`): a retry, or a mark someone else saved meanwhile, is kept.
 */
import type { StaffAttendanceDayDto, StaffAttendanceEntryDto, StaffAttendanceRangeResponseDto } from '@aibrains/shared-types'
import { discardSave, enqueueSave, queuedSaves, registerSaveHandler, type QueuedSave } from '@edforge/api-client/save-queue'
import { apiGet, apiPut } from './api'
import { mergeDay } from './people/attendance-day'

export const STAFF_DAY_KIND = 'StaffAttendanceDay'

export interface StaffDayPayload {
  schoolId: string
  date: string
  entries: StaffAttendanceEntryDto[]
  /** The people whose mark the person set; everyone else takes what is stored. */
  changed: string[]
}

export async function sendStaffDay({ schoolId, date, entries, changed }: StaffDayPayload): Promise<StaffAttendanceDayDto> {
  const range = await apiGet<StaffAttendanceRangeResponseDto>(`/schools/${schoolId}/staff-attendance`, { from: date, to: date })
  const day = range.days.find((d) => d.date === date)
  return apiPut<StaffAttendanceDayDto>(`/schools/${schoolId}/staff-attendance/${date}`, {
    entries: mergeDay(entries, changed, day?.entries ?? []),
    // 0 where nothing is stored: a day someone else saves in between is refused, not overwritten.
    expectedVersion: day?.version ?? 0,
  })
}

registerSaveHandler<StaffDayPayload, StaffAttendanceDayDto>(STAFF_DAY_KIND, { send: (payload) => sendStaffDay(payload), rows: (payload) => payload.entries.length })

/** The day's save still waiting on this device, or refused when it was sent. */
export function keptStaffDay(schoolId: string, date: string): QueuedSave<StaffDayPayload> | undefined {
  return (queuedSaves() as readonly QueuedSave<StaffDayPayload>[]).find(
    (s) => s.kind === STAFF_DAY_KIND && s.payload.schoolId === schoolId && s.payload.date === date,
  )
}

/** Keep the day on this device in place of one already waiting for it, so its changes are not lost. */
export function keepStaffDay(payload: StaffDayPayload, label: string): void {
  const before = keptStaffDay(payload.schoolId, payload.date)
  const changed = [...new Set([...(before?.payload.changed ?? []), ...payload.changed])]
  if (before) discardSave(before.id)
  enqueueSave({ kind: STAFF_DAY_KIND, payload: { ...payload, changed }, subject: { schoolId: payload.schoolId, date: payload.date }, label })
}
