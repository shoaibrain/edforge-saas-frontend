/**
 * Profile › Overview, as on the canvas. Left: This week (a card per day:
 * working, leave or day off, and the classes that day), Classrooms (how full
 * each is, a link into Academics) and Leave this year by type. Right: About,
 * Login and roles, Recent. Figures the server doesn't keep yet carry a
 * "needs backend" / "needs policy" marker instead of a made-up number.
 */
import { shownEmail } from '@edforge/types'
import type { ReactNode } from 'react'
import type { LeaveRequestResponseDto, PeopleAuditEventDto } from '@aibrains/shared-types'
import { KeyRound } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, periodClockLabel, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, WeekTimetable, cn, weekFromMeetings } from '@edforge/ui'
import { addDays, covers, isTaken, leaveSeries, leaveTypeKey, staffCode, workingDaysOff, type PersonRow } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { useClassPeriods, useWeekClosures } from '../../hooks/useWeekClosures'
import { useActiveSchoolId } from '../../stores/app.store'
import { Chip, Tile } from '../people-ui/parts'
import { HeadLink, Legend, PCard, SeriesBar } from '../people-ui/kit'
import { eventText } from '../people-ui/audit'
import { SERIES_FILL, SOFT } from '../people-ui/tones'

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-[rgb(var(--text-secondary))]">{label}</dt>
      <dd className="min-w-0 text-[rgb(var(--text-primary))]">{children}</dd>
    </div>
  )
}

const Quiet = ({ children }: { children: ReactNode }) => <span className="block text-xs text-[rgb(var(--text-tertiary))]">{children}</span>

