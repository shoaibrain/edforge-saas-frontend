/** Room and bed: residences, their rooms and beds, who sleeps where, and the evening check. */
import type {
  CreateResidenceDto,
  EndResidencyDto,
  MoveResidencyDto,
  ResidenceOccupancyResponseDto,
  ResidenceResponseDto,
  ResidenceRoomResponseDto,
  ResidencyResponseDto,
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

/** One residence: each room, each bed and who sleeps in it. */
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

export function useCreateResidence(schoolId: Id) {
  return useKindWrite((body: CreateResidenceDto) => apiPost<ResidenceResponseDto>(`${base(schoolId)}/residences`, body, asStaff), touched(schoolId))
}

export function useUpdateResidence(schoolId: Id, residenceId: Id) {
  return useKindWrite((body: UpdateResidenceDto) => apiPatch<ResidenceResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}`, body, asStaff), touched(schoolId))
}

/** Adds a room or changes one: a new room's id is made by the caller, so a retry can't add it twice. */
export function useSaveRoom(schoolId: Id, residenceId: Id) {
  return useKindWrite(
    ({ roomId, ...body }: SaveResidenceRoomDto & { roomId: string }) =>
      apiPut<ResidenceRoomResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/rooms/${seg(roomId)}`, body, asStaff),
    touched(schoolId),
  )
}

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

/** Night attendance for one residence. `version` 0 means it has not been taken. */
export function useNightAttendance(schoolId: Id, residenceId: Id, key: RollCallKeyDto, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.rollCall(schoolId, residenceId, key),
    fetch: () => apiGet<RollCallSheetResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/roll-calls/${seg(key.date)}/${seg(key.session)}`, undefined, asStaff),
    ready: !!schoolId && !!residenceId, feature: 'acadRollCall', canRead,
  })
}

export function useSaveNightAttendance(schoolId: Id, residenceId: Id, key: RollCallKeyDto) {
  return useKindWrite(
    (body: SaveRollCallDto) =>
      apiPut<RollCallSheetResponseDto>(`${base(schoolId)}/residences/${seg(residenceId ?? '')}/roll-calls/${seg(key.date)}/${seg(key.session)}`, body, asStaff),
    [['roll-calls', schoolId]],
  )
}

/** Who was absent at the check, and which residences have not taken it. */
export function useNightAttendanceAlerts(schoolId: Id, { date, session }: RollCallKeyDto, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: roomKeys.rollCallAlerts(schoolId, date, session),
    fetch: () => apiGet<RollCallAlertsResponseDto>(`${base(schoolId)}/residential-roll-call-alerts`, { date, session }, asStaff),
    ready: !!schoolId, feature: 'acadRollCall', canRead, staleTime: FRESH_MS,
  })
}
