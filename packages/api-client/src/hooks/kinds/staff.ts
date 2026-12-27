/**
 * Staff: the people who work at the school. Someone without the right to
 * manage staff gets the directory card, which has no private fields.
 */
import type {
  CreateStaffAccountDto,
  CreateStaffDto,
  CreateStaffWithUserDto,
  MarkStaffAttendanceDto,
  StaffAccountResultDto,
  StaffAssignmentListResponseDto,
  StaffAttendanceDayDto,
  StaffAttendanceRangeResponseDto,
  StaffDirectoryItemDto,
  StaffListResponseDto,
  StaffResponseDto,
  StaffSummaryDto,
  UpdateStaffDto,
  UserResponseDto,
} from '@aibrains/shared-types'
import type { StaffActivity } from './unpublished'
import { apiGet, apiPatch, apiPost, apiPut } from '../../index'
import { countKeys } from '../useCounts'
import { given, metaFor, seg, SLOW_MS, useKindPages, useKindRead, useKindWrite, type Access, type Id } from './read'
import { useSettledQuery } from '../../settled-term'

const quiet = metaFor()

export interface StaffListQuery {
  search?: string
  role?: StaffResponseDto['role']
  employmentStatus?: StaffResponseDto['employmentStatus']
  departmentId?: string
  limit?: number
}

export const staffKindKeys = {
  list: (schoolId: Id, query: StaffListQuery) => ['staff', 'pages', schoolId, query] as const,
  summary: countKeys.staffSummary,
  record: (staffId: Id, part: 'staff' | 'assignments') => ['staff', 'record', staffId, part] as const,
  own: (userId: Id) => ['staff', 'own', userId] as const,
  attendance: (schoolId: Id, from: string, to: string) => ['staff', 'attendance', schoolId, from, to] as const,
  activity: (userIds: readonly string[]) => ['users', 'presence', userIds] as const,
}

const touched = [['staff']]

export function useStaffList(schoolId: Id, query: StaffListQuery = {}, { canRead }: Access = {}) {
  const { query: asked, hold } = useSettledQuery(query)
  return useKindPages({
    queryKey: staffKindKeys.list(schoolId, asked),
    fetch: (cursor) => apiGet<StaffListResponseDto>('/staff', given({ schoolId, ...asked, cursor }), quiet),
    ready: !!schoolId && !hold, canRead,
  })
}

/** How many staff there are, by role, and how many are away today. */
export function useStaffSummary(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: staffKindKeys.summary(schoolId),
    fetch: () => apiGet<StaffSummaryDto>('/staff/summary', { schoolId }, quiet),
    ready: !!schoolId, canRead,
  })
}

/** The most people the server answers for in one request. */
const ACTIVITY_LIMIT = 200

async function readActivity(ids: string[]) {
  const groups = Array.from({ length: Math.ceil(ids.length / ACTIVITY_LIMIT) }, (_, i) => ids.slice(i * ACTIVITY_LIMIT, (i + 1) * ACTIVITY_LIMIT))
  const answers = await Promise.all(groups.map((group) => apiGet<{ items: StaffActivity[] }>('/users/summary', { view: 'presence', userIds: group.join(',') }, quiet)))
  return { items: answers.flatMap((answer) => answer.items) }
}

/** When these people were last on EdForge. Someone the caller may not see is left out. */
export function useStaffActivity(userIds: readonly string[], { canRead }: Access = {}) {
  const ids = [...new Set(userIds)].sort()
  return useKindRead({
    queryKey: staffKindKeys.activity(ids),
    fetch: () => readActivity(ids),
    ready: ids.length > 0, canRead,
  })
}

/** The whole record, or the directory card (`projection: 'directory'`) for someone who may not see more. */
export function useStaffRecord(staffId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: staffKindKeys.record(staffId, 'staff'),
    fetch: () => apiGet<StaffResponseDto | StaffDirectoryItemDto>(`/staff/${seg(staffId ?? '')}`, undefined, quiet),
    ready: !!staffId, canRead,
  })
}

/** The signed-in person's account, read for the `staffId` the session does not carry. Someone who is not staff has none. */
export function useOwnAccount(userId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: staffKindKeys.own(userId),
    fetch: () => apiGet<UserResponseDto>(`/users/${seg(userId ?? '')}`, undefined, quiet),
    ready: !!userId, canRead, staleTime: SLOW_MS,
  })
}

/** Where and as what one person works. */
export function useStaffAssignments(staffId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: staffKindKeys.record(staffId, 'assignments'),
    fetch: () => apiGet<StaffAssignmentListResponseDto>(`/staff/${seg(staffId ?? '')}/assignments`, undefined, quiet),
    ready: !!staffId, canRead,
  })
}

export function useStaffAttendance(schoolId: Id, { from, to }: { from: string; to: string }, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: staffKindKeys.attendance(schoolId, from, to),
    fetch: () => apiGet<StaffAttendanceRangeResponseDto>(`/schools/${seg(schoolId ?? '')}/staff-attendance`, { from, to }, quiet),
    ready: !!schoolId, canRead,
  })
}

export function useAddStaff() {
  return useKindWrite((body: CreateStaffDto) => apiPost<StaffResponseDto>('/staff', body, quiet), touched)
}

/** Adds a staff member and gives them a login in one write. */
export function useAddStaffWithLogin() {
  return useKindWrite((body: CreateStaffWithUserDto) => apiPost<unknown>('/staff/with-user', body, quiet), touched)
}

type StaffRef = { staffId: string }

export function useSaveStaff() {
  return useKindWrite(({ staffId, ...body }: UpdateStaffDto & StaffRef) => apiPatch<StaffResponseDto>(`/staff/${seg(staffId)}`, body, quiet), touched)
}

export function useGiveStaffLogin() {
  return useKindWrite(({ staffId, ...body }: CreateStaffAccountDto & StaffRef) => apiPost<StaffAccountResultDto>(`/staff/${seg(staffId)}/account`, body, quiet), touched)
}

export function useSaveStaffAttendance(schoolId: Id) {
  return useKindWrite(({ date, ...body }: MarkStaffAttendanceDto & { date: string }) => apiPut<StaffAttendanceDayDto>(`/schools/${seg(schoolId ?? '')}/staff-attendance/${seg(date)}`, body, quiet), touched)
}
