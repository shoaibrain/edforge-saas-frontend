/**
 * /academics/curriculum/:courseId — route-level switch (wave-4 plan §10): the
 * new course page while `acadCourseDetail` is on, the legacy page unchanged
 * while it is off. `?tab` keeps overview | sections | standards.
 */
import { useAcadFlag } from '@edforge/abac'
import { CourseDetailPage as LegacyCourseDetailPage } from './legacy/CourseDetailPage'
import { CourseDetailW4Page } from './CourseDetailW4Page'

export function CourseDetailPage() {
  return useAcadFlag('acadCourseDetail') ? <CourseDetailW4Page /> : <LegacyCourseDetailPage />
}

export default CourseDetailPage
