/**
 * What this person may post to a classroom, as the server allows it: its
 * teachers set homework; leaders and the office post notices.
 */

import { useResourcePermissions } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'

export type PostKind = 'homework' | 'notice'

export function usePostKinds(section: SectionResponseDto): PostKind[] {
  const noticesOn = useFeature('acadNotices')
  const leads = useResourcePermissions('scheduling').create
  const onStaff = useClassroomStaffWrite()
  const kinds: PostKind[] = []
  if (onStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })) kinds.push('homework')
  if (leads && noticesOn) kinds.push('notice')
  return kinds
}
