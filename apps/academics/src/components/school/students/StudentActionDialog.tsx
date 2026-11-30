/**
 * The quick look's actions that change a student's year: change grade (the
 * enrollment's grade, which also moves the student), transfer out and
 * withdraw. Leaving always takes a date and a reason and keeps the student's
 * history; nothing is deleted. Transfer out to another school is a withdrawal
 * with the "transferred" exit type: the transfer endpoint only moves a student
 * between schools of this account. Every exit type sent is a catalog code, so
 * the server's catalog check (`acadExitReasonCatalog`) accepts it. With
 * `acadTransferCertificate` on, a leaver can be given a transfer certificate:
 * its number (unique at the school) and issue date go on the ending
 * enrollment. A refusal shows in place.
 */
import { useState } from 'react'
import { useAcadFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { Button, DateInput, InlineAlert, Input, Modal, ModalFooter, RadioGroup, Select, Textarea } from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useUpdateStudentEnrollment, useWithdrawStudent } from '../../../hooks/useEnrollments'
import { contentRefusal } from '../../../lib/content-refusals'
import { gradeName } from '../curriculum/labels'
import type { StudentAction } from './StudentQuickLook'

type Translate = (key: string, values?: Record<string, unknown>) => string

const EXIT = 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#'

export const LEAVE_REASONS = [
  { key: 'moved', code: 'Migrated' },
  { key: 'stopped', code: 'DroppedOut' },
  { key: 'expelled', code: 'ExpelledSuspended' },
  { key: 'other', code: 'Other' },
] as const

type ReasonKey = (typeof LEAVE_REASONS)[number]['key']

export function StudentActionDialog({
  action,
  student,
  schoolId,
  yearId,
  today,
  calendarSystem,
  grades,
  t,
  onClose,
}: {
  action: StudentAction
  student: StudentResponseDto
  schoolId: string
  yearId: string
  today: string
  calendarSystem: string
  grades: readonly string[]
  t: Translate
  onClose: () => void
}) {
  const withdraw = useWithdrawStudent()
  const update = useUpdateStudentEnrollment()
  const [date, setDate] = useState(today)
  const [reason, setReason] = useState<ReasonKey | null>(null)
  const [school, setSchool] = useState('')
  const [notes, setNotes] = useState('')
  const [grade, setGrade] = useState(student.currentGradeLevel)
  const certificateOn = useAcadFlag('acadTransferCertificate')
  const [tcNumber, setTcNumber] = useState('')
  const [tcDate, setTcDate] = useState(today)
  const [refusal, setRefusal] = useState<string | null>(null)
  const name = student.fullName || `${student.firstName} ${student.lastName}`
  const leaving = action !== 'change_grade'
  const busy = withdraw.isPending || update.isPending
  const certificate = certificateOn && leaving && tcNumber.trim() ? { transferCertificateNumber: tcNumber.trim(), issueDate: tcDate } : null
  const ready = (action === 'change_grade' ? grade !== student.currentGradeLevel : action === 'transfer_out' ? !!school.trim() && !!date : !!reason && !!date) && (!certificate || !!tcDate)

  const submit = () => {
    if (!ready) return
    setRefusal(null)
    if (action === 'change_grade') {
      update.mutate({ schoolId, yearId, studentId: student.studentId, data: { gradeLevel: grade } }, { onSuccess: onClose })
      return
    }
    const code = action === 'transfer_out' ? 'TransferredToOtherSchool' : LEAVE_REASONS.find((r) => r.key === reason)?.code ?? 'Other'
    const why = action === 'transfer_out' ? t('school.students.leave.transferReason', { school: school.trim() }) : t(`school.students.leave.reason.${reason}`)
    withdraw.mutate(
      {
        schoolId,
        yearId,
        studentId: student.studentId,
        data: { withdrawalDate: date, reason: why, notes: notes.trim() || undefined, exitWithdrawTypeDescriptor: `${EXIT}${code}`, ...(certificate && { transferCertificate: certificate }) },
      },
      { onSuccess: onClose, onError: (err) => setRefusal(leaveRefusal(err, t)) },
    )
  }

  return (
    <Modal presentation="auto" open onClose={onClose} title={t(`school.students.leave.title.${action}`, { name })} description={leaving ? t('school.students.leave.body') : t('school.students.leave.gradeBody')} size="md">
      <div className="flex flex-col gap-4">
        {action === 'change_grade' ? (
          <Select label={t('school.students.leave.grade')} value={grade} onChange={(v) => v && setGrade(v)} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} />
        ) : (
          <>
            <DateInput label={t('school.students.leave.date')} value={date} onChange={setDate} calendarSystem={calendarSystem} max={today} today={today} />
            {action === 'transfer_out' ? (
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.students.leave.school')}</span>
                <Input value={school} onChange={(e) => setSchool(e.target.value)} placeholder={t('school.students.leave.schoolPlaceholder')} />
              </label>
            ) : (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.leave.why')}</legend>
                <RadioGroup
                  name="leave-reason"
                  variant="card"
                  direction="horizontal"
                  value={reason ?? undefined}
                  onChange={(v) => setReason(v as ReasonKey)}
                  options={LEAVE_REASONS.map((r) => ({ value: r.key, label: t(`school.students.leave.reason.${r.key}`) }))}
                />
              </fieldset>
            )}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.students.leave.notes')}</span>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </label>
            {certificateOn && (
              <fieldset className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] px-4 pb-4 pt-2">
                <legend className="px-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('school.students.leave.tc.title')}</legend>
                <p className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.leave.tc.body')}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5 text-sm">
                    <span className="font-semibold text-[rgb(var(--text-primary))]">{t('school.students.leave.tc.number')}</span>
                    <Input value={tcNumber} onChange={(e) => setTcNumber(e.target.value)} maxLength={40} />
                  </label>
                  <DateInput label={t('school.students.leave.tc.issued')} value={tcDate} onChange={setTcDate} calendarSystem={calendarSystem} max={today} today={today} />
                </div>
              </fieldset>
            )}
          </>
        )}
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" onClick={onClose}>{t('school.students.leave.cancel')}</Button>
        <Button type="button" variant={action === 'withdraw' ? 'danger' : 'primary'} disabled={!ready || busy} onClick={submit}>
          {t(`school.students.leave.confirm.${action}`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

function leaveRefusal(err: unknown, t: Translate): string {
  const { code } = readApiError(err)
  if (code === 'EXIT_REASON_UNKNOWN') return t('school.students.leave.unknownReason')
  return code ? contentRefusal(err, t) : t('school.students.leave.failed')
}
