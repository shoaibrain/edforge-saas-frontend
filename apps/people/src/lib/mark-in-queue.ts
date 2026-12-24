/**
 * Mark in kept on this device (FR-2, People INTERACTIONS rule 5): offline, a
 * leader's Mark in waits in the shared save queue (`@edforge/api-client/save-queue`)
 * and sends itself when the browser is back online. Until the server has it the
 * row stays Not marked with the waiting line; a refused send waits for the
 * person's Try again.
 */
import type { StaffAttendanceDayDto, StaffAttendanceEntryDto, StaffAttendanceRangeResponseDto } from '@aibrains/shared-types'
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { apiGet, apiPut } from './api'

export const MARK_IN_KIND = 'StaffAttendanceEvent'

export interface MarkInPayload {
  schoolId: string
  date: string
  entry: StaffAttendanceEntryDto
}

// The day's PUT replaces the whole day and takes no idempotency key, so each send reads the day
// first and adds only this person: a retry, or a mark someone else made meanwhile, changes nothing.
async function sendMarkIn({ schoolId, date, entry }: MarkInPayload): Promise<StaffAttendanceDayDto | undefined> {
  const range = await apiGet<StaffAttendanceRangeResponseDto>(`/schools/${schoolId}/staff-attendance`, { from: date, to: date })
  const day = range.days.find((d) => d.date === date)
  if (day?.entries.some((e) => e.staffId === entry.staffId)) return day
  return apiPut<StaffAttendanceDayDto>(`/schools/${schoolId}/staff-attendance/${date}`, {
    entries: [...(day?.entries ?? []), entry],
    ...(day && { expectedVersion: day.version }),
  })
}

registerSaveHandler<MarkInPayload, StaffAttendanceDayDto | undefined>(MARK_IN_KIND, { send: (payload) => sendMarkIn(payload), rows: () => 1 })

/** Keep one Mark in on this device; it sends when online. Returns the save's id. */
export function keepMarkIn(payload: MarkInPayload, name: string): string {
  return enqueueSave({ kind: MARK_IN_KIND, payload, subject: { schoolId: payload.schoolId, date: payload.date, staffId: payload.entry.staffId }, label: name })
}