export function ProfileSummary({ row, leaves, yearStart, yearName, schoolDays, schoolName, audit, rows, canManage, confidential = true, onTab, onEdit, onLoginAction }: {
  row: PersonRow
  /** This person's leave requests. */
  leaves: readonly LeaveRequestResponseDto[]
  yearStart?: string
  yearName?: string
  schoolDays: readonly number[]
  schoolName?: string
  /** The school's people changes; this person's are picked out. */
  audit: readonly PeopleAuditEventDto[]
  rows: readonly PersonRow[]
  canManage: boolean
  /**
   * Confidential details: leave this year, personal phone and address, date of
   * birth, emergency contacts. Off for a colleague who is not a lead (16 Dec):
   * About keeps the staff ID and the work email.
   */
  confidential?: boolean
  onTab: (tab: 'work' | 'leave' | 'records' | 'access' | 'history') => void
  onEdit?: () => void
  onLoginAction?: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange, today } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const n = (v: number) => localDigits(v, i18n.language)
  const s = row.staff
  const contacts = (s as { emergencyContacts?: Array<{ name: string; relationship?: string; phone?: string }> }).emergencyContacts ?? []
  const address = s.addresses?.[0]
  const typeName = (k: string) => t(leaveTypeKey(k, archetype))

  // This week, starting on the school's first day (Sunday where Sunday is a school day).
  const weekStart = schoolDays.includes(0) ? 0 : 1
  const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay()
  const first = addDays(today, -((dow(today) - weekStart + 7) % 7))
  const week = Array.from({ length: 7 }, (_, i) => addDays(first, i))
  // A holiday in the week is a day off too, by its name (#1051).
  const schoolId = useActiveSchoolId()
  const closed = useWeekClosures(schoolId, week[0], week[6])
  const classPeriods = useClassPeriods(row.teaching.classrooms.some((c) => c.meetings?.length) ? schoolId : null)
  // Every classroom this person teaches by day and period; one they support is marked (#1051).
  const teachingWeek = weekFromMeetings(
    row.teaching.classrooms.map((c) => ({
      title: [c.courseName, c.sectionNumber ?? c.sectionIdentifier].filter(Boolean).join(' '),
      support: !!c.primaryTeacherId && c.primaryTeacherId !== row.id,
      meetings: c.meetings ?? [],
    })),
    classPeriods,
    schoolDays,
    (weekday) => weekdayName(weekday, i18n.language, 'short'),
    (time) => localDigits(periodClockLabel(time, i18n.language), i18n.language),
  )
  const taken = leaves.filter((l) => isTaken(l.status))
  const timetabled = row.teaching.classrooms.some((c) => c.meetings?.length)
  const classesOn = (d: string) => row.teaching.classrooms.reduce((sum, c) => sum + (c.meetings ?? []).filter((m) => m.dayOfWeek === dow(d)).length, 0)
  const offNames = week.filter((d) => !schoolDays.includes(dow(d))).map((d) => format(d, 'weekday').split(',')[0])

  // Leave this year, by type.
  const from = yearStart ?? `${today.slice(0, 4)}-01-01`
  const byType = new Map<string, number>()
  for (const l of taken.filter((x) => x.endDate >= from && x.startDate <= today)) {
    byType.set(l.leaveType, (byType.get(l.leaveType) ?? 0) + workingDaysOff(l, schoolDays, from, today < l.endDate.slice(0, 10) ? today : l.endDate))
  }
  const total = [...byType.values()].reduce((a, b) => a + b, 0)

  const mine = audit.filter((e) => e.subject.staffId === row.id || (!!s.userId && e.subject.userId === s.userId)).slice(0, 4)
  const rooms = row.teaching.classrooms

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-5">
        {row.onStaff && (
          <PCard
            title={t('profile.week.title')}
            caption={offNames.length ? t('profile.week.caption', { range: formatRange(week[0], week[6], 'monthDay'), off: offNames.join(', ') }) : t('profile.week.captionAll', { range: formatRange(week[0], week[6], 'monthDay') })}
            bodyClassName="flex flex-col gap-3 p-4"
          >
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {week.map((d) => {
                const isToday = d === today
                const notYet = !!s.hireDate && d < s.hireDate.slice(0, 10)
                const holiday = closed.has(d)
                const off = !notYet && (!schoolDays.includes(dow(d)) || holiday)
                const leave = off ? undefined : taken.find((l) => covers(l, d))
                const classes = classesOn(d)
                const day = format(d, 'weekday').split(',')[0].slice(0, 3)
                const num = format(d, 'monthDay').match(/[\d०-९]+/)?.[0] ?? ''
                return (
                  <li
                    key={d}
                    aria-current={isToday ? 'date' : undefined}
                    className={cn(
                      'flex min-h-24 flex-col gap-1 rounded-xl px-3 py-2.5',
                      off || notYet ? 'shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]' : leave ? SOFT.neutral : 'bg-[rgb(var(--background-tertiary)/0.5)]',
                      isToday && 'shadow-[inset_0_0_0_2px_rgb(var(--area-people))]',
                    )}
                  >
                    <span className="text-xs font-bold uppercase tracking-wide opacity-80">{day} {num}{isToday && <> · {t('profile.week.today')}</>}</span>
                    <b className="text-sm font-semibold">{notYet ? t('profile.week.notStarted') : off ? (holiday ? (closed.get(d) ?? t('profile.week.dayOff')) : t('profile.week.dayOff')) : leave ? typeName(leave.leaveType) : t('profile.week.working')}</b>
                    {!off && !notYet && (timetabled ? <span className="text-xs opacity-80">{t('profile.week.classes', { count: classes, n: n(classes) })}</span> : leave && d < today ? <span className="text-xs opacity-80">{t('profile.week.recorded')}</span> : null)}
                  </li>
                )
              })}
            </ol>
          </PCard>
        )}

        {row.onStaff && teachingWeek.cells.length > 0 && (
          <PCard title={t('profile.week.timetable')} bodyClassName="p-3">
            <WeekTimetable label={t('profile.week.timetable')} {...teachingWeek} supportLabel={t('profile.week.support')} />
          </PCard>
        )}

        {row.readiness.classrooms !== null && (
          <PCard
            title={t('profile.summary.classrooms')}
            caption={rooms.length ? (yearName ? t('profile.rooms.caption', { year: yearName, n: n(rooms.length), students: n(row.teaching.students) }) : t('profile.rooms.captionNoYear', { n: n(rooms.length), students: n(row.teaching.students) })) : undefined}
            aside={rooms.length ? <HeadLink onClick={() => onTab('work')}>{t('profile.rooms.all')}</HeadLink> : canManage ? <HeadLink onClick={() => onTab('work')}>{t('profile.summary.assign')}</HeadLink> : undefined}
          >
            {rooms.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('profile.summary.noClassrooms')}</p>
            ) : (
              <>
                <ul className="divide-y divide-[rgb(var(--border-secondary))]">
                  {rooms.map((c) => {
                    const students = c.currentEnrollment ?? c.enrolledCount ?? c.studentCount
                    const id = c.sectionIdentifier ?? c.sectionNumber
                    return (
                      <li key={c.sectionId} className="flex items-center gap-3.5 px-4 py-3">
                        <Tile tone="neutral"><b className="text-sm font-bold">Aa</b></Tile>
                        <span className="min-w-0 flex-1">
                          <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{[c.courseName ?? c.courseCode, c.gradeLevel].filter(Boolean).join(' ')}</b>
                          <span className="block text-xs text-[rgb(var(--text-secondary))]">{id ? t(/section|सेक्सन/i.test(id) ? 'profile.rooms.lineNamed' : 'profile.rooms.line', { id, n: n(students ?? 0) }) : t('profile.rooms.lineNoId', { n: n(students ?? 0) })}</span>
                        </span>
                        {students !== undefined && c.maxEnrollment ? (
                          <span className="hidden items-center gap-2.5 sm:flex" role="img" aria-label={t('profile.rooms.fill', { n: n(students), max: c.maxEnrollment == null ? c.maxEnrollment : n(c.maxEnrollment) })}>
                            <span className="block h-1.5 w-20 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
                              <span className="block h-full rounded-full bg-[rgb(var(--area-people))]" style={{ width: `${Math.min(100, (students / c.maxEnrollment) * 100)}%` }} />
                            </span>
                            <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{n(students)} / {n(c.maxEnrollment)}</span>
                          </span>
                        ) : null}
                        <HeadLink href={`/academics/classrooms/${c.sectionId}`}>{t('profile.rooms.open')}</HeadLink>
                      </li>
                    )
                  })}
                </ul>
                {row.teaching.periods !== null && (
                  <div className="flex items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 text-xs text-[rgb(var(--text-secondary))]">
                    <span>{t('profile.rooms.periodsN', { n: n(row.teaching.periods) })}</span>
                  </div>
                )}
              </>
            )}
          </PCard>
        )}

        {confidential && (
        <PCard
          title={t('profile.summary.leaveYear')}
          caption={yearName ? t('profile.leaveCard.caption', { year: yearName, count: total, n: n(total) }) : t('profile.leaveCard.captionNoYear', { count: total, n: n(total) })}
          aside={<HeadLink onClick={() => onTab('leave')}>{t('profile.leaveCard.all')}</HeadLink>}
          bodyClassName="flex flex-col gap-3 px-4 py-4"
        >
          <SeriesBar
            label={[...byType].map(([k, v]) => `${typeName(k)} ${v}`).join(', ') || t('profile.summary.noLeave')}
            parts={[...byType].map(([k, v]) => ({ value: v, fill: SERIES_FILL[leaveSeries(k)] }))}
          />
          {total === 0 ? (
            <p className="text-xs text-[rgb(var(--text-secondary))]">{t('profile.summary.noLeave')}</p>
          ) : (
            <Legend items={[...byType].map(([k, v]) => ({ fill: SERIES_FILL[leaveSeries(k)], label: typeName(k), count: t('profile.summary.days', { count: v, n: n(v) }) }))} />
          )}
        </PCard>
        )}
      </div>

      <aside className="flex flex-col gap-5">
        <PCard title={t('profile.summary.about')} aside={canManage && onEdit ? <HeadLink onClick={onEdit}>{t('profile.aboutCard.edit')}</HeadLink> : undefined} bodyClassName="px-4 py-3">
          <dl>
            <Line label={t('profile.aboutCard.staffId')}><span className="font-mono text-xs">{staffCode(s) ?? '—'}</span></Line>
            {confidential && <Line label={t('profile.about.phone')}>{s.phone ? <a className="hover:underline" href={`tel:${s.phone.replace(/\s+/g, '')}`}>{s.phone}</a> : <span className="text-[rgb(var(--state-warning-fg))]">{t('profile.about.none')}</span>}</Line>}
            <Line label={t('profile.about.email')}>{s.email ? <a className="break-all hover:underline" href={`mailto:${s.email}`}>{s.email}</a> : '—'}</Line>
            {confidential && address && (
              <Line label={t('profile.aboutCard.address')}>
                {[address.wardNumber && `Ward ${address.wardNumber}`, address.streetNumberName, address.municipality ?? address.city].filter(Boolean).join(', ') || '—'}
                {(address.district || address.province) && <Quiet>{[address.district, address.province].filter(Boolean).join(', ')}</Quiet>}
              </Line>
            )}
            {confidential && (<>
            <Line label={t('profile.about.born')}>
              {s.birthDate ? <>{format(s.birthDate, 'medium')}{canManage && <Quiet>{t('profile.aboutCard.adminOnly')}</Quiet>}</> : <span className="text-[rgb(var(--state-warning-fg))]">{t('profile.about.none')}</span>}
            </Line>
            <Line label={t('profile.about.emergency')}>
              {contacts.length ? contacts.slice(0, 2).map((c, i) => (
                <span key={i} className="block">
                  {[c.name, c.relationship].filter(Boolean).join(', ')}
                  {c.phone && <Quiet>{c.phone}</Quiet>}
                </span>
              )) : <span className="text-[rgb(var(--text-tertiary))]">{t('profile.about.none')}</span>}
            </Line>
            </>)}
          </dl>
        </PCard>

        {canManage && (
          <PCard title={t('profile.loginCard.title')} aside={<HeadLink onClick={() => onTab('access')}>{t('profile.loginCard.manage')}</HeadLink>} bodyClassName="flex flex-col gap-3 px-4 py-4">
            {row.login !== 'active' && (
              <div className={cn('flex items-start gap-3 rounded-xl px-3.5 py-3 text-sm leading-5', SOFT.warning)}>
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {row.login === 'invited' ? (
                    <><b className="font-semibold">{row.account?.lastInvitedAt ? t('profile.loginCard.invited', { when: daysAgo(t, row.account.lastInvitedAt, today, i18n.language) }) : t('profile.loginCard.invitedNoDate')}</b> {t('profile.loginCard.invitedMore')}</>
                  ) : row.login === 'disabled' ? (
                    <b className="font-semibold">{t('profile.loginCard.disabled')}</b>
                  ) : (
                    <><b className="font-semibold">{t('profile.loginCard.none')}</b> {t('profile.loginCard.noneMore')}</>
                  )}
                </span>
              </div>
            )}
            <dl>
              {row.login === 'active' && (
                <Line label={t('ready.fact.login')}>
                  {row.account?.lastLoginAt ? t('profile.loginCard.active', { when: daysAgo(t, row.account.lastLoginAt, today, i18n.language) }) : t('profile.loginCard.activeNoDate')}
                  {typeof row.account?.mfaEnabled === 'boolean' && <Quiet>{row.account.mfaEnabled ? t('profile.loginCard.twoStepOn') : t('profile.loginCard.twoStepOff')}</Quiet>}
                </Line>
              )}
              {shownEmail(s.email) && <Line label={t('profile.loginCard.email')}><span className="break-all">{shownEmail(s.email)}</span></Line>}
              {!!row.account?.roles.length && (
                <Line label={t('profile.loginCard.at', { school: schoolName ?? '' })}>
                  <span className="flex flex-wrap gap-1.5">{row.account.roles.map((r) => <Chip key={r} tone="neutral">{t(`lifecycle.schoolRole.${r}`, { defaultValue: r })}</Chip>)}</span>
                </Line>
              )}
            </dl>
            {onLoginAction && (row.login === 'invited' || row.login === 'none') && (
              <span className="flex flex-wrap gap-2">
                <button type="button" onClick={onLoginAction} className="inline-flex h-9 items-center rounded-lg bg-[rgb(var(--action-primary-bg))] px-3.5 text-sm font-semibold text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]">
                  {row.login === 'invited' ? t('profile.loginCard.sendNew') : t('profile.card.give')}
                </button>
                {/* Edit keeps the email read-only once there is a login, so this is offered before one only. */}
                {onEdit && row.login === 'none' && <button type="button" onClick={onEdit} className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--border-primary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">{t('profile.loginCard.changeEmail')}</button>}
              </span>
            )}
          </PCard>
        )}

        {canManage && (
          <PCard title={t('profile.recentCard.title')} aside={<HeadLink onClick={() => onTab('history')}>{t('profile.recentCard.full')}</HeadLink>}>
            {mine.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('profile.recentCard.none')}</p>
            ) : (
              <ol className="divide-y divide-[rgb(var(--border-secondary))] text-sm">
                {mine.map((e) => {
                  const actor = rows.find((r) => r.staff.userId === e.actor.userId)
                  return (
                    <li key={e.auditId} className="flex items-center gap-3 px-4 py-3">
                      <Avatar decorative name={actor?.name ?? '?'} src={actor ? personPicture('staff', actor.id) : undefined} size="sm" />
                      <span className="min-w-0 flex-1 text-[rgb(var(--text-primary))]">{eventText(e, rows, t)}</span>
                      <span className="shrink-0 text-xs text-[rgb(var(--text-tertiary))]">{format(e.occurredAt, 'monthDay')}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </PCard>
        )}
      </aside>
    </div>
  )
}
