/**
 * /academics/curriculum/:courseId — the course page (wave-4 plan §5.4). The
 * `acadCourseDetail` rollout flag and the legacy page behind it are gone
 * (S2-10, W1-C1). `?tab` keeps overview | sections | standards.
 */
import { usePermission } from '@edforge/abac'
import { ScreenNoAccess } from '../../components/common/ScreenNoAccess'
import { useActiveSchoolId } from '../../stores/app.store'
import { CourseDetailW4Page } from './CourseDetailW4Page'

export function CourseDetailPage() {
  const canView = usePermission('view', 'courses', useActiveSchoolId() || undefined)
  if (!canView) return <ScreenNoAccess screen="curriculum" />
  return <CourseDetailW4Page />
}
