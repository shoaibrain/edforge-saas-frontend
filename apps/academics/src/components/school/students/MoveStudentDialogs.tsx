/**
 * Two student actions that end this year's enrollment here, opened from the
 * quick look and the profile's Actions menu:
 * - Move to another school: the transfer endpoint moves the student to
 *   another school of this account for the same year, from a date; the
 *   history here stays. (Leaving for a school outside the account is
 *   "Transfer out", a withdrawal.)
 * - No-show: the student never attended; the enrollment is withdrawn today
 *   with the reason as its note. Days marked present this year are shown as
 *   a warning before the confirm.
 * Both can't be undone, so each shows what happens and asks for a confirm.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useSchoolToday } from '@edforge/date-utils'
import { DateInput, Field, InlineAlert, Input, Modal, PreviewApply, Select, Textarea, isVersionConflict, type PreviewLine } from '@edforge/ui'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useStudentAttendanceSummary } from '../../../hooks/useAttendance'
import { useMarkNoShow, useTransferStudent } from '../../../hooks/useEnrollments'
import { useTenantSchools } from '../../../hooks/useStudentHistory'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import { gradeName } from '../curriculum/labels'

type Translate = (key: string, values?: Record<string, unknown>) => string

const REASON_MAX = 500

export interface MovingStudent {
  studentId: string
  name: string
  currentGradeLevel?: string
}

export function movingStudent(s: { studentId: string; firstName: string; lastName: string; fullName?: string; currentGradeLevel?: string }): MovingStudent {
  return { studentId: s.studentId, name: s.fullName || `${s.firstName} ${s.lastName}`, currentGradeLevel: s.currentGradeLevel }
}

/** A refused transfer or no-show in plain words, by its code. */
export function moveRefusal(err: unknown, t: Translate): string {
  const { status, code } = readApiError(err)
  if (isVersionConflict(err)) return t('school.students.move.refusal.changed')
  switch (code) {
    case 'TRANSFER_DESTINATION_EXISTS':
      return t('school.students.move.refusal.destinationExists')
    case 'ENROLLMENT_CHANGED':
    case 'STUDENT_CHANGED':
      return t('school.students.move.refusal.changed')
  }
  if (status === 403) return t('school.students.move.refusal.role')
  if (status === 404) return t('school.students.move.refusal.notEnrolled')
  if (status === 400) return t('school.students.move.refusal.notAllowed')
  return t('school.students.move.refusal.failed')
}

export function TransferSchoolDialog({ student, schoolId, onClose }: { student: MovingStudent; schoolId: string; onClose: () => void }) {
  const { t } = useAcademicsI18n()
  const today = useSchoolToday()
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const year = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year.data ?? null)
  const schools = useTenantSchools()
  const transfer = useTransferStudent()
  const [to, setTo] = useState<string | null>(null)
  const [date, setDate] = useState(today)
  const [reason, setReason] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)
  const others = (schools.data ?? []).filter((s) => s.schoolId !== schoolId)
  const here = schools.data?.find((s) => s.schoolId === schoolId)?.name ?? t('school.students.move.thisSchool')
  const destination = others.find((s) => s.schoolId === to)
  const grade = student.currentGradeLevel ? gradeName(student.currentGradeLevel, t) : null
  const dateText = longDate(date, calendar)

  const submit = () => {
    if (!to || !year.data?.yearId) return
    setRefusal(null)
    transfer.mutate(
      { schoolId, yearId: year.data.yearId, studentId: student.studentId, data: { newSchoolId: to, effectiveDate: date, ...(reason.trim() && { transferReason: reason.trim() }) } },
      {
        onSuccess: () => {
          toast.success(t('school.students.move.transfer.done', { name: student.name, school: destination?.name ?? '' }))
          onClose()
        },
        onError: (err) => setRefusal(moveRefusal(err, t)),
      },
    )
  }

  const lines: PreviewLine[] = destination
    ? [
        { id: 'leave', tone: 'red', label: t('school.students.move.transfer.lineLeave', { school: here, date: dateText }) },
        { id: 'join', tone: 'teal', label: grade ? t('school.students.move.transfer.lineJoin', { school: destination.name, grade, year: yearName }) : t('school.students.move.transfer.lineJoinNoGrade', { school: destination.name, year: yearName }) },
        { id: 'keep', tone: 'muted', label: t('school.students.move.transfer.lineKeep', { school: here }) },
      ]
    : []

  return (
    <Modal presentation="auto" open onClose={() => !transfer.isPending && onClose()} title={t('school.students.move.transfer.title', { name: student.name })} description={t('school.students.move.transfer.body')} size="md">
      {schools.isSuccess && others.length === 0 ? (
        <InlineAlert variant="info">{t('school.students.move.transfer.noOther')}</InlineAlert>
      ) : (
        <div className="flex flex-col gap-4">
          <Select
            label={t('school.students.move.transfer.to')}
            required
            loading={schools.isLoading}
            value={to}
            onChange={setTo}
            placeholder={t('school.students.move.transfer.choose')}
            options={others.map((s) => ({ value: s.schoolId, label: s.name }))}
          />
          <DateInput label={t('school.students.move.transfer.date')} value={date} onChange={setDate} calendarSystem={calendar} today={today} />
          <Field label={t('school.students.move.transfer.reason')} optionalText={t('school.students.add.optional')}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} />
          </Field>
          <PreviewApply
            title={t('school.students.move.whatHappens')}
            state="ready"
            loadingLabel=""
            lines={lines}
            empty={t('school.students.move.transfer.pickFirst')}
            warnings={destination ? [t('school.students.move.cannotUndo')] : []}
            refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : undefined}
            confirm={destination ? { label: t('school.students.move.confirm') } : undefined}
            back={{ label: t('school.students.leave.cancel'), onClick: onClose }}
            primary={{ label: t('school.students.move.transfer.submit'), onClick: submit, danger: true, busy: transfer.isPending, disabled: !destination || !date || !year.data?.yearId }}
          />
        </div>
      )}
    </Modal>
  )
}

