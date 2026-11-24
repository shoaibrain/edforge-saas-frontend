/**
 * Re-enroll a student who left, on their old record, so their history stays
 * in one place: the grade and first day this year, and where they studied
 * meanwhile. Refusals (still enrolled, already enrolled this year, merged
 * into another record) show in place.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Button, DateInput, Field, InlineAlert, Input, Modal, ModalFooter, Select } from '@edforge/ui'
import { useReEnrollStudent } from '../../../hooks/useEnrollments'
import { studentRefusal } from '../../../lib/student-refusals'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const SCHOOL_MAX = 200

export interface ReEnrollDialogProps {
  studentId: string
  name: string
  schoolId: string
  year: { yearId: string; name: string }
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
          toast.success(t('school.students.reEnroll.done', { name, grade: gradeName(grade, t), year: year.name }))
          onDone(studentId)
        },
        onError: (err) => setRefusal(studentRefusal(err, t).text),
      },
    )
  }

  return (
    <Modal open onClose={() => !reEnroll.isPending && onClose()} title={t('school.students.reEnroll.title', { name })} description={t('school.students.reEnroll.body', { year: year.name })} size="md">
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
