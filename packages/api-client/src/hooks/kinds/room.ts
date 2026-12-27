/** Room and bed: residences, their rooms and beds, who sleeps where, weekend passes and the evening check. */
import type {
  CancelResidentialLeaveDto,
  CreateResidenceDto,
  CreateResidentialLeaveDto,
  DecideResidentialLeaveDto,
  EndResidencyDto,
  HostelFeePreviewResponseDto,
  MoveResidencyDto,
  ResidenceOccupancyResponseDto,
  ResidenceResponseDto,
  ResidenceRoomResponseDto,
  ResidencyResponseDto,
  ResidentialLeaveMovementDto,
  ResidentialLeaveResponseDto,
  RollCallAlertsResponseDto,
  RollCallKeyDto,
  RollCallSheetResponseDto,
  SaveResidenceRoomDto,
  SaveRollCallDto,
  StartResidencyDto,
  UpdateResidenceDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, apiPut } from '../../index'
import { countKeys } from '../useCounts'
import { asStaff, FRESH_MS, seg, SLOW_MS, useKindRead, useKindWrite, type Access, type Id } from './read'

const base = (schoolId: Id) => `/academics/schools/${seg(schoolId ?? '')}`

export const roomKeys = {
  residences: countKeys.residences,
  occupancy: (schoolId: Id, residenceId: Id) => ['residences', schoolId, residenceId, 'occupancy'] as const,
  residencies: (schoolId: Id, filter: ResidencyFilter) => ['residencies', schoolId, filter] as const,
  feePreview: (schoolId: Id, studentId: Id, period: FeePeriod) => ['residencies', schoolId, 'fee-preview', studentId, period] as const,
  passes: (schoolId: Id, filter: PassFilter) => ['residential-leaves', schoolId, filter] as const,
  rollCall: (schoolId: Id, residenceId: Id, key: Partial<RollCallKeyDto>) => ['roll-calls', schoolId, residenceId, key.date, key.session] as const,
  rollCallAlerts: (schoolId: Id, date: string, session: string) => ['roll-calls', schoolId, 'alerts', date, session] as const,
}

const touched = (schoolId: Id) => [['residences', schoolId], ['residencies', schoolId], ['roll-calls', schoolId]]

/** Every residence, with its rooms, beds and beds taken. A warden gets the ones they look after. */
export function useResidences(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.residences(schoolId),
    fetch: () => apiGet<ResidenceResponseDto[]>(`${base(schoolId)}/residences`, undefined, asStaff),
    ready: !!schoolId, feature: 'acadResidential', canRead, staleTime: SLOW_MS,
  })
}

/** One residence: each room, each bed and who sleeps in it. Where a room sits and who it suits come with `acadResidenceRoomRules`. */
export function useResidenceRooms(schoolId: Id, residenceId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.occupancy(schoolId, residenceId),
    fetch: () => apiGet<ResidenceOccupancyResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/occupancy`, undefined, asStaff),
    ready: !!schoolId && !!residenceId, feature: 'acadResidential', canRead,
  })
}

export interface ResidencyFilter {
  /** The server's default is `active`. */
  status?: 'active' | 'ended' | 'all'
  studentId?: string
  residenceId?: string
}

/** Stays: a student's beds over time, or everyone in a residence. */
export function useResidencies(schoolId: Id, filter: ResidencyFilter = {}, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.residencies(schoolId, filter),
    fetch: () => apiGet<ResidencyResponseDto[]>(`${base(schoolId)}/residencies`, { ...filter }, asStaff),
    ready: !!schoolId, feature: 'acadResidential', canRead,
  })
}

export interface FeePeriod {
  /** The year's name or id. */
  academicYear: string
  /** As an invoice names it: `2027-01`, `January 2027` or a term. */
  billingPeriod: string
}

/** What a student's hostel fee will be for one period, worked out as the invoice does. When it can't be, this fails; it never shows the full fee instead. */
export function useHostelFeePreview(schoolId: Id, studentId: Id, period: FeePeriod, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.feePreview(schoolId, studentId, period),
    fetch: () => apiGet<HostelFeePreviewResponseDto>(`${base(schoolId)}/residential/students/${seg(studentId ?? '')}/hostel-fee-preview`, { ...period }, asStaff),
    ready: !!schoolId && !!studentId && !!period.academicYear && !!period.billingPeriod, feature: ['acadResidential', 'acadHostelFees'], canRead, staleTime: 0, awaitsRelease: true,
  })
}

export function useCreateResidence(schoolId: Id) {
  return useKindWrite((body: CreateResidenceDto) => apiPost<ResidenceResponseDto>(`${base(schoolId)}/residences`, body, asStaff), touched(schoolId))
}

export function useUpdateResidence(schoolId: Id, residenceId: Id) {
  return useKindWrite((body: UpdateResidenceDto) => apiPatch<ResidenceResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}`, body, asStaff), touched(schoolId))
}

/**
 * Adds a room or changes one: a new room's id is made by the caller, so a retry can't add it twice.
 * Send floor, position, suits and outOfUse only while the school has `acadResidenceRoomRules`: without it the server refuses the save.
 */
