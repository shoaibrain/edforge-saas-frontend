/**
 * Leave, for staff and for students. A staff request is decided by a leader;
 * a student's by a leader or the class teacher. A person asks for and cancels
 * their own while the school's `acadStaffSelfLeave` switch is on.
 */
import type {
  ApproveLeaveDto,
  CancelLeaveDto,
  CreateLeaveRequestDto,
  CreateStudentLeaveDto,
  LeaveListResponseDto,
  LeaveRequestResponseDto,
  LeaveStatus,
  RejectLeaveDto,
  SchoolLeaveInvolvingMeResponse,
  SchoolLeaveListResponse,
  StaffSummaryDto,
  UpdateStudentLeaveDto,
} from '@aibrains/shared-types'
import { useMemo } from 'react'
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { RoleContext } from '../../index'
import { apiGet, apiPatch, apiPost } from '../../index'
import { retryTransient } from '../../errors'
import { askStudentLeave, decideStudentLeave, listLeaveQueue, listStudentLeave, studentLeaveKeys, type StudentLeaveQueueQuery } from '../../school-life/student-leave'
import { metaFor, seg, useKindRead, useKindWrite, type Access, type Id } from './read'
import { timetableKeys } from './timetable'
import { countKeys } from '../useCounts'

const quiet = metaFor()
export interface LeaveRange {
  from: string
  to: string
  status?: LeaveStatus
}

export const leaveKeys = {
  school: (schoolId: Id, { from, to, status }: LeaveRange) => ['staff', 'school-leave', schoolId, from, to, status ?? 'any'] as const,
  mine: (schoolId: Id, { from, to }: LeaveRange) => ['staff', 'school-leave', schoolId, from, to, 'involving-me'] as const,
  person: (staffId: Id) => ['staff', 'leave', staffId, 'page'] as const,
  record: (staffId: Id, leaveId: Id) => ['staff', 'leave', staffId, 'request', leaveId] as const,
}

const staffTouched = [['staff', 'school-leave'], ['staff', 'leave'], ['staff', 'summary'], ['approvals-inbox'], timetableKeys.all]
const studentTouched = [studentLeaveKeys.all, ['approvals-inbox']]

const readSchoolLeave = (schoolId: Id, { from, to, status }: LeaveRange) =>
  apiGet<SchoolLeaveListResponse>(`/schools/${seg(schoolId ?? '')}/leave`, { from, to, ...(status ? { status } : {}) }, quiet)

/** Staff leave across the school between two days. `truncated` means there is more than the server returned. */
export function useStaffLeave(schoolId: Id, range: LeaveRange, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: leaveKeys.school(schoolId, range),
    fetch: () => readSchoolLeave(schoolId, range),
    ready: !!schoolId, canRead,
  })
}

/** The requests a leader's Today lists as waiting: pending, from today on. */
export const waitingLeaveRange = (today: string): LeaveRange => ({
  from: today,
  to: new Date(Date.parse(`${today}T00:00:00Z`) + 90 * 86_400_000).toISOString().slice(0, 10),
  status: 'pending',
})

/**
 * A leader's Today needs who is away today and what waits from today on. One
 * unfiltered read of those 90 days holds both. When the server cut it short the
 * two filtered reads are asked instead: a part list would count wrong.
 */
export function useLeaveForToday(schoolId: Id, today: string, { canRead = true }: Access = {}) {
  const waitingRange = waitingLeaveRange(today)
  const all = useStaffLeave(schoolId, { from: waitingRange.from, to: waitingRange.to }, { canRead })
  const cut = all.data?.truncated === true
  const awayAlone = useStaffLeave(schoolId, { from: today, to: today, status: 'approved' }, { canRead: canRead && cut })
  const waitingAlone = useStaffLeave(schoolId, waitingRange, { canRead: canRead && cut })
  return useMemo(() => {
    if (cut) return { away: awayAlone, waiting: waitingAlone }
    const only = (keep: (leave: SchoolLeaveListResponse['items'][number]) => boolean) =>
      ({ ...all, data: all.data && { ...all.data, items: all.data.items.filter(keep) } })
    return {
      away: only((l) => l.status === 'approved' && l.startDate.slice(0, 10) <= today && l.endDate.slice(0, 10) >= today),
      waiting: only((l) => l.status === 'pending'),
    }
  }, [cut, all, awayAlone, waitingAlone, today])
}

