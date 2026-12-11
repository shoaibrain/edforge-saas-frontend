/**
 * Re-enroll a student who left, on their old record, so their history stays
 * in one place: the grade and first day this year, and where they studied
 * meanwhile. Refusals (still enrolled, already enrolled this year, merged
 * into another record) show in place. ReEnrollStudentDialog opens it for a
 * known student (quick look, profile) with this year, the school's grades
 * and today.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, DateInput, Field, InlineAlert, Input, Modal, ModalFooter, Select } from '@edforge/ui'
import { useSchoolToday, type AcademicYearForLabel } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useReEnrollStudent } from '../../../hooks/useEnrollments'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import { studentRefusal } from '../../../lib/student-refusals'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const SCHOOL_MAX = 200

export interface ReEnrollDialogProps {
  studentId: string
  name: string
  schoolId: string
  year: { yearId: string } & AcademicYearForLabel
  grades: readonly string[]
  grade: string
  startDate: string
  today: string
  calendarSystem: string
  t: Translate
  onClose: () => void
  onDone: (studentId: string) => void
}

export function ReEnrollDialog({ studentId, name, schoolId, year, grades, grade: initialGrade, startDate, today, calendarSystem, t, onClose, onDone }: ReEnrollDialogProps) {
  const reEnroll = useReEnrollStudent()
  const yearName = useYearLabel()(year)
  const [grade, setGrade] = useState(initialGrade)
  const [date, setDate] = useState(startDate)
  const [school, setSchool] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)

  const submit = () => {
    setRefusal(null)
    reEnroll.mutate(
      { schoolId, yearId: year.yearId, studentId, body: { gradeLevel: grade, entryDate: date, enrollmentType: 'returning', ...(school.trim() && { previousSchoolName: school.trim() }) } },
      {
        onSuccess: () => {
          toast.success(t('school.students.reEnroll.done', { name, grade: gradeName(grade, t), year: yearName }))
          onDone(studentId)
        },
        onError: (err) => setRefusal(studentRefusal(err, t).text),
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={() => !reEnroll.isPending && onClose()} title={t('school.students.reEnroll.title', { name })} description={t('school.students.reEnroll.body', { year: yearName })} size="md">
      <div className="flex flex-col gap-4">
        <Select
          label={t('school.students.csv.grade')}
          required
          value={grade || null}
          onChange={(v) => setGrade(v ?? '')}
          placeholder={t('school.students.add.choose')}
          options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))}
        />
        <DateInput label={t('school.students.add.startsOn')} value={date} onChange={setDate} calendarSystem={calendarSystem} today={today} />
        <Field label={t('school.students.reEnroll.meanwhile')} optionalText={t('school.students.add.optional')}>
          <Input value={school} onChange={(e) => setSchool(e.target.value)} maxLength={SCHOOL_MAX} placeholder={t('school.students.leave.schoolPlaceholder')} />
        </Field>
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={reEnroll.isPending}>{t('school.students.login.cancel')}</Button>
        <Button onClick={submit} disabled={!grade || !date} isLoading={reEnroll.isPending}>{t('school.students.reEnroll.submit')}</Button>
      </ModalFooter>
    </Modal>
  )
}

export interface ReEnrollStudentDialogProps {
  student: { studentId: string; firstName: string; lastName: string; fullName?: string; currentGradeLevel?: string }
  schoolId: string
  onClose: () => void
  onDone: () => void
}

/** The dialog for a student who left, starting at their last grade (when the school still offers it) and today. */
export function ReEnrollStudentDialog({ student, schoolId, onClose, onDone }: ReEnrollStudentDialogProps) {
  const { t } = useAcademicsI18n()
  const { data: year } = useCurrentAcademicYear(schoolId)
  const grades: string[] = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const today = useSchoolToday()
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  if (!year?.yearId) return null
  const grade = student.currentGradeLevel && grades.includes(student.currentGradeLevel) ? student.currentGradeLevel : ''
  return (
    <ReEnrollDialog
      studentId={student.studentId}
      name={student.fullName || `${student.firstName} ${student.lastName}`}
      schoolId={schoolId}
      year={year}
      grades={grades}
      grade={grade}
      startDate={today}
      today={today}
      calendarSystem={calendarSystem}
      t={t}
      onClose={onClose}
      onDone={onDone}
    />
  )
}
