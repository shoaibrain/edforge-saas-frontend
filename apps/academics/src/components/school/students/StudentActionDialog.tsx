/**
 * Change grade from the quick look: the enrollment's grade, which also moves
 * the student. Leaving the school (transfer out, withdraw) is its own page,
 * components/leaving/LeavingPage.
 */
import { useState } from 'react'
import { Button, Modal, ModalFooter, Select } from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useUpdateStudentEnrollment } from '../../../hooks/useEnrollments'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

export function StudentActionDialog({
  student,
  schoolId,
  yearId,
  grades,
  t,
  onClose,
}: {
  student: StudentResponseDto
  schoolId: string
  yearId: string
  grades: readonly string[]
  t: Translate
  onClose: () => void
}) {
  const update = useUpdateStudentEnrollment()
  const [grade, setGrade] = useState(student.currentGradeLevel)
  const name = student.fullName || `${student.firstName} ${student.lastName}`
  const ready = grade !== student.currentGradeLevel

  return (
    <Modal presentation="auto" open onClose={onClose} title={t('school.students.leave.title.change_grade', { name })} description={t('school.students.leave.gradeBody')} size="md">
      <Select label={t('school.students.leave.grade')} value={grade} onChange={(v) => v && setGrade(v)} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} />
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>{t('school.students.leave.cancel')}</Button>
        <Button
          type="button"
          disabled={!ready || update.isPending}
          onClick={() => ready && update.mutate({ schoolId, yearId, studentId: student.studentId, data: { gradeLevel: grade } }, { onSuccess: onClose })}
        >
          {t('school.students.leave.confirm.change_grade')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