/** A read some page already made, asked again only once a write makes it stale. */
function useHeld<T>(queryKey: QueryKey, queryFn: () => Promise<T>, canRead: boolean): T | undefined {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey, queryFn, enabled: canRead && client.getQueryData(queryKey) !== undefined, staleTime: Infinity, gcTime: Infinity })
  return canRead ? data : undefined
}

/**
 * How many of those wait, for the figure in the frame, which every page draws.
 * The staff summary is read under the key a leader's Today reads it with, so
 * Today asks nothing more. Where the summary has no count, it comes from a list
 * a page has read. A decision makes both stale, so the figure follows it.
 */
export function useStaffLeaveWaiting(schoolId: Id, today: string, { canRead = true }: Access = {}): number | undefined {
  const range = waitingLeaveRange(today)
  const may = canRead && !!schoolId
  const summary = useQuery({
    queryKey: countKeys.staffSummary(schoolId),
    queryFn: () => apiGet<StaffSummaryDto>('/staff/summary', { schoolId }, quiet),
    enabled: may,
    staleTime: 5 * 60 * 1000,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    retry: retryTransient(2),
  })
  const list = useHeld(leaveKeys.school(schoolId, range), () => readSchoolLeave(schoolId, range), may)
  const unfiltered = { from: range.from, to: range.to }
  const all = useHeld(leaveKeys.school(schoolId, unfiltered), () => readSchoolLeave(schoolId, unfiltered), may)
  if (!may) return undefined
  const rows = list ?? (all?.truncated ? undefined : all)
  // A failed read claims no figure, not even the last one it had: a list a page has read still counts.
  const counted = summary.isError ? undefined : summary.data?.leaveWaiting
  return counted ?? rows?.items.filter((leave) => leave.status === 'pending').length
}

/** Leave the signed-in person takes or covers. No reasons, for any staff member. */
export function useLeaveInvolvingMe(schoolId: Id, range: LeaveRange, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: leaveKeys.mine(schoolId, range),
    fetch: () => apiGet<SchoolLeaveInvolvingMeResponse>(`/schools/${seg(schoolId ?? '')}/leave`, { from: range.from, to: range.to, involving: 'me' }, quiet),
    ready: !!schoolId, canRead,
  })
}

/** One staff member's requests, every page. A person reads their own; the school's leaders read anyone's. */
export function useStaffMemberLeave(staffId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: leaveKeys.person(staffId),
    fetch: async () => {
      const items: LeaveRequestResponseDto[] = []
      let cursor: string | undefined
      do {
        const page = await apiGet<LeaveListResponseDto>(`/staff/${seg(staffId ?? '')}/leave`, { limit: 100, ...(cursor ? { cursor } : {}) }, quiet)
        items.push(...(page.items ?? []))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return items
    },
    ready: !!staffId, canRead,
  })
}

export function useStaffLeaveRequest(staffId: Id, leaveId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: leaveKeys.record(staffId, leaveId),
    fetch: () => apiGet<LeaveRequestResponseDto>(`/staff/${seg(staffId ?? '')}/leave/${seg(leaveId ?? '')}`, undefined, quiet),
    ready: !!staffId && !!leaveId, canRead,
  })
}

type StaffLeaveRef = { staffId: string; leaveId: string }
const leavePath = ({ staffId, leaveId }: StaffLeaveRef, action: 'approve' | 'reject' | 'cancel') => `/staff/${seg(staffId)}/leave/${seg(leaveId)}/${action}`

/** The office records leave for a staff member, or a person asks for their own. It starts out waiting for a decision. */
export function useRecordStaffLeave() {
  return useKindWrite(({ staffId, ...body }: CreateLeaveRequestDto & { staffId: string }) => apiPost<LeaveRequestResponseDto>(`/staff/${seg(staffId)}/leave`, body, quiet), staffTouched)
}

