/**
 * Parent-teacher meetings: the day the school sets, each teacher's times on
 * it, and who has booked. One day is one meeting, so a school that meets over
 * two afternoons has two.
 */
import type { PtmListDto, PtmSlotListDto, PtmSlotResponseDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../index'
import { given, metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

const BASE = '/academics/ptm'

export const meetingKeys = {
  days: (schoolId: Id, from?: string, role?: string) => ['meetings', schoolId, 'days', from ?? null, role ?? null] as const,
  times: (schoolId: Id, meetingId: Id, teacherUserId: Id, role?: string) => ['meetings', schoolId, 'times', meetingId, teacherUserId ?? null, role ?? null] as const,
}

const touched = (schoolId: Id) => [['meetings', schoolId]]

/** Meeting days on or after `from`, soonest first. A family gets only the days meant for a child of theirs. */
export function useMeetingDays(schoolId: Id, from?: string, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: meetingKeys.days(schoolId, from, role),
    fetch: () => apiGet<PtmListDto>(BASE, given({ schoolId, from }), metaFor(role)),
    ready: !!schoolId, feature: 'acadPtm', canRead,
  })
}

/**
 * The times on one day, a teacher's when `teacherUserId` is given and everyone's when it is left out. A
 * `teacherUserId` not known yet waits. A family sees that a time is taken, and which child has it only for their own.
 */
export function useMeetingTimes(schoolId: Id, meetingId: Id, { canRead, role, ...who }: Access & { teacherUserId?: Id } = {}) {
  const { teacherUserId } = who
  const known = !('teacherUserId' in who) || !!teacherUserId
  return useKindRead({
    queryKey: meetingKeys.times(schoolId, meetingId, known ? teacherUserId : 'not-known', role),
    fetch: () => apiGet<PtmSlotListDto>(`${BASE}/${seg(meetingId ?? '')}/slots`, given({ schoolId, teacherUserId }), metaFor(role)),
    ready: !!schoolId && !!meetingId && known, feature: 'acadPtm', canRead,
  })
}

/** How many of these students have a time booked: "14 of 17 families booked" for a class. */
export function studentsBooked(times: readonly PtmSlotResponseDto[], studentIds: Iterable<string>): number {
  const booked = new Set(times.map((t) => t.bookedStudentId))
  return [...new Set(studentIds)].filter((id) => booked.has(id)).length
}

const timePath = (meetingId: string, slotId: string, step: 'book' | 'cancel') => `${BASE}/${seg(meetingId)}/slots/${seg(slotId)}/${step}`

/** A guardian books for their child, or the office for any student: one time with each teacher. Someone may take it first (`PTM_SLOT_TAKEN`). */
export function useBookMeetingTime(schoolId: string, meetingId: string, { role }: Pick<Access, 'role'> = {}) {
  return useKindWrite(
    ({ slotId, studentId }: { slotId: string; studentId: string }) => apiPost<PtmSlotResponseDto>(withSchool(timePath(meetingId, slotId, 'book'), schoolId), { studentId }, metaFor(role)),
    touched(schoolId),
  )
}

/** Gives a booked time back: the family, its teacher or the office. */
export function useCancelMeetingTime(schoolId: string, meetingId: string, { role }: Pick<Access, 'role'> = {}) {
  return useKindWrite((slotId: string) => apiPost<PtmSlotResponseDto>(withSchool(timePath(meetingId, slotId, 'cancel'), schoolId), undefined, metaFor(role)), touched(schoolId))
}
