/**
 * Edit course — /curriculum/:courseId/edit. Replaces the course drawer's edit mode.
 */
import { useParams } from '@tanstack/react-router'
import { EmptyState, LoadingState } from '@edforge/ui'
import { useCourse } from '../../hooks/useCourses'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAcademicsI18n } from '../../lib/i18n'
import { CourseFormPage } from '../../components/curriculum/course-page/CourseFormPage'

export function CourseEditPage() {
  const { courseId } = useParams({ strict: false }) as { courseId: string }
  const schoolId = useActiveSchoolId() || ''
  const { t } = useAcademicsI18n()
  const { data: course, isLoading, isError } = useCourse({ courseId, schoolId })

  if (isLoading) return <LoadingState className="py-24" label={t('curriculumModule.coursePage.loading')} />
  if (isError || !course) {
    return <EmptyState className="py-24" title={t('curriculumModule.coursePage.notFound')} />
  }
  // Keyed by course so a different course starts a fresh form.
  return <CourseFormPage key={course.courseId} mode="edit" course={course} />
}
