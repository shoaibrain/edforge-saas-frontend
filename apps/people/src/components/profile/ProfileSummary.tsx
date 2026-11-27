/**
 * Profile › Overview: today and what's next, classrooms, leave this year and
 * the person's details. Every card says where its figure comes from and
 * links to the tab that changes it.
 */
import type { ReactNode } from 'react'
import { BookOpen, CalendarDays, Phone, UserRound } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { cn } from '@edforge/ui'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { isTaken, isWaiting, leaveHue, leaveTypeKey, workingDaysOff, type PersonRow } from '../../lib/people'
import { Chip, Tile } from '../people-ui/parts'
import { FILL, tonal } from '../people-ui/tones'

function Card({ title, icon, aside, children }: { title: string; icon?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
      <div className="flex items-center gap-3">
        {icon}
        <h2 className="text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

function Line({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 text-sm">
      <dt className="text-[rgb(var(--text-tertiary))]">{label}</dt>
      <dd className="min-w-0 text-[rgb(var(--text-primary))]">{value}</dd>
    </div>
  )
}

export function ProfileSummary({ row, leaves, yearStart, schoolDays, onTab }: {
  row: PersonRow
  /** This person's leave requests. */
  leaves: readonly LeaveRequestResponseDto[]
  yearStart?: string
  schoolDays: readonly number[]
  onTab: (tab: 'work' | 'leave' | 'records' | 'access') => void
}) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange, today } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const n = (v: number) => localDigits(v, i18n.language)
  const s = row.staff
  const contacts = (s as { emergencyContacts?: Array<{ name: string; relationship?: string; phone?: string }> }).emergencyContacts ?? []

  const from = yearStart ?? `${today.slice(0, 4)}-01-01`
  const taken = leaves.filter((l) => isTaken(l.status) && l.endDate >= from)
  const byType = new Map<string, number>()
  for (const l of taken) byType.set(l.leaveType, (byType.get(l.leaveType) ?? 0) + workingDaysOff(l, schoolDays, from, today < l.endDate ? today : l.endDate))
  const total = [...byType.values()].reduce((a, b) => a + b, 0)
  const next = leaves.filter((l) => isTaken(l.status) && l.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const waiting = leaves.filter((l) => isWaiting(l.status))

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card title={t('profile.summary.now')} icon={<Tile hue="blue"><CalendarDays /></Tile>} aside={<button type="button" className={tonal('teal')} onClick={() => onTab('leave')}>{t('profile.summary.seeLeave')}</button>}>
        <ul className="flex flex-col gap-2 text-sm">
          <li className="text-[rgb(var(--text-primary))]">
            {row.today.kind === 'working' && t('profile.summary.workingToday')}
            {(row.today.kind === 'leave' || row.today.kind === 'long') &&
              t('profile.summary.awayUntil', { what: t(leaveTypeKey(row.today.leave.leaveType, archetype)).toLowerCase(), date: format(row.today.leave.endDate, 'medium') })}
            {row.today.kind === 'suspended' && t('profile.summary.suspended')}
            {row.today.kind === 'left' && t(`profile.summary.left.${row.today.status}`, { date: row.today.on ? format(row.today.on, 'medium') : '' })}
          </li>
          {next && <li className="text-[rgb(var(--text-secondary))]">{t('profile.summary.next', { what: t(leaveTypeKey(next.leaveType, archetype)).toLowerCase(), dates: formatRange(next.startDate, next.endDate, 'monthDay') })}</li>}
          {waiting.map((l) => (
            <li key={l.leaveId} className="text-[rgb(var(--crayon-gold-ink))]">{t('profile.summary.waiting', { what: t(leaveTypeKey(l.leaveType, archetype)).toLowerCase(), dates: formatRange(l.startDate, l.endDate, 'monthDay') })}</li>
          ))}
        </ul>
      </Card>

      <Card
        title={t('profile.summary.classrooms')}
        icon={<Tile hue="violet"><BookOpen /></Tile>}
        aside={row.readiness.classrooms !== null ? <button type="button" className={tonal('teal')} onClick={() => onTab('work')}>{t('profile.summary.assign')}</button> : undefined}
      >
        {row.teaching.classrooms.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{row.readiness.classrooms === null ? t('profile.summary.noTeaching') : t('profile.summary.noClassrooms')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] text-sm">
            {row.teaching.classrooms.map((c) => (
              <li key={c.sectionId} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate font-medium text-[rgb(var(--text-primary))]">{[c.courseName ?? c.courseCode, c.sectionIdentifier ?? c.sectionNumber].filter(Boolean).join(' ')}</span>
                <span className="shrink-0 text-xs text-[rgb(var(--text-tertiary))]">{c.meetings?.length ? t('staffList.table.periods', { count: c.meetings.length }) : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {row.teaching.periods !== null && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('profile.summary.periodsTotal', { count: row.teaching.periods })}</p>}
      </Card>

      <Card title={t('profile.summary.leaveYear')} icon={<Tile hue="orange"><CalendarDays /></Tile>}>
        {total === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('profile.summary.noLeave')}</p>
        ) : (
          <>
            <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={[...byType].map(([k, v]) => `${t(leaveTypeKey(k, archetype))} ${v}`).join(', ')}>
              {[...byType].map(([k, v]) => <span key={k} className={cn('block h-full', FILL[leaveHue(k)])} style={{ flexGrow: v, flexBasis: 0 }} />)}
            </span>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {[...byType].map(([k, v]) => (
                <li key={k} className="flex items-center gap-1.5">
                  <i className={cn('block h-2.5 w-2.5 rounded-full', FILL[leaveHue(k)])} aria-hidden="true" />
                  {t(leaveTypeKey(k, archetype))} <b className="tabular-nums">{t('profile.summary.days', { count: v, n: n(v) })}</b>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="text-xs text-[rgb(var(--text-tertiary))]">
          {t('profile.summary.leaveFoot', { count: taken.length, days: n(total) })} <Chip hue="muted" className="ml-1 border border-dashed border-[rgb(var(--border-primary))]">{t('profile.needsPolicy')}</Chip>
        </p>
      </Card>

      <Card title={t('profile.summary.about')} icon={<Tile hue="teal"><UserRound /></Tile>}>
        <dl className="flex flex-col gap-2">
          <Line label={t('profile.about.email')} value={s.email ? <a className="text-[rgb(var(--crayon-teal-ink))] hover:underline" href={`mailto:${s.email}`}>{s.email}</a> : '—'} />
          <Line label={t('profile.about.phone')} value={s.phone ? <a className="inline-flex items-center gap-1 text-[rgb(var(--crayon-teal-ink))] hover:underline" href={`tel:${s.phone.replace(/\s+/g, '')}`}><Phone className="h-3.5 w-3.5" aria-hidden="true" />{s.phone}</a> : <span className="text-[rgb(var(--crayon-gold-ink))]">{t('profile.about.none')}</span>} />
          <Line label={t('profile.about.born')} value={s.birthDate ? format(s.birthDate, 'medium', { secondary: true }) : <span className="text-[rgb(var(--crayon-gold-ink))]">{t('profile.about.none')}</span>} />
          <Line label={t('profile.about.joined')} value={s.hireDate ? format(s.hireDate, 'medium', { secondary: true }) : '—'} />
          <Line label={t('profile.about.works')} value={t(`profile.works.${s.employmentType}`, { defaultValue: s.employmentType })} />
          <Line
            label={t('profile.about.emergency')}
            value={contacts.length ? contacts.map((c) => [c.name, c.relationship, c.phone].filter(Boolean).join(' · ')).join('; ') : <span className="text-[rgb(var(--text-tertiary))]">{t('profile.about.none')}</span>}
          />
        </dl>
      </Card>
    </div>
  )
}
