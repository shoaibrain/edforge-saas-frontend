/**
 * acadSectionStaffWrite (ADR-05): staff on a classroom may record and edit its
 * marks although their role lacks the grades permission. The server decides
 * on every write from the classroom's staff today and refuses with
 * GRADE_OTHER_SECTION or SECTION_STUDENT_NOT_ENROLLED; this only decides what
 * to offer. It follows the school's switch alone, for any school: while it is off
 * nobody is on staff here, and the signed-in person's staff link is not read.
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { getOwnStaffId } from '../services/staff.service'
import { teachesHere, type ClassroomRow } from '../lib/school/classrooms'
import { staffKeys } from './useStaff'

export type ClassroomStaff = Pick<ClassroomRow, 'teacherId' | 'coTeacherIds'>

type ClassroomStaffCheck = ((classroom: ClassroomStaff) => boolean) & {
  /** The person's staff record is still being read, or its read failed: "not on staff" is not yet known. */
  pending?: boolean
  failed?: boolean
  retry?: () => void
}

/** Whether the signed-in person is on a classroom's staff, for the writes the switch grants. */
export function useClassroomStaffWrite(): ClassroomStaffCheck {
  const on = useFeature('acadSectionStaffWrite')
  const userId = useContext(ABACContext)?.user?.id
  const own = useQuery({
    queryKey: staffKeys.own(userId ?? ''),
    queryFn: () => getOwnStaffId(userId!),
    enabled: on && !!userId,
    staleTime: Infinity,
    retry: false,
  })
  const staffId = on ? own.data ?? null : null
  const pending = on && !!userId && own.isPending
  const failed = on && own.isError
  const retry = own.refetch
  return useMemo(
    () => Object.assign((classroom: ClassroomStaff) => !!staffId && teachesHere(classroom, staffId), { pending, failed, retry: () => void retry() }),
    [staffId, pending, failed, retry],
  )
}
