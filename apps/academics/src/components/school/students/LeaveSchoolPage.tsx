/**
 * A student leaves (/students/$studentId/leave): the last day and why, then one
 * commit that names what it does. The server ends the year's enrollment and the
 * class places from that day; nothing on the record is deleted, and Re-enroll
 * on the record brings the student back.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { CalendarX, Lock, Users } from 'lucide-react'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useSchoolToday } from '@edforge/date-utils'
import {
  DateInput,
  ErrorState,
  Field,
  Input,
  Monogram,
  PageHead,
  TaskCommit,
  TaskLayout,
  TaskOutcome,
  TaskPage,
  TaskStepSkeleton,
  Textarea,
  cn,
  focusRing,
  initialsOf,
  isVersionConflict,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useStudentAtSchool } from '../../../hooks/useStudents'
import { useWithdrawStudent } from '../../../hooks/useEnrollments'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import { statusGroup } from '../../../lib/school/students'
import { gradeName } from '../curriculum/labels'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'

/** The reasons as a school says them, with the Ed-Fi exit type each one records. */
const REASONS = [
  { key: 'moving', code: 'TransferredToOtherSchool' },
  { key: 'movingAway', code: 'Migrated' },
  { key: 'finished', code: 'Graduated' },
  { key: 'stopped', code: 'DroppedOut' },
  { key: 'other', code: 'Other' },
] as const
type ReasonKey = (typeof REASONS)[number]['key']

/** The server's bounds on a leaving letter's number and on the reason for giving one while fees are owed. */
const NUMBER_MAX = 40
const WHY_MIN = 10
const WHY_MAX = 300

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

const balanceUnread = (error: unknown) => (readApiError(error).payload.meta as { checked?: boolean } | undefined)?.checked === false

