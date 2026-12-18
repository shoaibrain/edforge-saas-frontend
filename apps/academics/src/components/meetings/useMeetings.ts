/**
 * Data for the parent-teacher meeting screens (acadPtm). Who may do what
 * mirrors the server (ptm.service): leaders and the office ("managers") set up
 * days and open times for anyone; a teacher opens and records their own.
 */
import { useContext, useMemo } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import {
  createMeetingDay,
  getMeetingDay,
  listMeetingDays,
  listMeetingSlots,
  openMeetingSlots,
  ptmKeys,
  updateMeetingDay,
  updateMeetingSlot,
  type MeetingSlot,
} from '@edforge/api-client/school-life'
import type { CreatePtmDto, CreatePtmSlotsDto, PtmSlotListDto, UpdatePtmDto, UpdatePtmSlotDto } from '@aibrains/shared-types'
import { LEADER_ROLES, MANAGER_ROLES } from './meetings-model'
import { ENDED_EMPLOYMENT, flattenStaffData, getStaffDisplayName, useSchoolStaff } from '../../hooks/useStaff'
import { studentKeys } from '../../hooks/useStudents'
import { getStudent } from '../../services/academics.service'

export interface MeetingRole {
  userId: string | null
  /** Leaders and the office: set up days, see every room, open and record for anyone. */
  manager: boolean
  leader: boolean
  /** Anyone on staff with a teaching role at the school. */
  teacher: boolean
}

export function useMeetingRole(schoolId: string): MeetingRole {
  const abac = useContext(ABACContext)
  const user = abac?.user
  if (!user) return { userId: null, manager: false, leader: false, teacher: false }
  const roles = [user.assignments?.[schoolId], ...(user.schoolRoles?.[schoolId] ?? [])].filter((r): r is NonNullable<typeof r> => !!r) as string[]
  const admin = user.globalRole === 'TenantAdmin'
  return {
    userId: user.id ?? null,
    manager: admin || roles.some((r) => MANAGER_ROLES.has(r)),
    leader: admin || roles.some((r) => LEADER_ROLES.has(r)),
    teacher: roles.includes('Teacher'),
  }
}

export function useMeetingsOn(): boolean {
  return useFeature('acadPtm')
}

export function useMeetingDays(schoolId: string, enabled = true) {
  return useQuery({
    queryKey: ptmKeys.list(schoolId),
    queryFn: () => listMeetingDays(schoolId, undefined, 'Staff'),
    enabled: enabled && !!schoolId,
    staleTime: 30_000,
  })
}

export function useMeetingDay(schoolId: string, ptmId: string | null) {
  return useQuery({
    queryKey: ptmKeys.day(schoolId, ptmId ?? ''),
    queryFn: () => getMeetingDay(schoolId, ptmId as string, 'Staff'),
    enabled: !!schoolId && !!ptmId,
    staleTime: 15_000,
  })
}

/** Every time on the day for managers; only the teacher's own for a teacher. */
export function useMeetingSlots(schoolId: string, ptmId: string | null, teacherUserId?: string) {
  return useQuery({
    queryKey: ptmKeys.slots(schoolId, ptmId ?? '', teacherUserId),
    queryFn: () => listMeetingSlots(schoolId, ptmId as string, teacherUserId, 'Staff'),
    enabled: !!schoolId && !!ptmId,
    staleTime: 15_000,
    refetchInterval: 60_000,
  })
}

export function useCreateMeetingDay(schoolId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreatePtmDto) => createMeetingDay(schoolId, body),
    onSuccess: (day) => {
      qc.setQueryData(ptmKeys.day(schoolId, day.ptmId), day)
      void qc.invalidateQueries({ queryKey: ptmKeys.list(schoolId) })
    },
  })
}

export function useUpdateMeetingDay(schoolId: string, ptmId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdatePtmDto) => updateMeetingDay(schoolId, ptmId, body),
    onSuccess: (day) => {
      qc.setQueryData(ptmKeys.day(schoolId, ptmId), day)
      void qc.invalidateQueries({ queryKey: ptmKeys.list(schoolId) })
    },
    onError: () => void qc.invalidateQueries({ queryKey: ptmKeys.day(schoolId, ptmId) }),
  })
}

export function useOpenMeetingSlots(schoolId: string, ptmId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CreatePtmSlotsDto) => openMeetingSlots(schoolId, ptmId, body),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['ptm', 'slots', schoolId, ptmId] }),
  })
}

/** Records an outcome or minutes; the answer replaces the time in every cached list at once. */
export function useUpdateMeetingSlot(schoolId: string, ptmId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ slotId, body }: { slotId: string; body: UpdatePtmSlotDto }) => updateMeetingSlot(schoolId, ptmId, slotId, body),
    onSuccess: (slot) => {
      qc.setQueriesData<PtmSlotListDto>({ queryKey: ['ptm', 'slots', schoolId, ptmId] }, (old) =>
        old ? { ...old, items: old.items.map((s: MeetingSlot) => (s.slotId === slot.slotId ? slot : s)) } : old,
      )
    },
    onError: () => void qc.invalidateQueries({ queryKey: ['ptm', 'slots', schoolId, ptmId] }),
  })
}

export interface TeacherFace {
  userId: string
  name: string
  first: string
  staffId: string | null
  photoUrl: string | null
}

export interface ChildFace {
  studentId: string
  name: string
  first: string
  grade: string | null
}

/** Staff with a sign-in at the school, by user id: the columns' faces and the teacher picker. */
export function useTeacherFaces(schoolId: string): { byUser: Map<string, TeacherFace>; teachers: TeacherFace[]; loading: boolean } {
  const staff = useSchoolStaff(schoolId)
  return useMemo(() => {
    const byUser = new Map<string, TeacherFace>()
    const teachers: TeacherFace[] = []
    for (const s of flattenStaffData(staff.data)) {
      if (!s.userId || ENDED_EMPLOYMENT.has(s.employmentStatus ?? '')) continue
      const face = { userId: s.userId, name: getStaffDisplayName(s), first: s.firstName || getStaffDisplayName(s), staffId: s.staffId, photoUrl: s.photoUrl ?? null }
      byUser.set(s.userId, face)
      if (s.role === 'teacher') teachers.push(face)
    }
    teachers.sort((a, b) => a.name.localeCompare(b.name))
    return { byUser, teachers, loading: staff.isLoading }
  }, [staff.data, staff.isLoading])
}

/** The booked children, read once each and kept for the session. */
export function useChildFaces(schoolId: string, studentIds: readonly string[]): Map<string, ChildFace> {
  const ids = useMemo(() => [...new Set(studentIds)].sort(), [studentIds])
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: studentKeys.detail(id),
      queryFn: () => getStudent(id, schoolId),
      staleTime: 10 * 60_000,
      enabled: !!schoolId,
    })),
  })
  return useMemo(() => {
    const map = new Map<string, ChildFace>()
    results.forEach((r, i) => {
      const s = r.data
      if (!s) return
      const first = s.preferredName || s.firstName
      map.set(ids[i], { studentId: ids[i], name: `${first} ${s.lastName}`.trim(), first, grade: s.currentGradeLevel || null })
    })
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, ...results.map((r) => r.dataUpdatedAt)])
}