export function useApproveStaffLeave() {
  return useKindWrite(({ staffId, leaveId, ...body }: ApproveLeaveDto & StaffLeaveRef) => apiPatch<LeaveRequestResponseDto>(leavePath({ staffId, leaveId }, 'approve'), body, quiet), staffTouched)
}

export function useDeclineStaffLeave() {
  return useKindWrite(({ staffId, leaveId, ...body }: RejectLeaveDto & StaffLeaveRef) => apiPatch<LeaveRequestResponseDto>(leavePath({ staffId, leaveId }, 'reject'), body, quiet), staffTouched)
}

export function useCancelStaffLeave() {
  return useKindWrite(({ staffId, leaveId, ...body }: CancelLeaveDto & StaffLeaveRef) => apiPatch<LeaveRequestResponseDto>(leavePath({ staffId, leaveId }, 'cancel'), body, quiet), staffTouched)
}

// ── Students ────────────────────────────────────────────────────────────────

/** Student leave for the school: a leader sees all, a class teacher their class. */
export function useStudentLeaveQueue(schoolId: Id, query: Omit<StudentLeaveQueueQuery, 'schoolId'> = {}, { canRead }: Access = {}) {
  const q = { ...query, schoolId: schoolId ?? '' }
  return useKindRead({ queryKey: studentLeaveKeys.queue(q), fetch: () => listLeaveQueue(q), ready: !!schoolId, feature: 'acadStudentLeave', canRead })
}

export interface StudentLeaveToday {
  loading: boolean
  /** False when the requests couldn't all be read, so "no word from home" can't be said. */
  certain: boolean
  /** Who has leave today. */
  by: ReadonlyMap<string, LeaveWord>
}

/** A request that covers today: approved, or asked and still waiting, with its reason and when. */
export interface LeaveWord {
  state: 'asked' | 'approved'
  reason?: string
  /** When it was approved, or asked. */
  at?: string
}

/** Today's student leave, for the lists that would otherwise say home sent no word. */
export function useStudentLeaveToday(schoolId: Id, today: string, { canRead = true }: Access = {}): StudentLeaveToday {
  const read = useStudentLeaveQueue(schoolId, { from: today, to: today }, { canRead })
  return useMemo(() => {
    const by = new Map<string, LeaveWord>()
    for (const l of read.data?.items ?? []) {
      if (l.status !== 'approved' && l.status !== 'pending') continue
      // An approved request speaks over one still waiting.
      if (l.status === 'pending' && by.has(l.studentId)) continue
      const approved = l.status === 'approved'
      by.set(l.studentId, { state: approved ? 'approved' : 'asked', reason: l.reason?.trim() || undefined, at: approved ? l.decidedAt : l.requestedAt })
    }
    // Off means the school takes no leave requests, so there are none to miss.
    const certain = read.state === 'off' || (read.state === 'ready' && !read.data?.partial)
    return { loading: canRead && read.state === 'loading', certain, by }
  }, [read.state, read.data, canRead])
}

export function useStudentLeave(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: [...studentLeaveKeys.forStudent(schoolId ?? '', studentId ?? ''), role ?? null],
    fetch: () => listStudentLeave(schoolId ?? '', studentId ?? '', role),
    ready: !!schoolId && !!studentId, feature: 'acadStudentLeave', canRead,
  })
}

export function useAskStudentLeave(schoolId: Id, studentId: Id, role?: RoleContext) {
  return useKindWrite((body: CreateStudentLeaveDto) => askStudentLeave(schoolId ?? '', studentId ?? '', body, role), studentTouched)
}

/** Approve, decline or cancel; `version` is the request's as it was read. */
export function useDecideStudentLeave(schoolId: Id, role?: RoleContext) {
  return useKindWrite(
    ({ studentId, leaveId, ...body }: UpdateStudentLeaveDto & { studentId: string; leaveId: string }) => decideStudentLeave(schoolId ?? '', studentId, leaveId, body, role),
    studentTouched,
  )
}
