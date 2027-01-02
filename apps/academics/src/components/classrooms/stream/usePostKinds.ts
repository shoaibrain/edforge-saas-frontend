/**
 * What this person may post to a classroom, as the server allows it: its
 * teachers set homework; leaders and the office post notices, and teachers too
 * where the school lets them write to their own classes' families.
 */

import { useIsTenantAdmin, useResourcePermissions } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'

export type PostKind = 'homework' | 'notice'

export function usePostKinds(section: SectionResponseDto): PostKind[] {
  const noticesOn = useFeature('acadNotices')
  const teachersWrite = useFeature('acadTeacherNotices')
  // The server has no notice permission; scheduling:edit is the one its school leaders hold.
  const leads = useResourcePermissions('scheduling').edit
  const onStaff = useClassroomStaffWrite()
  const admin = useIsTenantAdmin()
  const kinds: PostKind[] = []
  const teaches = onStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  // Homework is the classroom's teachers' and the school admin's.
  if (teaches || admin) kinds.push('homework')
  if (noticesOn && (leads || (teaches && teachersWrite))) kinds.push('notice')
  return kinds
}
