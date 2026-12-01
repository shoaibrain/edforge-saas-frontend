/**
 * E4 The student on a phone (/students/$studentId, #717 plan §4 B3): who the
 * student is, three actions (call a guardian, the family, take a payment),
 * this term at a glance (attendance, the latest published results, fees) and
 * the record's sections as focused screens. The tab strip, the chart and the
 * overview table stay on larger screens.
 *
 * Reads beyond the profile: the attendance trend the student list uses, the
 * year's published result cards by enrollment, the family (for its name and
 * link), and with billing:view the student's account and open invoices.
 */
import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { CreditCard, House, Phone } from 'lucide-react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { Avatar, GroupedList, ListRow, MobilePageFrame, MoreMenu, Sparkline, lateSeverity, type MoreMenuItem } from '@edforge/ui'
import { useResourcePermissions } from '@edforge/abac'
import { addIsoDays, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useStudentAccounts, useStudentPayables } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useStudentFamily } from '../../../../hooks/useFamily'
import { useStudentTrends } from '../../../school/gradebook/useStudentRates'
import { LOW_ATTENDANCE_WINDOW_DAYS } from '../../../../lib/school/students'
import { lateInvoices } from '../../../../lib/school/families'
import { gradeName } from '../../../school/curriculum/labels'
import { usePush, type StudentSearch } from '../../../school/students/phone/push'
import { headline, usePublishedCards } from './results'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
const DANGER = 'text-[rgb(var(--state-danger-fg))]'

export interface PhoneStudentProps {
  student: StudentProfileResponseDto
  /** The family the record was opened from: the back goes there. */
  fromFamily?: string
  /** The profile's own actions, through the page's existing dialogs. */
  more: MoreMenuItem[]
}

