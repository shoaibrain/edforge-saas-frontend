/**
 * A student leaves: the last day, why, and the transfer certificate the family
 * takes away, shown beside the form as it will print. Route trace: shell
 * academicsRoute (/academics/$) → academics studentLeavingRoute
 * (/students/$studentId/leaving) → this page. Reached from Students' quick
 * look (Transfer out, Withdraw). Leaders only. When the server answers that
 * fees are owed (acadTransferCertificateDues), the warning names the amount
 * and a leader writes why the certificate is given anyway.
 */
import { useContext, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { LogOut, Printer, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { formatCurrency } from '@aibrains/shared-types/utils/currency'
import { ABACContext, useAcadFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client'
import { formatSchoolDate, localDigits, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { Button, DateInput, EmptyState, ErrorState, Field, Input, NoAccess, PageHero, Skeleton, Textarea, brandFromSchool, cn, useIsPhone } from '@edforge/ui'
import { enrollmentKeys } from '../../hooks/useEnrollments'
import { useCurrentAcademicYear, useSchoolProfile } from '../../hooks/useSchool'
import { useStudentAtSchool } from '../../hooks/useStudents'
import { useAcademicsI18n } from '../../lib/i18n'
import { withdrawStudent } from '../../services/academics.service'
import { useActiveSchoolId } from '../../stores/app.store'
import { gradeName } from '../school/curriculum/labels'
import { TransferCertificate } from './TransferCertificate'
import { dayBefore, duesFrom, EXIT_PREFIX, LEADER_ROLES, LEAVE_REASONS, OVERRIDE_MAX, OVERRIDE_MIN, type DuesWarning, type LeaveReason } from './leaving-model'

const CODES = ['TRANSFER_CERTIFICATE_NUMBER_TAKEN', 'TRANSFER_CERTIFICATE_OVERRIDE_NOT_ALLOWED', 'TRANSFER_CERTIFICATE_DISABLED', 'EXIT_REASON_UNKNOWN']
const FALLBACK_BRAND = '#1f5560'

function useLeaverRole(schoolId: string): boolean {
  const user = useContext(ABACContext)?.user
  if (!user) return false
  const roles = [user.assignments?.[schoolId], ...(user.schoolRoles?.[schoolId] ?? [])].filter(Boolean) as string[]
  return user.globalRole === 'TenantAdmin' || roles.some((r) => LEADER_ROLES.has(r))
}

export function LeavingPage() {
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const schoolId = useActiveSchoolId() || ''
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const qc = useQueryClient()
  const { t, i18n } = useAcademicsI18n()
  const lang = i18n.language === 'ne' ? 'ne' : 'en'
  const settings = useSchoolSettings()
  const today = useSchoolToday()
  const certificateOn = useAcadFlag('acadTransferCertificate')
  const leader = useLeaverRole(schoolId)
  const year = useCurrentAcademicYear(schoolId)
  const school = useSchoolProfile(schoolId)
  const studentQuery = useStudentAtSchool(studentId, schoolId)
  const student = studentQuery.data && !('historical' in studentQuery.data) ? studentQuery.data : undefined

  const [lastDay, setLastDay] = useState('')
  const [picking, setPicking] = useState(false)
  const [reason, setReason] = useState<LeaveReason>('transfer')
  const [number, setNumber] = useState('')
  const [issued, setIssued] = useState('')
  const [why, setWhy] = useState('')
  const [dues, setDues] = useState<DuesWarning | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<{ number: string; lastDay: string; reason: LeaveReason } | null>(null)

  const day = lastDay || today
  const issueDate = issued || today
  const first = student?.firstName ?? t('leaving.student')
  const fullName = student?.fullName ?? ''
  const date = (iso: string) => (iso ? formatSchoolDate(iso, 'long', { language: i18n.language }) : '')
  const grade = student ? gradeName(student.currentGradeLevel, t) : ''

  const leave = useMutation({
    mutationFn: () =>
      withdrawStudent(schoolId, year.data?.yearId ?? '', studentId, {
        withdrawalDate: day,
        lastDayAttended: day,
        reason: t(`leaving.reason.${reason}`),
        exitWithdrawTypeDescriptor: `${EXIT_PREFIX}${LEAVE_REASONS.find((r) => r.key === reason)?.code ?? 'Other'}`,
        ...(certificateOn && number.trim() && {
          transferCertificate: { transferCertificateNumber: number.trim(), issueDate, ...(dues && why.trim() && { duesOverrideReason: why.trim() }) },
        }),
      }),
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ['sections'] }), qc.invalidateQueries({ queryKey: enrollmentKeys.all }), qc.invalidateQueries({ queryKey: ['students'] })])
      toast.success(t('leaving.done.toast', { name: first }))
      setDone({ number: number.trim(), lastDay: day, reason })
    },
    onError: (e) => {
      const info = readApiError(e)
      if (info.code === 'TRANSFER_CERTIFICATE_DUES_OUTSTANDING') {
        setDues(duesFrom(info.payload))
        setProblem(null)
        return
      }
      setProblem(info.code && CODES.includes(info.code) ? t(`leaving.errors.${info.code}`) : info.status ? t('leaving.errors.generic') : t('leaving.failed', { name: first }))
    },
  })

  const brand = useMemo(() => (school.data ? brandFromSchool({ name: school.data.name }, FALLBACK_BRAND) : null), [school.data])
  const goBack = () => void navigate({ to: '/students/$studentId', params: { studentId }, search: {} as never })
  const frame = (body: React.ReactNode, primary?: React.ComponentProps<typeof PageHero>['primary']) => (
    <div data-page="academics-leaving" className={cn('flex min-h-full flex-col gap-4', isPhone ? 'px-4 pb-28 pt-2' : 'p-4 lg:p-5')}>
      <div className="print:hidden">
        <PageHero variant="page" title={t('leaving.title')} back={{ label: student?.firstName ?? t('leaving.title'), onClick: goBack }} primary={primary} />
      </div>
      {body}
    </div>
  )

  if (!leader) {
    return frame(<EmptyState size="page" title={t('leaving.denied.title')} description={t('leaving.denied.body')} action={<Button variant="secondary" size="sm" onClick={goBack}>{t('leaving.denied.back', { name: first })}</Button>} />)
  }
  if (studentQuery.isError) return frame(<NoAccess title={t('leaving.off404.title')} />)
  if (studentQuery.isLoading || school.isLoading || year.isLoading || !student || !brand) return frame(<div aria-busy="true" className="flex flex-col gap-3"><Skeleton className="h-7 w-1/2" /><Skeleton className="h-40 w-full max-w-lg" /></div>)
  if (!year.data) return frame(<ErrorState title={t('leaving.off404.title')} description={t('leaving.off404.body')} />)

  const owe = dues && (dues.checked && dues.balance !== undefined ? t('leaving.owe.amount', { amount: formatCurrency(dues.balance, settings?.currency ?? 'NPR', { decimals: 0, locale: lang === 'ne' ? 'ne' : undefined }) }) : t('leaving.owe.unknown'))
  const whyLength = why.trim().length
  const whyOk = !dues || (whyLength >= OVERRIDE_MIN && whyLength <= OVERRIDE_MAX)
  const withTc = certificateOn && number.trim().length > 0
  const ready = !!day && !!reason && whyOk
  const label = (n: number) => localDigits(String(n), i18n.language)
  const certFields = {
    name: fullName,
    dateOfBirth: date(student.dateOfBirth),
    studentNumber: student.studentNumber ?? '',
    lastGrade: grade,
    lastDay: date(done?.lastDay ?? day),
    reason: t(`leaving.reason.${done?.reason ?? reason}`),
    number: done?.number ?? number,
    issued: date(issueDate),
  }
  const certificate = certificateOn && (
    <TransferCertificate brand={brand} lang={lang} fields={certFields} t={t} issuedStamp={done ? t('leaving.cert.issued') + ' ' + date(issueDate) : undefined} note={dues ? t('leaving.feesNever') : undefined} />
  )

  if (done) {
    const printIt = () => window.print()
    return frame(
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_28rem]">
        <div role="status" className="flex flex-col gap-4 print:hidden">
          <div>
            <h2 className="m-0 text-lg font-semibold">{t('leaving.done.title')}</h2>
            <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('leaving.done.line', { name: fullName, date: date(done.lastDay), reason: t(`leaving.reason.${done.reason}`) })}</p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
            {done.number && <li>{t('leaving.done.tc', { number: done.number })}</li>}
            <li>{t('leaving.done.from', { name: first })}</li>
            <li>{t('leaving.done.kept')}</li>
          </ul>
          <Button variant="secondary" size="sm" className="w-fit" onClick={goBack}>{t('leaving.denied.back', { name: first })}</Button>
        </div>
        {certificate && <div>{certificate}<Button className="mt-3 print:hidden" onClick={printIt}><Printer className="h-5 w-5" aria-hidden="true" />{t('leaving.done.print')}</Button></div>}
      </div>,
    )
  }

  const chip = (on: boolean, text: string, onClick: () => void) => (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={cn('rounded-full px-3.5 py-2 text-sm font-medium shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]', on ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]' : 'hover:bg-[rgb(var(--background-tertiary))]')}>
      {text}
    </button>
  )

  const summary = withTc ? t('leaving.sum', { number: number.trim(), name: first }) : t('leaving.sumNoTc', { name: first })
  const submit = () => { setProblem(null); leave.mutate() }

  const form = (
    <div className="flex min-w-0 max-w-xl flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="min-w-0">
          <b className="block text-base">{fullName}</b>
          <small className="text-[rgb(var(--text-secondary))]">{grade}{student.studentNumber ? ` · ${student.studentNumber}` : ''}</small>
        </div>
      </div>
      {problem && <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">{problem}</p>}
      <div role="group" aria-labelledby="leave-day" className="flex flex-col gap-2">
        <span id="leave-day" className="text-sm font-semibold">{t('leaving.lastDay')}</span>
        <div role="radiogroup" aria-labelledby="leave-day" className="flex flex-wrap gap-2">
          {chip(!picking && day === today, `${t('leaving.today')} · ${date(today)}`, () => { setPicking(false); setLastDay(today) })}
          {chip(!picking && day === dayBefore(today), `${t('leaving.yesterday')} · ${date(dayBefore(today))}`, () => { setPicking(false); setLastDay(dayBefore(today)) })}
          {chip(picking, t('leaving.pick'), () => setPicking(true))}
        </div>
        {picking && <DateInput label={t('leaving.lastDay')} value={day} onChange={setLastDay} calendarSystem={settings?.calendarSystem ?? 'gregorian'} max={today} today={today} />}
        <span className="text-xs text-[rgb(var(--text-secondary))]">{`${date(day)}. ${t('leaving.lastDayHelp')}`}</span>
      </div>
      <div role="group" aria-labelledby="leave-why" className="flex flex-col gap-2">
        <span id="leave-why" className="text-sm font-semibold">{t('leaving.why', { name: first })}</span>
        <div role="radiogroup" aria-labelledby="leave-why" className="flex flex-wrap gap-2">
          {LEAVE_REASONS.map((r) => <span key={r.key}>{chip(reason === r.key, t(`leaving.reason.${r.key}`), () => setReason(r.key))}</span>)}
        </div>
      </div>
      {certificateOn && (
        <section className="flex flex-col gap-4 border-t border-[rgb(var(--border-primary)/0.3)] pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="m-0 text-base font-semibold">{t('leaving.tc.title')}</h2>
            <span className="text-xs text-[rgb(var(--text-secondary))]">{t('leaving.tc.printed')}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('leaving.tc.number')} helperText={t('leaving.tc.numberHelp')}>
              <Input value={number} onChange={(e) => setNumber(e.target.value)} maxLength={40} data-clarity-mask="true" />
            </Field>
            <DateInput label={t('leaving.tc.date')} value={issueDate} onChange={setIssued} calendarSystem={settings?.calendarSystem ?? 'gregorian'} max={today} today={today} />
          </div>
          {dues && (
            <>
              <div role="status" className="flex gap-2.5 rounded-xl bg-[rgb(var(--state-warning-bg))] p-3 text-sm text-[rgb(var(--state-warning-fg))]">
                <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                <span><b>{owe}</b> {t('leaving.owe.body')}</span>
              </div>
              <Field label={t('leaving.override.label')} required helperText={whyLength > 0 && whyLength < OVERRIDE_MIN ? t('leaving.override.short', { n: label(whyLength) }) : t('leaving.override.help')} error={whyLength > 0 && whyLength < OVERRIDE_MIN ? t('leaving.override.short', { n: label(whyLength) }) : undefined}>
                <Textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={OVERRIDE_MAX} data-clarity-mask="true" />
              </Field>
              <p className="m-0 flex justify-between text-xs text-[rgb(var(--text-secondary))]"><span>{t('leaving.override.keep')}</span><span>{t('leaving.override.count', { n: label(whyLength) })}</span></p>
            </>
          )}
        </section>
      )}
      <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-primary)/0.3)] pt-4">
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{summary}</p>
        <Button type="button" onClick={submit} disabled={!ready} isLoading={leave.isPending} className="w-full sm:w-fit">
          <LogOut className="h-5 w-5" aria-hidden="true" />
          {t('leaving.go', { name: first })}
        </Button>
      </div>
    </div>
  )

  const offRows = [
    ['attendance', 'attendanceBody'],
    ['left', 'leftBody'],
    ['kept', 'keptBody'],
  ] as const

  return frame(
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_28rem]">
      {form}
      {certificate || (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-phone-subhead font-semibold">{t('leaving.off.title')}</h2>
          {offRows.map(([a, b]) => <div key={a}><b className="block text-sm">{t(`leaving.off.${a}`)}</b><span className="text-sm text-[rgb(var(--text-secondary))]">{t(`leaving.off.${b}`)}</span></div>)}
        </section>
      )}
    </div>,
  )
}