export function LeaveSchoolPage() {
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId()
  const allowed = !!useResourcePermissions('enrollment').edit
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const online = useOnlineStatus()
  const today = useSchoolToday()
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const record = useStudentAtSchool(studentId, schoolId, allowed)
  const year = useCurrentAcademicYear(schoolId ?? '', allowed)
  const withdraw = useWithdrawStudent()
  const letters = useAcadFlag('acadTransferCertificate')

  const [lastDay, setLastDay] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [reason, setReason] = useState<ReasonKey | null>(null)
  const [letterNumber, setLetterNumber] = useState('')
  const [issued, setIssued] = useState<string | null>(null)
  const [why, setWhy] = useState('')
  // Set once the server answers that fees are owed; the leader's reason then goes with the letter.
  const [owes, setOwes] = useState(false)
  // The server asks the same when it could not read the balance; then nobody knows whether fees are owed.
  const [unchecked, setUnchecked] = useState(false)

  const back = () => void navigate({ to: '/students/$studentId', params: { studentId }, search: {} as never })
  const title = t('school.students.leaving.title')
  useDockPlace({ shape: 'task', kind: 'Student' })
  useTaskFrame({ title, onCancel: back })

  if (!allowed) return <ScreenNoAccess screen="leave" />

  const student = record.data
  const day = lastDay ?? today
  const long = (d: string) => longDate(d, calendar)
  const historical = !!student && 'historical' in student
  const name = student ? student.fullName || ('firstName' in student ? `${student.firstName} ${student.lastName}` : '') : ''
  const first = student && 'firstName' in student ? student.firstName : name.split(' ')[0]
  const failed = record.isError || year.isError
  const loading = !failed && (!student || year.isLoading)
  const yearId = year.data?.yearId
  const left = !!student && !withdraw.isSuccess && (historical || statusGroup(('status' in student ? student.status : '') ?? '') === 'left')

  const head = !phone && !touch ? <PageHead back={{ label: name || t('school.students.leaving.backFallback'), onPress: back }} title={title} /> : null
  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage>
      {head}
      {body}
      {foot}
    </TaskPage>
  )
  const way = { label: t('school.students.leaving.cancel'), onPress: back }

  if (failed) {
    return frame(
      <ErrorState
        title={t('school.students.leaving.loadFailed')}
        onRetry={() => {
          void record.refetch()
          void year.refetch()
        }}
      />,
      <TaskCommit wayOut={way} />,
    )
  }
  if (loading || !student) {
    return frame(
      <>
        <TaskStepSkeleton />
        <TaskStepSkeleton />
      </>,
      <TaskCommit wayOut={way} />,
    )
  }

  const letter = letters ? letterNumber.trim() : ''
  const whyNeeded = !!letter && owes
  const whyShort = whyNeeded && why.trim().length < WHY_MIN

  if (withdraw.isSuccess && reason) {
    const done = { label: t('school.students.leaving.done.back', { name: first }), onPress: back }
    return frame(
      <TaskOutcome
        title={t('school.students.leaving.done.title', { name, date: long(day) })}
        detail={[
          t('school.students.leaving.done.detail', { reason: t(`school.students.leaving.reason.${reason}`), from: long(dayAfter(day)) }),
          letter ? t('school.students.leaving.letter.recorded', { number: letter, date: long(issued ?? today) }) : '',
        ].filter(Boolean).join(' ')}
        actions={[{ ...done, filled: true }]}
      />,
      <TaskCommit finished commit={done} />,
    )
  }
  if (left) {
    const done = { label: t('school.students.leaving.done.back', { name: first }), onPress: back }
    return frame(
      <TaskOutcome title={t('school.students.leaving.gone.title')} detail={t('school.students.leaving.gone.detail', { name })} actions={[{ ...done, filled: true }]} />,
      <TaskCommit finished commit={done} />,
    )
  }
  if (!yearId) {
    return frame(<p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.students.leaving.noYear')}</p>, <TaskCommit wayOut={way} />)
  }

  const grade = 'currentGradeLevel' in student && student.currentGradeLevel ? gradeName(student.currentGradeLevel, t) : ''
  const number = 'studentNumber' in student ? student.studentNumber : undefined
  const sub = [grade, number && (number.startsWith('ID ') ? number : t('school.students.leaving.number', { number }))].filter(Boolean).join(' · ')
  const yesterday = dayBefore(today)
  const chosen = day === today && !picking ? 'today' : day === yesterday && !picking ? 'yesterday' : 'other'

  const commit = () => {
    if (!reason || !schoolId) return
    const issueDate = issued ?? today
    withdraw.mutate(
      {
        schoolId,
        yearId,
        studentId,
        body: {
          withdrawalDate: day,
          reason: t(`school.students.leaving.reason.${reason}`),
          exitWithdrawTypeDescriptor: REASONS.find((r) => r.key === reason)!.code,
          ...(letter && {
            transferCertificate: { transferCertificateNumber: letter, issueDate, ...(whyNeeded && { duesOverrideReason: why.trim() }) },
          }),
        },
      },
      {
        onError: (error) => {
          if (!isCode(error, 'TRANSFER_CERTIFICATE_DUES_OUTSTANDING')) return
          setOwes(true)
          setUnchecked(balanceUnread(error))
        },
      },
    )
  }
  const numberTaken = isCode(withdraw.error, 'TRANSFER_CERTIFICATE_NUMBER_TAKEN')
  const refusal = () => {
    if (numberTaken) return t('school.students.leaving.letter.taken')
    if (isCode(withdraw.error, 'TRANSFER_CERTIFICATE_DUES_OUTSTANDING')) return t(`school.students.leaving.letter.${balanceUnread(withdraw.error) ? 'unchecked' : 'owes'}`)
    if (isCode(withdraw.error, 'TRANSFER_CERTIFICATE_OVERRIDE_NOT_ALLOWED')) return t(`school.students.leaving.letter.${unchecked ? 'leadersOnlyUnchecked' : 'leadersOnly'}`)
    if (isCode(withdraw.error, 'TRANSFER_CERTIFICATE_DISABLED')) return t('school.students.leaving.letter.off')
    if (isVersionConflict(withdraw.error)) return t('school.students.leaving.failed.changed')
    const { status } = readApiError(withdraw.error)
    if (status === 403) return t('school.students.leaving.failed.role')
    if (status === 404) return t('school.students.leaving.failed.notEnrolled')
    if (status === 400) return t('school.students.leaving.failed.refused')
    return t('school.students.leaving.failed.other')
  }

  return frame(
    <TaskLayout
      side={
        <section aria-labelledby="leave-changes">
          <h2 id="leave-changes" className="m-0 mb-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {t('school.students.leaving.changes.title')}
          </h2>
          <ul className="m-0 list-none rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-1">
            {[
              { Icon: CalendarX, head: t('school.students.leaving.changes.attendance', { date: long(day) }), line: t('school.students.leaving.changes.attendanceLine', { name: first, date: long(dayAfter(day)) }) },
              { Icon: Users, head: t('school.students.leaving.changes.listed'), line: t('school.students.leaving.changes.listedLine') },
              { Icon: Lock, head: t('school.students.leaving.changes.kept'), line: t('school.students.leaving.changes.keptLine') },
            ].map(({ Icon, head: h, line }) => (
              <li key={h} className="flex items-start gap-3 py-2.5">
                <Icon aria-hidden="true" className="mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" strokeWidth={1.75} />
                <span className="min-w-0">
                  <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">{h}</span>
                  <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">{line}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      }
    >
      <div className="mb-4 flex items-center gap-3.5">
        <Monogram
          text={initialsOf(name)}
          className="grid h-14 w-14 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-lg font-semibold text-[rgb(var(--text-secondary))]"
        />
        <div className="min-w-0">
          <h2 className="m-0 font-display text-xl leading-6.5 font-[650] text-[rgb(var(--text-primary))]">{name}</h2>
          {sub ? <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{sub}</p> : null}
        </div>
      </div>
      <div className="mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 md:px-5 md:py-4.5">
        <Choices label={t('school.students.leaving.lastDay')}>
          <Choice on={chosen === 'today'} onPress={() => { setLastDay(today); setPicking(false) }}>
            {t('school.students.leaving.today', { date: long(today) })}
          </Choice>
          <Choice on={chosen === 'yesterday'} onPress={() => { setLastDay(yesterday); setPicking(false) }}>
            {t('school.students.leaving.yesterday', { date: long(yesterday) })}
          </Choice>
          <Choice on={chosen === 'other'} onPress={() => setPicking(true)}>
            {t('school.students.leaving.pick')}
          </Choice>
        </Choices>
        {picking ? (
          <div className="mt-3 max-w-64">
            <DateInput label={t('school.students.leaving.lastDay')} value={day} onChange={(v) => setLastDay(v && v <= today ? v : today)} calendarSystem={calendar} today={today} />
          </div>
        ) : null}
        <p className="mt-2.5 mb-4 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('school.students.leaving.lastDayHint', { date: long(day) })}</p>
        <Choices label={t('school.students.leaving.why', { name: first })}>
          {REASONS.map((r) => (
            <Choice key={r.key} on={reason === r.key} onPress={() => setReason(r.key)}>
              {t(`school.students.leaving.reason.${r.key}`)}
            </Choice>
          ))}
        </Choices>
      </div>
      {letters ? (
        <section aria-labelledby="leave-letter" className="mb-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 md:px-5 md:py-4.5">
          <h2 id="leave-letter" className="m-0 mb-3 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {t('school.students.leaving.letter.title')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={t('school.students.leaving.letter.number')}
              helperText={t('school.students.leaving.letter.numberHelp')}
              error={numberTaken ? t('school.students.leaving.letter.taken') : undefined}
            >
              <Input value={letterNumber} maxLength={NUMBER_MAX} onChange={(e) => { setLetterNumber(e.target.value); if (withdraw.isError) withdraw.reset() }} />
            </Field>
            <DateInput label={t('school.students.leaving.letter.issued')} value={issued ?? today} onChange={(v) => setIssued(v && v <= today ? v : today)} calendarSystem={calendar} today={today} />
          </div>
          {whyNeeded ? (
            <div className="mt-3">
              <Field
                label={t(`school.students.leaving.letter.${unchecked ? 'whyUnchecked' : 'why'}`)}
                helperText={t('school.students.leaving.letter.whyHelp')}
                required
              >
                <Textarea value={why} rows={3} maxLength={WHY_MAX} onChange={(e) => setWhy(e.target.value)} />
              </Field>
            </div>
          ) : null}
        </section>
      ) : null}
    </TaskLayout>,
    <TaskCommit
      wayOut={way}
      outcome={[
        letter ? t('school.students.leaving.letter.outcome', { number: letter }) : '',
        t('school.students.leaving.outcome', { name: first, date: long(dayAfter(day)) }),
      ].filter(Boolean).join(' ')}
      blocked={
        !online
          ? t('school.students.leaving.offline')
          : !reason
            ? t('school.students.leaving.chooseReason', { name: first })
            : whyShort
              ? t('school.students.leaving.letter.whyShort', { min: WHY_MIN })
              : undefined
      }
      commit={{ label: t('school.students.leaving.commit', { name: first }), onPress: commit }}
      busy={withdraw.isPending ? t('school.students.leaving.saving') : undefined}
      failed={withdraw.isError ? refusal() : undefined}
    />,
  )
}

function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 p-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

function Choice({ on, onPress, children }: { on: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className={cn(
        'ef-press inline-flex min-h-11 items-center rounded-full px-3.5 text-phone-subhead font-medium',
        on ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
        focusRing,
      )}
    >
      {children}
    </button>
  )
}