export function NoShowDialog({ student, schoolId, onClose }: { student: MovingStudent; schoolId: string; onClose: () => void }) {
  const { t } = useAcademicsI18n()
  const year = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year.data ?? null)
  const noShow = useMarkNoShow()
  const attendance = useStudentAttendanceSummary({
    studentId: student.studentId,
    schoolId,
    range: { academicYearId: year.data?.yearId, startDate: year.data?.startDate, endDate: year.data?.endDate },
    enabled: !!year.data?.yearId,
    retry: false,
  })
  const daysAttended = attendance.data ? attendance.data.present + attendance.data.late + attendance.data.halfDay : 0
  const [reason, setReason] = useState('')
  const [refusal, setRefusal] = useState<string | null>(null)

  const submit = () => {
    if (!reason.trim() || !year.data?.yearId) return
    setRefusal(null)
    noShow.mutate(
      { schoolId, yearId: year.data.yearId, studentId: student.studentId, body: { notes: reason.trim() } },
      {
        onSuccess: () => {
          toast.success(t('school.students.move.noShow.done', { name: student.name }))
          onClose()
        },
        onError: (err) => setRefusal(moveRefusal(err, t)),
      },
    )
  }

  return (
    <Modal presentation="auto" open onClose={() => !noShow.isPending && onClose()} title={t('school.students.move.noShow.title', { name: student.name })} description={t('school.students.move.noShow.body')} size="md">
      <div className="flex flex-col gap-4">
        <Field label={t('school.students.move.noShow.reason')} required helperText={t('school.students.move.noShow.reasonHelp')}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={REASON_MAX} />
        </Field>
        <PreviewApply
          title={t('school.students.move.whatHappens')}
          state="ready"
          loadingLabel=""
          lines={[
            { id: 'withdraw', tone: 'red', label: t('school.students.move.noShow.lineWithdraw', { year: yearName }) },
            { id: 'classrooms', tone: 'red', label: t('school.students.move.noShow.lineClassrooms') },
          ]}
          warnings={[
            ...(daysAttended > 0 ? [t('school.students.move.noShow.attended', { count: daysAttended, year: yearName })] : []),
            t('school.students.move.noShow.cannotUndo'),
          ]}
          refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : undefined}
          confirm={{ label: t('school.students.move.confirm') }}
          back={{ label: t('school.students.leave.cancel'), onClick: onClose }}
          primary={{ label: t('school.students.move.noShow.submit'), onClick: submit, danger: true, busy: noShow.isPending, disabled: !reason.trim() || !year.data?.yearId }}
        />
      </div>
    </Modal>
  )
}
