/**
 * Make inactive / Make active for one course (the quick look) or the courses
 * selected in the list: PATCH /courses/:id { isActive }, one per course.
 *
 * Before making one course inactive the dialog reads what uses it
 * (GET /courses/:id/impact): the server refuses while any active classroom
 * does (COURSE_HAS_ACTIVE_SECTIONS), so the confirm stays off and says why.
 * For several courses it reads this year's use. Every refusal is worded per
 * course; nothing is archived.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, InlineAlert, Modal, ModalFooter, isVersionConflict } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { useSetCoursesActive } from '../../../hooks/useCourses'
import { useCourseImpact } from '../../../hooks/useCourseRules'
import { courseRefusalText } from '../../../lib/course-rule-messages'
import type { CourseUsage } from './useCurriculumData'
import { offeredText, type Translate } from './labels'

export interface CourseStatusTarget {
  courses: CourseResponseDto[]
  isActive: boolean
}

interface Failure {
  courseId: string
  name: string
  reason: string
}

const MAX_NAMED = 5

export function CourseStatusDialog({
  target,
  schoolId,
  usageOf,
  t,
  onClose,
  onDone,
}: {
  target: CourseStatusTarget
  schoolId: string
  usageOf: (courseId: string) => CourseUsage | undefined | null
  t: Translate
  onClose: () => void
  onDone: (courseIds: string[]) => void
}) {
  const { courses, isActive } = target
  const single = courses.length === 1 ? courses[0] : null
  const k = (key: string, values?: Record<string, unknown>) => t(`school.curriculum.activation.${key}`, values)
  const mode = isActive ? 'activate' : 'deactivate'
  const setActive = useSetCoursesActive()
  const impact = useCourseImpact(single?.courseId ?? '', schoolId, !!single && !isActive)
  const [failures, setFailures] = useState<Failure[]>([])

  const blocked = !isActive && !!single && (impact.data?.activeSectionCount ?? 0) > 0
  const usageKnown = courses.every((c) => usageOf(c.courseId) !== null)
  const taught = courses.filter((c) => (usageOf(c.courseId)?.classrooms ?? 0) > 0)

  const reasonFor = (err: unknown) =>
    courseRefusalText(err, t) ?? (isVersionConflict(err) ? k('changed') : readApiError(err).message)

  const confirm = async () => {
    const result = await setActive.mutateAsync({ schoolId, courseIds: courses.map((c) => c.courseId), isActive })
    const names = new Map(courses.map((c) => [c.courseId, c.courseName]))
    if (result.done.length > 0) {
      onDone(result.done)
      toast.success(
        result.done.length === 1
          ? k(`${mode}.doneOne`, { name: names.get(result.done[0]) })
          : k(`${mode}.doneMany`, { count: result.done.length }),
      )
    }
    if (result.failed.length === 0) {
      onClose()
      return
    }
    setFailures(result.failed.map((f) => ({ courseId: f.courseId, name: names.get(f.courseId) ?? '', reason: reasonFor(f.error) })))
  }

  const title = single ? k(`${mode}.titleOne`, { name: single.courseName }) : k(`${mode}.titleMany`, { count: courses.length })

  return (
    <Modal open onClose={onClose} title={title} description={k(`${mode}.body`)} size="md">
      <div className="flex flex-col gap-3">
        {failures.length > 0 ? (
          <InlineAlert variant="danger" title={k('failed', { count: failures.length })}>
            <ul className="mt-1 flex flex-col gap-1">
              {failures.map((f) => (
                <li key={f.courseId}>
                  <b className="font-semibold">{f.name}</b>: {f.reason}
                </li>
              ))}
            </ul>
          </InlineAlert>
        ) : isActive ? null : single ? (
          <SingleImpact
            loading={impact.isPending}
            failed={impact.isError}
            data={impact.data}
            usage={usageOf(single.courseId)}
            k={k}
            t={t}
          />
        ) : !usageKnown ? (
          <InlineAlert variant="info">{k('useUnknown')}</InlineAlert>
        ) : taught.length > 0 ? (
          <InlineAlert variant="warning" title={k('taughtTitle', { count: taught.length })}>
            {k('taughtBody', {
              names: taught.slice(0, MAX_NAMED).map((c) => c.courseName).join(', ') + (taught.length > MAX_NAMED ? ` +${taught.length - MAX_NAMED}` : ''),
            })}
          </InlineAlert>
        ) : (
          <InlineAlert variant="info">{k('notTaught')}</InlineAlert>
        )}
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {failures.length > 0 ? k('close') : k('cancel')}
        </Button>
        {failures.length === 0 && (
          <Button
            type="button"
            variant={isActive ? 'primary' : 'danger'}
            onClick={confirm}
            isLoading={setActive.isPending}
            disabled={setActive.isPending || blocked || (!isActive && !!single && impact.isPending)}
          >
            {k(`${mode}.confirm`)}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}

function SingleImpact({
  loading,
  failed,
  data,
  usage,
  k,
  t,
}: {
  loading: boolean
  failed: boolean
  data: { activeSectionCount: number; timetableSlots: number; examCount: number } | undefined
  usage: CourseUsage | undefined | null
  k: Translate
  t: Translate
}) {
  if (loading) return <p className="text-sm text-[rgb(var(--text-secondary))]">{k('impactLoading')}</p>
  if (failed || !data) return <InlineAlert variant="warning">{k('impactFailed')}</InlineAlert>
  const classrooms = k('classrooms', { count: data.activeSectionCount })
  const exams = k('exams', { count: data.examCount })
  return (
    <>
      {data.activeSectionCount > 0 ? (
        <InlineAlert variant="danger" title={k('blockedTitle', { classrooms })}>
          {k('blockedBody', { slots: data.timetableSlots })}
        </InlineAlert>
      ) : (
        <InlineAlert variant="info">{data.examCount > 0 ? k('inExams', { exams }) : k('unused')}</InlineAlert>
      )}
      <p className="text-sm text-[rgb(var(--text-secondary))]">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.curriculum.key.thisYear')}:</span> {offeredText(usage, t)}
      </p>
    </>
  )
}
