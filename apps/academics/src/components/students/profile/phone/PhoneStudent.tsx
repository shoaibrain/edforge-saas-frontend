/**
 * E4 The student on a phone (/students/$studentId, #717 plan §4 B3): who the
 * student is, three actions (call a guardian, the family, take a payment),
 * then today (the day's mark, the class teacher, fees due) and this term
 * (attendance against 90 %, the published report card, a run of absences),
 * as the desktop record opens (S8-10, #915), and the record's sections as
 * focused screens. The tab strip, the chart and the overview table stay on
 * larger screens.
 *
 * Reads beyond the profile: the student's marked days and the attendance
 * trend the student list uses, the year's published result cards by
 * enrollment, the family (for its name and link), and with billing:view the
 * student's account and open invoices.
 */
import type { MouseEvent, ReactNode } from 'react'
import { CreditCard, House, Phone } from 'lucide-react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { Avatar, GroupedList, ListRow, MobilePageFrame, MoreMenu, Sparkline, lateSeverity, type MoreMenuItem } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useResourcePermissions } from '@edforge/abac'
import { useTakesPaymentFromRecord } from '../../../../lib/school/counter'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useStudentFamily } from '../../../../hooks/useFamily'
import { ATTENDANCE_TREND_DAYS, LOW_ATTENDANCE_THRESHOLD, callablePhone } from '../../../../lib/school/students'
import { ABSENT_RUN_DAYS, markTone, relationshipLabel } from '../../../../lib/school/studentRecord'
import type { AttendanceStatus } from '../../../../services/academics.service'
import { gradeName } from '../../../school/curriculum/labels'
import { usePush, type StudentSearch } from '../../../school/students/phone/push'
import { useRecordGlance } from '../useRecordGlance'
import { useFeesDue } from '../useFeesDue'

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
  const { t, formatNumber, attendanceStatusLabel } = useAcademicsI18n()
  const push = usePush()
  const schoolId = useActiveSchoolId() || ''
  const canBill = useResourcePermissions('billing').view
  const takes = useTakesPaymentFromRecord(schoolId)
  const settings = useSchoolSettings()
  const { today, format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)

  const family = useStudentFamily(student.studentId, schoolId)
  const fam = family.data?.family ?? null
  const glance = useRecordGlance(student)
  const { trend, mark, absentRun, report, home } = glance
  const g = (key: string, o?: Record<string, unknown>) => t(`studentProfile.glance.${key}`, o)

  const guardian = (student.guardians ?? []).find((g) => !!callablePhone(g))
  const tab = (to: StudentSearch['tab']) => push({ to: '/students/$studentId', params: { studentId: student.studentId }, search: { tab: to, ...(fromFamily ? { family: fromFamily } : {}) } })
  const back =
    fromFamily && fam?.id === fromFamily
      ? { label: fam.name, ...push({ to: '/students', search: { tab: 'families', family: fromFamily } }) }
      : { label: k('back'), ...push({ to: '/students', search: {} }) }
  const pay = `/finance/payments/record?studentId=${encodeURIComponent(student.studentId)}`
  const line = [
    // A student with no grade yet (not enrolled, or a partial record) still opens.
    student.currentGradeLevel ? gradeName(student.currentGradeLevel, t) : '',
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
      leading={<Avatar decorative name={student.fullName} src={personPicture('student', student.studentId)} size="xl" className="ring-0" />}
      chrome="pushed"
      back={back}
      trailing={more.length ? <MoreMenu label={k('more')} items={more} /> : undefined}
    >
      <nav aria-label={k('actions')} className="grid grid-cols-3 gap-3">
        {guardian?.phone && (
          <ActionTile href={`tel:${guardian.phone}`} icon={<Phone className="h-6 w-6" aria-hidden="true" />} label={k('call', { who: relationshipLabel(guardian.relationship, t).toLowerCase() })} />
        )}
        {fam && <ActionTile {...push({ to: '/students', search: { tab: 'families', family: fam.id } })} icon={<House className="h-6 w-6" aria-hidden="true" />} label={k('family')} />}
        {canBill && takes && <ActionTile href={pay} onClick={appLinkClick(pay)} icon={<CreditCard className="h-6 w-6" aria-hidden="true" />} label={k('takePayment')} />}
      </nav>

      <GroupedList header={g('today')}>
        {glance.canViewAttendance && mark !== undefined && (
          <ListRow title={g('attendance')} value={<span className={mark ? markTone(mark) : undefined}>{mark ? attendanceStatusLabel(mark as AttendanceStatus) : g('notMarked')}</span>} />
        )}
        {home?.teacherName && <ListRow title={g('classTeacher')} value={home.teacherName} />}
        {canBill && settings && <FeesRow studentId={student.studentId} settings={settings} today={today} />}
      </GroupedList>

      <GroupedList header={k('thisTerm')}>
        {trend ? (
          <ListRow
            title={k('attendance')}
            subtitle={
              <span className={trend.rate < LOW_ATTENDANCE_THRESHOLD ? WARN : undefined}>
                {k('attendanceLine', { rate: formatNumber(Math.min(100, Math.round(trend.rate))), count: trend.absentDays, absent: formatNumber(trend.absentDays), days: formatNumber(ATTENDANCE_TREND_DAYS) })}
              </span>
            }
            value={trend.series.length > 1 ? <Sparkline values={trend.series} tone="academics" label={k('attendanceTrend', { rate: formatNumber(Math.round(trend.rate)) })} /> : undefined}
          />
        ) : (
          <ListRow title={k('attendance')} subtitle={k('noAttendance')} />
        )}
        {report !== undefined &&
          (report ? (
            <ListRow
              title={g('reportCard')}
              value={g('published')}
              subtitle={[report.publishedAt ? format(report.publishedAt, 'medium') : '', report.overallGrade || report.division || ''].filter(Boolean).join(' · ') || undefined}
              {...tab('results')}
            />
          ) : (
            <ListRow title={g('reportCard')} value={g('notPublished')} />
          ))}
        {glance.canViewAttendance && absentRun !== undefined && (
          <ListRow
            title={g('absentRun', { days: formatNumber(ABSENT_RUN_DAYS) })}
            value={absentRun >= ABSENT_RUN_DAYS ? <span className={DANGER}>{g('yesDays', { count: absentRun, value: formatNumber(absentRun) })}</span> : g('no')}
          />
        )}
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

function FeesRow({ studentId, settings, today }: { studentId: string; settings: ResolvedSettings; today: string }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const { loading, owed, late, hasAccount } = useFeesDue(studentId, today)
  const takes = useTakesPaymentFromRecord(useActiveSchoolId() || '')
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  if (loading) return null
  // Someone who takes no payment opens the account instead of the counter.
  const pay = takes ? `/finance/payments/record?studentId=${encodeURIComponent(studentId)}` : `/finance/accounts/${encodeURIComponent(studentId)}`
  return (
    <ListRow
      title={t('studentProfile.glance.feesDue')}
      subtitle={
        owed > 0 ? (
          <span className={late && lateSeverity(late.days) === 'danger' ? DANGER : WARN}>
            {[k('owed', { amount: formatWhole(owed) }), late ? k('late', { count: late.days, value: formatNumber(late.days) }) : ''].filter(Boolean).join(' · ')}
          </span>
        ) : (
          k(hasAccount ? 'nothingOwed' : 'noAccount')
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
