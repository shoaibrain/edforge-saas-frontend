/**
 * Which of the class's classrooms the signed-in person teaches. A class page is
 * a teacher's view only for someone who teaches the class: a counselor reads the
 * whole day as the server gives it, and is never told a lesson is theirs.
 */

import { useContext } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { getOwnStaffId } from '../../../services/staff.service'
import { staffKeys } from '../../../hooks/useStaff'
import { teachesHere } from '../../../lib/school/classrooms'

interface Taught {
  id: string
  teacherId: string
  coTeacherIds?: string[]
}

export function useTeachingHere(rows: readonly Taught[], enabled: boolean) {
  const userId = useContext(ABACContext)?.user?.id
  const own = useQuery({
    queryKey: staffKeys.own(userId ?? ''),
    queryFn: () => getOwnStaffId(userId!),
    enabled: enabled && !!userId,
    staleTime: Infinity,
    retry: false,
  })
  const staffId = enabled ? own.data : null
  const ids = staffId ? rows.filter((r) => teachesHere({ teacherId: r.teacherId, coTeacherIds: r.coTeacherIds ?? [] }, staffId)).map((r) => r.id) : []
  return {
    ids,
    /** Not yet known: the person's own staff record is still being read. */
    pending: enabled && !!userId && own.isPending,
    failed: enabled && own.isError,
    retry: () => void own.refetch(),
  }
}