export function PhoneStudent({ student, fromFamily, more }: PhoneStudentProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const push = usePush()
  const schoolId = useActiveSchoolId() || ''
  const canBill = useResourcePermissions('billing').view
  const settings = useSchoolSettings()
  const { today, format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)

  const family = useStudentFamily(student.studentId, schoolId)
  const fam = family.data?.family ?? null
  const ids = useMemo(() => [student.studentId], [student.studentId])
  const { trends } = useStudentTrends(schoolId, ids, addIsoDays(today, -LOW_ATTENDANCE_WINDOW_DAYS), today)
  const trend = trends.get(student.studentId)
  const results = usePublishedCards(student.currentEnrollment?.enrollmentId)
  const latest = results.cards.at(-1)
  const before = results.cards.at(-2)

  const guardian = (student.guardians ?? []).find((g) => !!g.phone)
  const tab = (to: StudentSearch['tab']) => push({ to: '/students/$studentId', params: { studentId: student.studentId }, search: { tab: to, ...(fromFamily ? { family: fromFamily } : {}) } })
  const back =
    fromFamily && fam?.id === fromFamily
      ? { label: fam.name, ...push({ to: '/students', search: { tab: 'families', family: fromFamily } }) }
      : { label: k('back'), ...push({ to: '/students', search: {} }) }
  const pay = `/finance/payments/record?studentId=${encodeURIComponent(student.studentId)}`
  const line = [
    gradeName(student.currentGradeLevel, t),
    student.studentNumber ? t('studentsModule.phone.number', { number: student.studentNumber }) : '',
    student.emisStudentId ? k('emis', { id: student.emisStudentId }) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const classrooms = student.classrooms ?? []
  const since = student.currentEnrollment?.enrollmentDate

  return (
    <MobilePageFrame
      title={student.fullName}
      subtitle={line}
      leading={<Avatar name={student.fullName} size="xl" className="ring-0" />}
      chrome="pushed"
      back={back}
      trailing={more.length ? <MoreMenu label={k('more')} items={more} /> : undefined}
    >
      <nav aria-label={k('actions')} className="grid grid-cols-3 gap-3">
        {guardian?.phone && (
          <ActionTile href={`tel:${guardian.phone}`} icon={<Phone className="h-6 w-6" aria-hidden="true" />} label={k('call', { who: relationship(guardian.relationship, t).toLowerCase() })} />
        )}
        {fam && <ActionTile {...push({ to: '/students', search: { tab: 'families', family: fam.id } })} icon={<House className="h-6 w-6" aria-hidden="true" />} label={k('family')} />}
        {canBill && <ActionTile href={pay} onClick={appLinkClick(pay)} icon={<CreditCard className="h-6 w-6" aria-hidden="true" />} label={k('takePayment')} />}
      </nav>

      <GroupedList header={k('thisTerm')}>
        {trend && trend.totalDays > 0 ? (
          <ListRow
            title={k('attendance')}
            subtitle={k('attendanceLine', { rate: formatNumber(Math.min(100, Math.round(trend.rate))), count: trend.absentDays, absent: formatNumber(trend.absentDays), days: formatNumber(LOW_ATTENDANCE_WINDOW_DAYS) })}
            value={trend.series.length > 1 ? <Sparkline values={trend.series} tone="academics" label={k('attendanceTrend', { rate: formatNumber(Math.round(trend.rate)) })} /> : undefined}
          />
        ) : (
          <ListRow title={k('attendance')} subtitle={k('noAttendance')} />
        )}
        {latest && (
          <ListRow
            title={k('results')}
            subtitle={resultLine(latest, before, t, formatNumber)}
            {...tab('results')}
          />
        )}
        {canBill && settings && <FeesRow studentId={student.studentId} settings={settings} today={today} />}
      </GroupedList>

      <GroupedList header={k('records')}>
        <ListRow title={k('classes')} value={classrooms.length ? k('classCount', { count: classrooms.length, value: formatNumber(classrooms.length) }) : undefined} {...tab('classes')} />
        <ListRow title={k('profile')} {...tab('profile')} />
        <ListRow title={k('guardians')} value={formatNumber((student.guardians ?? []).length)} {...tab('family')} />
        <ListRow title={k('enrollment')} value={since ? k('since', { date: format(since, 'medium') }) : undefined} {...tab('enrollment')} />
        <ListRow title={k('documents')} {...tab('documents')} />
      </GroupedList>
    </MobilePageFrame>
  )
}

function resultLine(latest: Parameters<typeof headline>[0], before: Parameters<typeof headline>[0] | undefined, t: (k: string, o?: Record<string, unknown>) => string, n: (v: number) => string): string {
  const now = headline(latest)
  const fig = now.kind === 'gpa' ? t('studentsModule.phone.student.gpa', { value: n(now.value) }) : t('studentsModule.phone.student.pct', { value: n(now.value) })
  const parts = [fig, latest.overallGrade || latest.division || '']
  if (before) {
    const was = headline(before)
    if (was.kind === now.kind && was.value !== now.value) parts.push(t(`studentsModule.phone.student.${now.value > was.value ? 'upFrom' : 'downFrom'}`, { value: n(was.value) }))
  }
  return parts.filter(Boolean).join(' · ')
}

function FeesRow({ studentId, settings, today }: { studentId: string; settings: ResolvedSettings; today: string }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const accounts = useStudentAccounts(schoolId, { studentId })
  const account = accounts.data?.find((a) => a.studentId === studentId)
  const owed = account?.balance ?? 0
  const payables = useStudentPayables(schoolId, owed > 0 ? studentId : null)
  const late = payables.data ? lateInvoices(payables.data.openInvoices.filter((i) => !!i.dueDate) as { dueDate: string }[], today) : null
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  if (accounts.isLoading) return null
  const pay = `/finance/payments/record?studentId=${encodeURIComponent(studentId)}`
  return (
    <ListRow
      title={k('fees')}
      subtitle={
        owed > 0 ? (
          <span className={late && lateSeverity(late.days) === 'danger' ? DANGER : WARN}>
            {[k('owed', { amount: formatWhole(owed) }), late ? k('late', { count: late.days, value: formatNumber(late.days) }) : ''].filter(Boolean).join(' · ')}
          </span>
        ) : (
          k(account ? 'nothingOwed' : 'noAccount')
        )
      }
      href={pay}
      onPress={() => navigateApp(pay)}
    />
  )
}

function ActionTile({ icon, label, href, onPress, onClick }: { icon: ReactNode; label: string; href: string; onPress?: () => void; onClick?: (e: MouseEvent) => void }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (onClick) return onClick(e)
        if (onPress && !e.metaKey && !e.ctrlKey) {
          e.preventDefault()
          onPress()
        }
      }}
      className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-[rgb(var(--background-secondary))] px-2 py-3 text-center text-base font-semibold text-[rgb(var(--tint))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
    >
      {icon}
      <span className="leading-tight">{label}</span>
    </a>
  )
}

function relationship(r: string, t: (k: string) => string): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}
