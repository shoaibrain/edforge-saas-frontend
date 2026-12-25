/**
 * The student record opens on today, then the term (S8-10, #915, P-2 board
 * "8 · The full record"): Today (the day's mark, the class teacher, and fees
 * due for a billing role) and This term (attendance against 90 %, the latest
 * published report card, a run of absences) on the left; the classroom and
 * the family on the right. A figure the reads can't give is left out.
 */
import type { ReactNode } from 'react'
import { Phone } from 'lucide-react'
import { lateSeverity } from '@edforge/ui'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import { useTakesPaymentFromRecord } from '../../../lib/school/counter'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { appLinkClick } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ATTENDANCE_TREND_DAYS, LOW_ATTENDANCE_THRESHOLD } from '../../../lib/school/students'
import { GuardianContactMarker } from './GuardianContactMarker'
import { ABSENT_RUN_DAYS, markTone, relationshipLabel } from '../../../lib/school/studentRecord'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useDayStatus } from '../../../hooks/useDayStatus'
import { gradeLabel } from '../../classrooms/people/PeopleViews'
import type { AttendanceStatus } from '../../../services/academics.service'
import { type RecordGlance as Glance } from './useRecordGlance'
import { useFeesDue } from './useFeesDue'

const OK = 'text-[rgb(var(--state-success-fg))]'
const WARN = 'text-[rgb(var(--state-warning-fg))]'
const DANGER = 'text-[rgb(var(--state-danger-fg))]'
const MUTED = 'text-[rgb(var(--text-secondary))]'

function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-xl border border-[rgb(var(--border-primary)/0.6)] bg-surface-secondary p-4 shadow-sm">
      <h3 id={id} className="mb-1 text-sm font-semibold text-text-primary">
        {title}
      </h3>
      {children}
    </section>
  )
}

function Row({ label, value, caption, tone }: { label: string; value: ReactNode; caption?: ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0">
      <dt className="text-sm text-text-secondary">{label}</dt>
      <dd className="min-w-0 text-right">
        <span className={`text-sm font-semibold ${tone ?? 'text-text-primary'}`}>{value}</span>
        {caption && <span className="block text-xs text-text-tertiary">{caption}</span>}
      </dd>
    </div>
  )
}