export function useSaveRoom(schoolId: Id, residenceId: Id) {
  return useKindWrite(
    ({ roomId, ...body }: SaveResidenceRoomDto & { roomId: string }) =>
      apiPut<ResidenceRoomResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/rooms/${seg(roomId)}`, body, asStaff),
    touched(schoolId),
  )
}

/** The bed is given even when the room suits someone else: read `warnings` on the answer. A room out of use is refused (`ROOM_OUT_OF_USE`). */
export function useGiveBed(schoolId: Id) {
  return useKindWrite((body: StartResidencyDto) => apiPost<ResidencyResponseDto>(`${base(schoolId)}/residencies`, body, asStaff), touched(schoolId))
}

export function useMoveBed(schoolId: Id) {
  return useKindWrite(
    ({ residencyId, ...body }: MoveResidencyDto & { residencyId: string }) =>
      apiPost<ResidencyResponseDto>(`${base(schoolId)}/residencies/${seg(residencyId)}/move`, body, asStaff),
    touched(schoolId),
  )
}

export function useEndStay(schoolId: Id) {
  return useKindWrite(
    ({ residencyId, ...body }: EndResidencyDto & { residencyId: string }) =>
      apiPost<ResidencyResponseDto>(`${base(schoolId)}/residencies/${seg(residencyId)}/end`, body, asStaff),
    touched(schoolId),
  )
}

export interface PassFilter {
  /** The server's default is `open`: asked for, approved or out. Any other needs a student. */
  status?: ResidentialLeaveResponseDto['status'] | 'open' | 'all'
  studentId?: string
  /** Past the expected return and not back. */
  overdue?: boolean
}

/** Weekend passes. A pass changes who is expected at the evening check. */
export function usePasses(schoolId: Id, filter: PassFilter = {}, { canRead }: Access = {}) {
  const needsStudent = !!filter.status && filter.status !== 'open'
  return useKindRead({
    queryKey: roomKeys.passes(schoolId, filter),
    fetch: () => apiGet<ResidentialLeaveResponseDto[]>(`${base(schoolId)}/residential-leaves`, { ...filter }, asStaff),
    ready: !!schoolId && (!needsStudent || !!filter.studentId), feature: 'acadResidential', canRead, staleTime: FRESH_MS,
  })
}

const passTouched = (schoolId: Id) => [['residential-leaves', schoolId], ['roll-calls', schoolId]]

export function useAskForPass(schoolId: Id) {
  return useKindWrite((body: CreateResidentialLeaveDto) => apiPost<ResidentialLeaveResponseDto>(`${base(schoolId)}/residential-leaves`, body, asStaff), passTouched(schoolId))
}

function usePassStep<Body extends object>(schoolId: Id, step: 'decide' | 'out' | 'return' | 'cancel') {
  return useKindWrite(
    ({ leaveId, ...body }: Body & { leaveId: string }) =>
      apiPost<ResidentialLeaveResponseDto>(`${base(schoolId)}/residential-leaves/${seg(leaveId)}/${step}`, body, asStaff),
    passTouched(schoolId),
  )
}

export function useDecidePass(schoolId: Id) {
  return usePassStep<DecideResidentialLeaveDto>(schoolId, 'decide')
}

/** The student left. Without `at` the server uses now. */
export function useMarkPassOut(schoolId: Id) {
  return usePassStep<ResidentialLeaveMovementDto>(schoolId, 'out')
}

export function useMarkPassReturned(schoolId: Id) {
  return usePassStep<ResidentialLeaveMovementDto>(schoolId, 'return')
}

export function useCancelPass(schoolId: Id) {
  return usePassStep<CancelResidentialLeaveDto>(schoolId, 'cancel')
}

/** Night attendance for one residence. `version` 0 means it has not been taken. */
export function useNightAttendance(schoolId: Id, residenceId: Id, key: RollCallKeyDto, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.rollCall(schoolId, residenceId, key),
    fetch: () => apiGet<RollCallSheetResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/roll-calls/${seg(key.date)}/${seg(key.session)}`, undefined, asStaff),
    ready: !!schoolId && !!residenceId, feature: 'acadRollCall', canRead,
  })
}

/**
 * Send the `version` that was read. When someone saved first the server answers
 * 409 ROLL_CALL_CHANGED, and the sheet is read again.
 */
export function useSaveNightAttendance(schoolId: Id, residenceId: Id, key: RollCallKeyDto) {
  return useKindWrite(
    (body: SaveRollCallDto) =>
      apiPut<RollCallSheetResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/roll-calls/${seg(key.date)}/${seg(key.session)}`, body, asStaff),
    [['roll-calls', schoolId]],
  )
}

/**
 * Who was absent at the check, and which residences have not taken it. It works
 * without `acadRollCallAlerts`, which only decides whether wardens get a message.
 */
export function useNightAttendanceAlerts(schoolId: Id, { date, session }: RollCallKeyDto, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.rollCallAlerts(schoolId, date, session),
    fetch: () => apiGet<RollCallAlertsResponseDto>(`${base(schoolId)}/residential-roll-call-alerts`, { date, session }, asStaff),
    ready: !!schoolId, feature: 'acadRollCall', canRead, staleTime: FRESH_MS,
  })
}
