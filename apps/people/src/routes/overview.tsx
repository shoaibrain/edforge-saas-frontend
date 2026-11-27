/**
 * People overview (/people): the band (On staff · Set up to work · Logins),
 * Needs you, Teaching load and Coming up, with Away today and Latest in the
 * rail. Every figure comes from the same roster as People › Staff, so the two
 * pages always agree; each line links to the list it counts.
 */
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, BookOpen, CalendarDays, History, Inbox, UserPlus } from 'lucide-react'
import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { InlineAlert, PulseBand, PulseSection, StackBar, buttonVariants, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleAudit, usePeopleRoster } from '../hooks/usePeopleData'
import { addDays, awayToday, comingUp, leaveTypeKey, needsYou, type Need, type PersonRow } from '../lib/people'
import { Chip, PersonCell, Tile, TodayChip } from '../components/people-ui/parts'
import { tonal, type Hue } from '../components/people-ui/tones'

const NEED_HUE: Record<Need['kind'], Hue> = { leftlogin: 'red', requests: 'blue', noroom: 'violet', invited: 'blue', nologin: 'gold', nophone: 'orange' }
const LOAD_KEYS = ['none', 'oneTwo', 'threeFour', 'fiveSix', 'sevenPlus'] as const

function Card({ title, icon, aside, children, className }: { title: string; icon: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5', className)} aria-label={title}>
      <div className="flex items-center gap-3">
        {icon}
        <h2 className="text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export function Overview() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { format, formatRange } = useSchoolDate()
  const { rows, counts, leaves, today, ready, error, refetch, leaveMissing } = usePeopleRoster(schoolId)
  const audit = usePeopleAudit(schoolId, isLead).data ?? []
  const n = (v: number) => (ready ? localDigits(v, i18n.language) : '—')

  if (!schoolId) return null
  if (error) {
    return (
      <div className="p-6">
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {t('staffList.error')}
            <button type="button" className="font-semibold underline" onClick={refetch}>{t('staffList.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  const needs = needsYou(rows, leaves)
  const away = awayToday(rows)
  const upcoming = comingUp(rows, leaves, today, addDays(today, 30)).slice(0, 6)
  const maxLoad = Math.max(1, ...counts.load)
  const firstRun = ready && rows.length === 0

  const needLink = (need: Need) => (need.kind === 'requests' ? { to: '/leave' as const, search: {} } : { to: '/staff' as const, search: { flag: need.kind } })

  if (firstRun) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <h1 className="sr-only">{t('peopleOverview.title')}</h1>
        <section className="flex flex-col items-center gap-4 rounded-2xl bg-[rgb(var(--background-primary))] px-8 py-14 text-center">
          <Tile hue="orange" size="lg"><UserPlus /></Tile>
          <h2 className="text-xl font-bold text-[rgb(var(--text-primary))]">{t('peopleOverview.first.title')}</h2>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.first.body')}</p>
          {isAdmin && <button type="button" className={buttonVariants()} onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</button>}
        </section>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{t('peopleOverview.title')}</h1>
      {leaveMissing && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      <PulseBand label={t('peopleOverview.band')}>
        <PulseSection tone="orange" label={t('staffList.band.onStaff')} value={n(counts.onStaff)} unit={t('staffList.band.workingToday', { count: counts.working, n: n(counts.working) })}>
          <StackBar label={t('staffList.band.onStaffBar', { working: counts.working, away: counts.away, suspended: counts.suspended })} parts={[{ value: counts.working, tone: 'done' }, { value: counts.away, tone: 'blue' }, { value: counts.suspended, tone: 'red' }]} />
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.band.onStaffKey', { away: n(counts.away), suspended: n(counts.suspended), left: n(counts.left) })}</span>
        </PulseSection>
        {isLead && (
          <PulseSection tone="teal" label={t('staffList.band.setUp')} value={n(counts.setUp)} unit={t('staffList.band.ofOnStaff', { n: n(counts.onStaff) })}>
            <StackBar label={t('staffList.band.setUpBar', { ready: counts.setUp, missing: counts.onStaff - counts.setUp })} parts={[{ value: counts.setUp, tone: 'done' }, { value: counts.onStaff - counts.setUp, tone: 'part' }]} />
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.band.cantSignIn', { count: counts.cantSignIn, n: n(counts.cantSignIn) })}</span>
          </PulseSection>
        )}
        {isLead && (
          <PulseSection tone="blue" label={t('peopleOverview.logins')} value={n(counts.login.active)} unit={t('peopleOverview.signIn')}>
            <StackBar
              label={t('peopleOverview.loginBar', { active: counts.login.active, invited: counts.login.invited, none: counts.login.none, disabled: counts.login.disabled })}
              parts={[{ value: counts.login.active, tone: 'done' }, { value: counts.login.invited, tone: 'blue' }, { value: counts.login.none, tone: 'rest' }, { value: counts.login.disabled, tone: 'red' }]}
            />
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('peopleOverview.loginKey', { invited: n(counts.login.invited), none: n(counts.login.none), disabled: n(counts.login.disabled) })}</span>
          </PulseSection>
        )}
      </PulseBand>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-5">
          {isLead && (
            <Card title={t('peopleOverview.needs.title')} icon={<Tile hue="gold"><Inbox /></Tile>}>
              {!ready ? (
                <p className="text-sm text-[rgb(var(--text-secondary))]" role="status">{t('staffList.loading')}</p>
              ) : needs.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.needs.none')}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))]">
                  {needs.map((need) => (
                    <li key={need.kind} className="flex items-center gap-4 py-3">
                      <b className={cn('grid h-10 min-w-10 place-items-center rounded-xl px-2 text-lg font-bold tabular-nums', {
                        'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]': NEED_HUE[need.kind] === 'red',
                        'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]': NEED_HUE[need.kind] === 'blue',
                        'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]': NEED_HUE[need.kind] === 'violet',
                        'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]': NEED_HUE[need.kind] === 'gold',
                        'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]': NEED_HUE[need.kind] === 'orange',
                      })}>{n(need.count)}</b>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-[rgb(var(--text-primary))]">{t(`peopleOverview.needs.${need.kind}`, { count: need.count })}</span>
                        <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{need.names.join(', ')}{need.count > need.names.length ? t('peopleOverview.needs.more', { count: need.count - need.names.length }) : ''}</span>
                      </span>
                      <Link {...needLink(need)} className={tonal(NEED_HUE[need.kind] === 'red' ? 'red' : 'teal')}>{t(`peopleOverview.needs.do.${need.kind}`)}</Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title={t('peopleOverview.load.title')} icon={<Tile hue="violet"><BookOpen /></Tile>} aside={<span className="text-xs text-[rgb(var(--text-tertiary))]">{t('peopleOverview.load.from')}</span>}>
            <div className="grid grid-cols-5 items-end gap-3" role="list" aria-label={t('peopleOverview.load.title')}>
              {counts.load.map((v, i) => {
                const label = t(`peopleOverview.load.${LOAD_KEYS[i]}`)
                const bar = (
                  <>
                    <b className="text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">{n(v)}</b>
                    <span
                      className={cn('block w-full rounded-t-lg', i === 0 ? 'shadow-[inset_0_0_0_2px_rgb(var(--crayon-gold-ink))]' : i === 4 ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--crayon-violet))]')}
                      style={{ height: `${Math.max(6, (v / maxLoad) * 96)}px` }}
                      aria-hidden="true"
                    />
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{label}</span>
                  </>
                )
                return (
                  <div key={LOAD_KEYS[i]} role="listitem" aria-label={t('peopleOverview.load.bar', { count: v, what: label })} className="flex flex-col items-center gap-1.5 text-center">
                    {i === 0 && v > 0 ? <Link to="/staff" search={{ flag: 'noroom' }} className="flex w-full flex-col items-center gap-1.5 rounded-lg hover:bg-[rgb(var(--background-tertiary)/0.6)]">{bar}</Link> : bar}
                  </div>
                )
              })}
            </div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('peopleOverview.load.foot')}</p>
          </Card>

          <Card title={t('peopleOverview.coming.title')} icon={<Tile hue="teal"><CalendarDays /></Tile>}>
            {upcoming.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.coming.none')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] text-sm">
                {upcoming.map((c) => (
                  <li key={`${c.kind}-${c.staffId}-${c.date}`} className="flex items-center gap-3 py-2.5">
                    <span className="w-28 shrink-0 font-semibold text-[rgb(var(--text-primary))]">{format(c.date, 'monthDay')}</span>
                    <Link to="/staff/$staffId" params={{ staffId: c.staffId }} className="min-w-0 flex-1 truncate text-[rgb(var(--text-primary))] hover:underline">
                      {t(`peopleOverview.coming.${c.kind}`, { name: c.name, what: c.leave ? t(leaveTypeKey(c.leave.leaveType, archetype)).toLowerCase() : '', dates: c.leave ? formatRange(c.leave.startDate, c.leave.endDate, 'monthDay') : '' })}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-5" aria-label={t('peopleOverview.rail')}>
          <Card
            title={t('peopleOverview.away.title')}
            icon={<Tile hue="blue"><CalendarDays /></Tile>}
            aside={<Link to="/leave" search={{ f: 'away' }} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline">{t('peopleOverview.away.see')}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>}
          >
            {away.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.away.none')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {away.map((r: PersonRow) => (
                  <li key={r.id} className="flex items-center justify-between gap-3">
                    <Link to="/staff" search={{ sel: r.id }} className="min-w-0"><PersonCell row={r} size="sm" /></Link>
                    <TodayChip today={r.today} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {isLead && (
            <Card title={t('peopleOverview.latest.title')} icon={<Tile hue="muted"><History /></Tile>}>
              {audit.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.latest.none')}</p>
              ) : (
                <ol className="flex flex-col gap-3 text-sm">
                  {audit.slice(0, 8).map((e) => (
                    <li key={e.auditId} className="flex flex-col">
                      <span className="text-[rgb(var(--text-primary))]">{eventText(e, rows, t)}</span>
                      <span className="text-xs text-[rgb(var(--text-tertiary))]">{format(e.occurredAt, 'monthDay')}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}
          {!isLead && <Chip hue="muted" className="self-start">{t('peopleOverview.directoryOnly')}</Chip>}
        </aside>
      </div>
    </div>
  )
}

const KNOWN_EVENTS = new Set(['USER_INVITATION_SENT', 'USER_CREATED', 'USER_DISABLED', 'ROLE_ASSIGNED', 'ROLE_ADDED', 'ROLE_DEACTIVATED', 'ROLE_ENDED_WITH_STAFF', 'STAFF_ARCHIVED', 'STAFF_EMPLOYMENT_SCHEDULED', 'STAFF_LIFECYCLE_REPAIRED', 'ACCESS_REVOKED'])

/** "Kishor KC sent Prakash Adhikari a login": names from the roster, the system named as such. */
function eventText(e: PeopleAuditEventDto, rows: readonly PersonRow[], t: (k: string, o?: Record<string, unknown>) => string): string {
  const byUser = (id?: string) => rows.find((r) => r.staff.userId === id)?.name
  const who = rows.find((r) => r.id === e.subject.staffId)?.name ?? byUser(e.subject.userId) ?? t('peopleOverview.latest.someone')
  const actor = e.actor.kind === 'system' ? t('peopleOverview.latest.system') : byUser(e.actor.userId) ?? t('peopleOverview.latest.anAdmin')
  const key = KNOWN_EVENTS.has(e.action) ? e.action : 'OTHER'
  return t(`peopleOverview.latest.event.${key}`, { actor, who })
}