export function RecordGlance({ student, glance }: { student: StudentProfileResponseDto; glance: Glance }) {
  const { t, formatNumber, attendanceStatusLabel } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const canBill = !!usePermission('view', 'billing', schoolId)
  const settings = useSchoolSettings()
  const { today, format } = useSchoolDate()
  const g = (key: string, o?: Record<string, unknown>) => t(`studentProfile.glance.${key}`, o)
  const { mark, absentRun, trend, report, home, window } = glance
  const day = useDayStatus(schoolId, today, glance.canViewAttendance && !mark)
  const headlineRate = trend ? (trend.markedRate !== undefined ? trend.markedRate : trend.rate) : null
  const rate = headlineRate != null ? Math.min(100, Math.round(headlineRate)) : null
  const coverageText =
    trend?.coveragePct != null
      ? g('coveragePct', { pct: formatNumber(Math.round(trend.coveragePct)) })
      : trend?.recordedDays != null && trend?.expectedDays != null
        ? g('coverageDays', { recorded: formatNumber(trend.recordedDays), expected: formatNumber(trend.expectedDays) })
        : null
  const coverageWarn = trend?.coveragePct != null && trend.coveragePct < 100
  const windowRange = window?.isTerm ? `${format(window.from, 'monthDay')} – ${format(window.to, 'monthDay')}` : null
  const guardians = student.guardians ?? []
  const classCount = student.classrooms?.length ?? 0
  const grade = student.currentEnrollment?.gradeLevel ?? student.currentGradeLevel

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="record-glance">
      <div className="flex flex-col gap-4">
        <Panel id="glance-today" title={g('today')}>
          <dl>
            {glance.canViewAttendance && mark !== undefined && (
              <Row
                label={g('attendance')}
                value={mark ? attendanceStatusLabel(mark as AttendanceStatus) : day?.school === false ? (day.name ?? t('p5.classroom.attendance.noSchool')) : g('notMarked')}
                tone={mark ? markTone(mark) : MUTED}
                caption={!mark && day?.school === false && day.name ? t('p5.classroom.attendance.noSchool') : undefined}
              />
            )}
            {home?.teacherName && <Row label={g('classTeacher')} value={home.teacherName} />}
            {canBill && settings && <FeesDueRow studentId={student.studentId} settings={settings} today={today} />}
          </dl>
        </Panel>
        <Panel id="glance-term" title={g('thisTerm')}>
          <dl>
            {glance.canViewAttendance && (rate != null || !glance.trendLoading) && (
              <Row
                label={g('attendance')}
                value={rate != null ? `${formatNumber(rate)}%` : g('noAttendance')}
                tone={rate == null ? MUTED : rate < LOW_ATTENDANCE_THRESHOLD ? WARN : OK}
                caption={
                  rate != null ? (
                    <>
                      <span>
                        {windowRange
                          ? `${windowRange} · ${rate < LOW_ATTENDANCE_THRESHOLD ? `below ${formatNumber(LOW_ATTENDANCE_THRESHOLD)}%` : `at or above ${formatNumber(LOW_ATTENDANCE_THRESHOLD)}%`}`
                          : g(rate < LOW_ATTENDANCE_THRESHOLD ? 'belowMark' : 'atMark', {
                              days: formatNumber(ATTENDANCE_TREND_DAYS),
                              target: formatNumber(LOW_ATTENDANCE_THRESHOLD),
                            })}
                      </span>
                      {coverageText && (
                        <span className={`block ${coverageWarn ? WARN : 'text-text-tertiary'}`}>{coverageText}</span>
                      )}
                    </>
                  ) : undefined
                }
              />
            )}
            {report !== undefined && (
              <Row
                label={g('reportCard')}
                value={report ? g('published') : g('notPublished')}
                tone={report ? OK : MUTED}
                caption={report?.publishedAt ? format(report.publishedAt, 'medium') : undefined}
              />
            )}
            {glance.canViewAttendance && absentRun !== undefined && (
              <Row
                label={g('absentRun', { days: formatNumber(ABSENT_RUN_DAYS) })}
                value={absentRun >= ABSENT_RUN_DAYS ? g('yesDays', { count: absentRun, value: formatNumber(absentRun) }) : g('no')}
                tone={absentRun >= ABSENT_RUN_DAYS ? DANGER : undefined}
                caption={windowRange ?? g('lastDays', { days: formatNumber(ATTENDANCE_TREND_DAYS) })}
              />
            )}
          </dl>
        </Panel>
      </div>
      <div className="flex flex-col gap-4">
        <Panel id="glance-classroom" title={g('classroom')}>
          {home ? (
            <div className="py-2">
              <p className="text-base font-semibold text-text-primary">{home.name}</p>
              {home.teacherName && <p className="text-sm text-text-secondary">{g('teacherLine', { name: home.teacherName })}</p>}
            </div>
          ) : classCount > 0 ? (
            // Subject classes only: no one classroom to name, so the grade and the classes, never "not in a classroom" (#1051).
            <div className="py-2">
              {grade && <p className="text-base font-semibold text-text-primary">{gradeLabel(grade, t)}</p>}
              <p className="text-sm text-text-secondary">{t('studentsModule.phone.student.classCount', { count: classCount, value: formatNumber(classCount) })}</p>
            </div>
          ) : (
            <p className="py-2 text-sm text-text-secondary">{t('studentsModule.phone.student.noClasses')}</p>
          )}
        </Panel>
        <Panel id="glance-family" title={g('family')}>
          {guardians.length ? (
            <ul>
              {guardians.map((gd, i) => {
                const name = `${gd.firstName} ${gd.lastName}`.trim()
                return (
                  <li key={gd.guardianId ?? i} className="flex items-center justify-between gap-4 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-text-primary">{name}</span>
                      <span className="block text-xs text-text-tertiary">{relationshipLabel(gd.relationship, t)}</span>
                    </span>
                    {gd.phone &&
                      (gd.contactRestricted ? (
                        <GuardianContactMarker guardian={gd} className="shrink-0" />
                      ) : (
                        <a href={`tel:${gd.phone}`} aria-label={g('call', { name })} className="inline-flex shrink-0 items-center gap-1.5 text-sm text-[rgb(var(--action-secondary-fg))] hover:underline">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {gd.phone}
                        </a>
                      ))}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-2 text-sm text-text-secondary">{g('noGuardians')}</p>
          )}
        </Panel>
      </div>
    </div>
  )
}

function FeesDueRow({ studentId, settings, today }: { studentId: string; settings: ResolvedSettings; today: string }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const fees = useFeesDue(studentId, today)
  const takes = useTakesPaymentFromRecord(useActiveSchoolId() || '')
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)
  if (fees.loading) return null
  const pay = `/finance/payments/record?studentId=${encodeURIComponent(studentId)}`
  return (
    <Row
      label={t('studentProfile.glance.feesDue')}
      value={fees.owed > 0 ? k('owed', { amount: formatWhole(fees.owed) }) : k(fees.hasAccount ? 'nothingOwed' : 'noAccount')}
      tone={fees.owed > 0 ? (fees.late && lateSeverity(fees.late.days) === 'danger' ? DANGER : WARN) : MUTED}
      caption={
        fees.owed > 0 && (fees.late || takes) ? (
          <>
            {fees.late ? k('late', { count: fees.late.days, value: formatNumber(fees.late.days) }) : ''}
            {fees.late && takes ? ' · ' : ''}
            {takes && (
              <a href={pay} onClick={appLinkClick(pay)} className="text-[rgb(var(--action-secondary-fg))] hover:underline">
                {t('studentsModule.phone.student.takePayment')}
              </a>
            )}
          </>
        ) : undefined
      }
    />
  )
}
