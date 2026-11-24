/**
 * Archive or unarchive one course from its quick look, behind acadCourseArchive:
 * PATCH /courses/:id { archived }. Before archiving, the dialog reads what uses
 * the course (GET /courses/:id/impact): the server refuses while an active
 * classroom does (COURSE_HAS_ACTIVE_SECTIONS), so the confirm stays off and
 * says why. Unarchive puts the course back in the list.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, InlineAlert, Modal, ModalFooter, isVersionConflict } from '@edforge/ui'
import { readApiError } from '@edforge/api-client/errors'
import { useSetCourseArchived } from '../../../hooks/useCourses'
import { useCourseImpact } from '../../../hooks/useCourseRules'
import { courseRefusalText } from '../../../lib/course-rule-messages'
import type { CourseWave1 } from '../../../types/wave1'
import type { Translate } from './labels'

export function CourseArchiveDialog({
  course,
  archive,
  schoolId,
  t,
  onClose,
  onDone,
}: {
  course: CourseWave1
  /** true archives the course, false unarchives it. */
  archive: boolean
  schoolId: string
  t: Translate
  onClose: () => void
  onDone: () => void
}) {
  const k = (key: string, values?: Record<string, unknown>) => t(`school.curriculum.archive.${key}`, values)
  const mode = archive ? 'archive' : 'unarchive'
  const setArchived = useSetCourseArchived()
  const impact = useCourseImpact(course.courseId, schoolId, archive)
  const [refused, setRefused] = useState<string | null>(null)
  const inUse = impact.data?.activeSectionCount ?? 0

  const confirm = async () => {
    setRefused(null)
    try {
      await setArchived.mutateAsync({ courseId: course.courseId, schoolId, archived: archive })
      toast.success(k(`${mode}.done`, { name: course.courseName }))
      onDone()
    } catch (err) {
      setRefused(courseRefusalText(err, t) ?? (isVersionConflict(err) ? t('school.curriculum.activation.changed') : readApiError(err).message))
    }
  }

  return (
    <Modal open onClose={onClose} title={k(`${mode}.title`, { name: course.courseName })} description={k(`${mode}.body`)} size="md">
      <div className="flex flex-col gap-3">
        {refused ? (
          <InlineAlert variant="danger" title={k('refusedTitle')}>
            {refused}
          </InlineAlert>
        ) : !archive ? null : impact.isPending ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{k('checking')}</p>
        ) : impact.isError ? (
          <InlineAlert variant="warning">{k('checkFailed')}</InlineAlert>
        ) : inUse > 0 ? (
          <InlineAlert variant="danger" title={k('blocked', { count: inUse })} />
        ) : (
          <InlineAlert variant="info">{k('unused')}</InlineAlert>
        )}
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {refused ? t('school.curriculum.activation.close') : t('school.curriculum.activation.cancel')}
        </Button>
        {!refused && (
          <Button
            type="button"
            variant={archive ? 'danger' : 'primary'}
            onClick={confirm}
            isLoading={setArchived.isPending}
            disabled={setArchived.isPending || (archive && (impact.isPending || inUse > 0))}
          >
            {k(`${mode}.confirm`)}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}
