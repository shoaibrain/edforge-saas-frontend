/**
 * /academics/curriculum/:courseId — the course page (wave-4 plan §5.4). The
 * `acadCourseDetail` rollout flag and the legacy page behind it are gone
 * (S2-10, W1-C1). `?tab` keeps overview | sections | standards.
 */
import { CourseDetailW4Page } from './CourseDetailW4Page'

export function CourseDetailPage() {
  return <CourseDetailW4Page />
}

export default CourseDetailPage
