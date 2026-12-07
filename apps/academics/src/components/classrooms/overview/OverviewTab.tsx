/**
 * OverviewTab — the classroom's Overview (/classrooms/:id) at 768 px and up
 * (P-5 `classroom`, S11-01): the same band as the phone's pushed screen
 * (ClassroomBand), in place of the Today card, the glance tiles and the
 * recent classwork list. Each column links to the tab that does the work.
 */
import { useNavigate } from '@tanstack/react-router'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { offersEnterMarks } from '../../../lib/classroom-glance'
import { ClassroomBand } from '../classroom-page/ClassroomBand'
import { useClassroomGlance } from '../classroom-page/useClassroomGlance'

export function OverviewTab({ section, closed = false }: { section: SectionResponseDto; closed?: boolean }) {
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || section.schoolId
  const glance = useClassroomGlance(section, schoolId)
  const grades = useResourcePermissions('grades')
  const canTake = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  const canMark = offersEnterMarks({
    canEnter: grades.create || onStaff,
    closed,
    termId: glance.term?.id ?? null,
    allFinal: glance.marks ? glance.marks.allFinal : true,
    courseId: section.courseId,
    teacherId: section.primaryTeacherId,
  })
  return (
    <ClassroomBand
      section={section}
      schoolId={schoolId}
      glance={glance}
      go={(search) => void navigate({ search: search as never })}
      canTake={canTake && !closed}
      canMark={canMark}
    />
  )
}
