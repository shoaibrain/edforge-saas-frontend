/**
 * Parent-teacher meeting days (acadPtm, #2200 handoff 1.6). Leaders and the
 * office set up a day; teachers open their own times; a family or the office
 * books; the teacher who met (or a leader, or the office) records the outcome
 * and minutes. Minutes stay with the school: families never read them.
 * Shapes: @aibrains/shared-types 0.126.0 `schemas/academics/ptm.schema`.
 */
import type {
  BookPtmSlotDto,
  CreatePtmDto,
  CreatePtmSlotsDto,
  PtmListDto,
  PtmResponseDto,
  PtmSlotListDto,
  PtmSlotResponseDto,
  UpdatePtmDto,
  UpdatePtmSlotDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, type RoleContext } from '../index'

export type MeetingDay = PtmResponseDto
export type MeetingSlot = PtmSlotResponseDto

export const ptmKeys = {
  all: ['ptm'] as const,
  list: (schoolId: string) => ['ptm', 'list', schoolId] as const,
  day: (schoolId: string, ptmId: string) => ['ptm', 'day', schoolId, ptmId] as const,
  slots: (schoolId: string, ptmId: string, teacherUserId?: string) => ['ptm', 'slots', schoolId, ptmId, teacherUserId ?? null] as const,
}

const day = (ptmId: string) => `/academics/ptm/${encodeURIComponent(ptmId)}`
const q = (schoolId: string) => `?schoolId=${encodeURIComponent(schoolId)}`

export function listMeetingDays(schoolId: string, from?: string, roleContext?: RoleContext): Promise<PtmListDto> {
  return apiGet<PtmListDto>('/academics/ptm', { schoolId, ...(from && { from }) }, { meta: { roleContext } })
}

export function createMeetingDay(schoolId: string, body: CreatePtmDto): Promise<MeetingDay> {
  return apiPost<MeetingDay, CreatePtmDto>(`/academics/ptm${q(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}

export function getMeetingDay(schoolId: string, ptmId: string, roleContext?: RoleContext): Promise<MeetingDay> {
  return apiGet<MeetingDay>(day(ptmId), { schoolId }, { meta: { roleContext } })
}

/** Edits while it is a draft, or `action` open/close; `version` from the last read (409 PTM_CHANGED when stale). */
export function updateMeetingDay(schoolId: string, ptmId: string, body: UpdatePtmDto): Promise<MeetingDay> {
  return apiPatch<MeetingDay, UpdatePtmDto>(`${day(ptmId)}${q(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}

export function listMeetingSlots(schoolId: string, ptmId: string, teacherUserId?: string, roleContext?: RoleContext): Promise<PtmSlotListDto> {
  return apiGet<PtmSlotListDto>(`${day(ptmId)}/slots`, { schoolId, ...(teacherUserId && { teacherUserId }) }, { meta: { roleContext } })
}

/** Opens times from `from` to `to` (HH:MM), each `slotMinutes` long; at most 48 in one call. */
export function openMeetingSlots(schoolId: string, ptmId: string, body: CreatePtmSlotsDto): Promise<PtmSlotListDto> {
  return apiPost<PtmSlotListDto, CreatePtmSlotsDto>(`${day(ptmId)}/slots${q(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}

export function bookMeetingSlot(schoolId: string, ptmId: string, slotId: string, body: BookPtmSlotDto, roleContext?: RoleContext): Promise<MeetingSlot> {
  return apiPost<MeetingSlot, BookPtmSlotDto>(`${day(ptmId)}/slots/${encodeURIComponent(slotId)}/book${q(schoolId)}`, body, { meta: { roleContext } })
}

export function cancelMeetingSlot(schoolId: string, ptmId: string, slotId: string, roleContext?: RoleContext): Promise<MeetingSlot> {
  return apiPost<MeetingSlot>(`${day(ptmId)}/slots/${encodeURIComponent(slotId)}/cancel${q(schoolId)}`, {}, { meta: { roleContext } })
}

/** Outcome and minutes on a booked time; `version` from the last read (409 PTM_SLOT_CHANGED when stale). */
export function updateMeetingSlot(schoolId: string, ptmId: string, slotId: string, body: UpdatePtmSlotDto): Promise<MeetingSlot> {
  return apiPatch<MeetingSlot, UpdatePtmSlotDto>(`${day(ptmId)}/slots/${encodeURIComponent(slotId)}${q(schoolId)}`, body, { meta: { roleContext: 'Staff' } })
}
