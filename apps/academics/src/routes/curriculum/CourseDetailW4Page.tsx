/**
 * Course details, wave 4 (plan §5.4). Route trace: shell academicsRoute →
 * academics courseDetailRoute (/curriculum/$courseId) → $courseId.tsx switch
 * → this page → CourseDetailView.
 */
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { EmptyState, LoadingState } from '@edforge/ui'
import { useCourse, useUpdateCourse } from '../../hooks/useCourses'
import { useActiveSchoolId } from '../../stores/app.store'
import { CourseDetailView } from '../../components/curriculum/course-detail/CourseDetailView'
import { useAcademicsI18n } from '../../lib/i18n'

type Tab = 'overview' | 'sections' | 'standards'

export function CourseDetailW4Page() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const { courseId } = useParams({ strict: false }) as { courseId: string }
  const { tab } = useSearch({ strict: false }) as { tab?: Tab }
  const schoolId = useActiveSchoolId() || ''
  const course = useCourse({ courseId, schoolId, enabled: !!schoolId })
  const update = useUpdateCourse()
  if (course.isLoading) return <LoadingState className="py-24" label={t('curriculumModule.coursePage.loading')} />
  if (course.isError || !course.data) return <EmptyState className="py-24" title={t('curriculumModule.courseDetail.notFoundTitle')} description={t('curriculumModule.courseDetail.notFoundDescription')} />
  const c = course.data
  return (
    <CourseDetailView
      course={c}
      schoolId={schoolId}
      tab={tab ?? 'overview'}
      onTab={(next) => navigate({ to: '/curriculum/$courseId', params: { courseId }, search: { tab: next === 'overview' ? undefined : next }, replace: true })}
      onToggleActive={() => update.mutate({ courseId: c.courseId, schoolId, data: { isActive: !c.isActive } })}
    />
  )
}

export default CourseDetailW4Page
