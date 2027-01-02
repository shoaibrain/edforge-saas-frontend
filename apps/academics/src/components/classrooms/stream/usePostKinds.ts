/**
 * What this person may post to a classroom, as the server allows it. Homework:
 * the classroom's staff and the organization admin. A notice: those whose
 * session holds the server's scheduling:edit, and a teacher of the classroom
 * where the school lets teachers write to their own classes' families. The
 * server has no notice permission of its own; scheduling:edit is the one its
 * school leaders hold and its teachers do not.
 */

import { useIsTenantAdmin, useResourcePermissions } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'

export type PostKind = 'homework' | 'notice'

export function usePostAccess(section: SectionResponseDto) {
  const noticesOn = useFeature('acadNotices')
  const teachersWrite = useFeature('acadTeacherNotices')
  const leads = useResourcePermissions('scheduling').edit
  const admin = useIsTenantAdmin()
  const onStaff = useClassroomStaffWrite()
  const teaches = onStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  const kinds: PostKind[] = []
  if (teaches || admin) kinds.push('homework')
  if (noticesOn && (leads || (teaches && teachersWrite))) kinds.push('notice')
  // Until the person's own staff record answers, "no post" is not yet known.
  const unknown = kinds.length === 0
  return {
    kinds,
    onStaff,
    admin,
    /** Writes as one of the classroom's teachers, not as someone who runs the school. */
    asTeacher: teaches && !admin && !leads,
    pending: unknown && !!onStaff.pending,
    failed: unknown && !!onStaff.failed,
    retry: () => onStaff.retry?.(),
  }
}

export function usePostKinds(section: SectionResponseDto): PostKind[] {
  return usePostAccess(section).kinds
}
