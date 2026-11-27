/**
 * People overview (/people), as on the approved canvas: the band (On staff by
 * job family · Set up to work · Logins) under a "Staff room" head with
 * Message staff, Record leave and Add staff; Needs you, Teaching load and
 * Coming up; Away today and Latest in the rail. Every figure comes from the
 * same roster as People › Staff, so the two pages always agree; each line
 * links to the list it counts.
 */
import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { BookOpen, CalendarClock, CalendarPlus, CalendarX, KeyRound, Lock, Mail, Phone, Plus, Send, User, UserPlus } from 'lucide-react'
import type { LeaveRequestResponseDto, PeopleAuditEventDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Avatar, InlineAlert, PulseBand, PulseSection, StackBar, buttonVariants, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleAudit, usePeopleRoster, useSchoolDays } from '../hooks/usePeopleData'
import { addDays, awayToday, comingUp, isWaiting, jobKey, leaveTypeKey, needsYou, teaches, workingDaysOff, type ComingUp, type JobFamily, type Need, type PersonRow } from '../lib/people'
import { Chip, PersonCell, Tile } from '../components/people-ui/parts'
import { BandHead, HeadLink, Legend, PCard, Pending, TileButton } from '../components/people-ui/kit'
import { useBackLabel } from '../components/people-ui/back'
import { daysAgo } from '../components/staff-list/quick-action'
import { tonal, type Hue } from '../components/people-ui/tones'

const NEED: Record<Need['kind'], { hue: Hue; icon: ReactNode }> = {
  requests: { hue: 'orange', icon: <CalendarX /> },
  leftlogin: { hue: 'red', icon: <Lock /> },
  noroom: { hue: 'violet', icon: <BookOpen /> },
  invited: { hue: 'blue', icon: <Mail /> },
  nologin: { hue: 'gold', icon: <KeyRound /> },
  nophone: { hue: 'teal', icon: <Phone /> },
}
const COMING: Record<ComingUp['kind'], { hue: Hue; icon: ReactNode }> = {
  leaveStarts: { hue: 'blue', icon: <CalendarClock /> },
  returns: { hue: 'violet', icon: <User /> },
  starts: { hue: 'teal', icon: <UserPlus /> },
}
const FAMILIES: Array<{ family: JobFamily; tone: 'violet' | 'orange' | 'gold' | 'teal'; bar: 'violet' | 'orange' | 'part' | 'done' }> = [
  { family: 'teaching', tone: 'violet', bar: 'violet' },
  { family: 'leadership', tone: 'orange', bar: 'orange' },
  { family: 'office', tone: 'gold', bar: 'part' },
  { family: 'care', tone: 'teal', bar: 'done' },
]
const LOAD_KEYS = ['none', 'oneTwo', 'threeFour', 'fiveSix', 'sevenPlus'] as const
const INVITE_DAYS = 7
const ROW = 'flex items-center gap-3.5 px-4 py-3'

/** A card row: a crayon tile, a sentence and the detail under it, then whatever sits on the right. */
function TileRow({ hue, icon, title, sub, children }: { hue: Hue; icon: ReactNode; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <li className={ROW}>
      <Tile hue={hue}>{icon}</Tile>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-[rgb(var(--text-primary))]">{title}</span>
        {sub && <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{sub}</span>}
      </span>
      {children}
    </li>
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
  const back = useBackLabel()
  const schoolDays = useSchoolDays(schoolId)
  const { rows, counts, leaves, today, ready, error, refetch, leaveMissing, yearName } = usePeopleRoster(schoolId)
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
  const onStaff = rows.filter((r) => r.onStaff)
  const emails = onStaff.map((r) => r.staff.email).filter(Boolean)
  const leaveType = (l: LeaveRequestResponseDto) => t(leaveTypeKey(l.leaveType, archetype))

  const needText = (need: Need): { title: string; sub: string } => {
    const people = rows.filter((r) => r.flag === need.kind)
    const one = people[0]
    const names = need.names.join(', ') + (need.count > need.names.length ? t('peopleOverview.needs.more', { count: need.count - need.names.length }) : '')
    const title = t(`peopleOverview.needs.t.${need.kind}`, { count: need.count, n: n(need.count), name: need.kind === 'requests' ? '' : one?.name })
    switch (need.kind) {
      case 'requests': {
        const oldest = leaves.filter((l) => isWaiting(l.status)).map((l) => l.createdAt).sort()[0]
        return { title, sub: oldest ? t('peopleOverview.needs.s.requests', { names, when: daysAgo(t, oldest, today) }) : names }
      }
      case 'leftlogin': {
        if (need.count > 1 || !one || one.today.kind !== 'left') return { title, sub: names }
        const parts = [one.today.on ? t('peopleOverview.needs.s.leftOn', { status: t(`today.left.${one.today.status}`), date: format(one.today.on, 'monthDay') }) : '']
        if (one.account?.lastLoginAt) parts.push(t('peopleOverview.needs.s.lastIn', { when: daysAgo(t, one.account.lastLoginAt, today) }))
        return { title, sub: parts.filter(Boolean).join(' · ') }
      }
      case 'noroom':
        return { title, sub: t('peopleOverview.needs.s.noroom', { names }) }
      case 'invited': {
        const expired = people.filter((r) => r.account?.lastInvitedAt && Date.parse(today) - Date.parse(r.account.lastInvitedAt.slice(0, 10)) > INVITE_DAYS * 86_400_000).length
        if (expired) return { title, sub: t('peopleOverview.needs.s.expired', { count: expired, n: n(expired) }) }
        if (need.count === 1) return { title, sub: one?.account?.lastInvitedAt ? t('staffLook.invitedAgo', { when: daysAgo(t, one.account.lastInvitedAt, today) }) : '' }
        return { title, sub: names }
      }
      case 'nologin': {
        const teachers = people.filter((r) => teaches(r.staff.role)).length
        return { title, sub: teachers ? t('peopleOverview.needs.s.teachers', { count: teachers, n: n(teachers) }) : names }
      }
      case 'nophone':
        return { title, sub: t('peopleOverview.needs.s.nophone') }
    }
  }
  const needDo = (need: Need) =>
    need.kind === 'leftlogin' || need.kind === 'invited' || need.kind === 'nophone'
      ? t(`peopleOverview.needs.do.${need.kind}`, { count: need.count })
      : t(`peopleOverview.needs.do.${need.kind}`)
  const needLink = (need: Need) =>
    need.kind === 'requests' ? { to: '/leave' as const, search: {} } : need.count === 1 && need.kind !== 'noroom' ? { to: '/staff' as const, search: { sel: rows.find((r) => r.flag === need.kind)?.id } } : { to: '/staff' as const, search: { flag: need.kind } }

  const comingText = (c: ComingUp) => {
    const row = rows.find((r) => r.id === c.staffId)
    const what = c.leave ? leaveType(c.leave).toLowerCase() : ''
    const title = t(`peopleOverview.coming.t.${c.kind}`, { name: c.name, what })
    if (c.kind === 'leaveStarts' && c.leave) {
      const days = workingDaysOff(c.leave, schoolDays)
      return { title, sub: t('peopleOverview.coming.s.leaveStarts', { dates: formatRange(c.leave.startDate, c.leave.endDate, 'monthDay'), days: localDigits(days, i18n.language) }) }
    }
    if (c.kind === 'returns' && c.leave) return { title, sub: t('peopleOverview.coming.s.returns', { date: format(c.leave.startDate, 'monthDay') }) }
    const job = row ? t(jobKey(row.staff.role), { defaultValue: row.staff.role }) : ''
    return { title, sub: t(row?.login === 'none' ? 'peopleOverview.coming.s.startsLogin' : 'peopleOverview.coming.s.starts', { job }) }
  }
  const comingLink = (c: ComingUp) =>
    c.kind === 'leaveStarts' && c.leave
      ? { to: '/leave' as const, params: {}, search: { sel: c.leave.leaveId, month: c.leave.startDate.slice(0, 10) } }
      : { to: '/staff/$staffId' as const, params: { staffId: c.staffId }, search: c.kind === 'starts' ? { tab: 'access' as const } : { tab: 'work' as const } }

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

  const missing = counts.onStaff - counts.setUp
  const coverRooms = away.reduce((sum, r) => sum + r.teaching.classrooms.length, 0)
  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{t('peopleOverview.title')}</h1>
      {leaveMissing && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      <PulseBand
        label={t('peopleOverview.band')}
        head={
          <BandHead
            title={t('peopleOverview.head')}
            parts={[format(today, 'weekday')]}
            actions={
              isLead && (
                <>
                  {emails.length > 0 && <TileButton hue="blue" icon={<Send />} href={`mailto:?bcc=${emails.join(',')}`}>{t('peopleOverview.message')}</TileButton>}
                  <TileButton hue="orange" icon={<CalendarPlus />} onClick={() => void navigate({ to: '/leave', search: { rec: true } })}>{t('peopleOverview.record')}</TileButton>
                  {isAdmin && <TileButton solid icon={<Plus />} onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</TileButton>}
                </>
              )
            }
          />
        }
      >
        <PulseSection
          tone="orange"
          label={t('staffList.band.onStaff')}
          value={n(counts.onStaff)}
          unit={t('peopleOverview.people', { n: n(counts.working) })}
          caption={t('peopleOverview.joinedLeft', { joined: n(counts.isNew), left: n(counts.leftThisYear) })}
          action={<HeadLink onClick={() => void navigate({ to: '/staff' })}>{t('peopleOverview.seeAll')}</HeadLink>}
        >
          <StackBar label={FAMILIES.map((f) => `${t(`addStaff.job.family.${f.family}`)} ${counts.families[f.family]}`).join(', ')} parts={FAMILIES.map((f) => ({ value: counts.families[f.family], tone: f.bar }))} />
          <Legend items={FAMILIES.map((f) => ({ tone: f.tone, label: t(`addStaff.job.family.${f.family}`), count: n(counts.families[f.family]) }))} />
        </PulseSection>
        {isLead && (
          <PulseSection
            tone="teal"
            label={t('staffList.band.setUp')}
            value={n(counts.setUp)}
            unit={t('peopleOverview.setUpUnit', { n: n(counts.onStaff) })}
            caption={missing > 0 ? (counts.cantSignIn * 2 >= missing ? t('peopleOverview.loginGap', { n: n(counts.cantSignIn) }) : t('peopleOverview.stepGap', { n: n(missing) })) : undefined}
          >
            <StackBar label={t('staffList.band.setUpBar', { ready: counts.setUp, missing })} parts={[{ value: counts.setUp, tone: 'done' }, { value: missing, tone: 'part' }]} />
            <Legend items={[{ tone: 'teal', label: t('peopleOverview.fully'), count: n(counts.setUp) }, { tone: 'gold', label: t('peopleOverview.missing'), count: n(missing) }]} />
          </PulseSection>
        )}
        {isLead && (
          <PulseSection
            tone="blue"
            label={t('peopleOverview.logins')}
            value={n(counts.login.active)}
            unit={t('staffList.band.canSignIn', { n: n(counts.onStaff) })}
            caption={counts.mfaOn === null ? undefined : t('peopleOverview.mfa', { on: n(counts.mfaOn), n: n(counts.login.active) })}
          >
            <StackBar
              label={t('peopleOverview.loginBar', { active: counts.login.active, invited: counts.login.invited, none: counts.login.none, disabled: counts.login.disabled })}
              parts={[{ value: counts.login.active, tone: 'done' }, { value: counts.login.invited, tone: 'blue' }, { value: counts.login.none, tone: 'rest' }, { value: counts.login.disabled, tone: 'red' }]}
            />
            <Legend
              items={[
                { tone: 'teal', label: t('login.active'), count: n(counts.login.active) },
                { tone: 'blue', label: t('login.invited'), count: n(counts.login.invited) },
                { tone: 'rest', label: t('login.none'), count: n(counts.login.none) },
                { tone: 'red', label: t('login.disabled'), count: n(counts.login.disabled) },
              ]}
            />
          </PulseSection>
        )}
      </PulseBand>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-5">
          {isLead && (
            <PCard title={t('peopleOverview.needs.title')} caption={ready && needs.length > 0 ? t('peopleOverview.needs.caption', { count: needs.length, n: n(needs.length) }) : undefined}>
              {!ready ? (
                <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]" role="status">{t('staffList.loading')}</p>
              ) : needs.length === 0 ? (
                <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.needs.none')}</p>
              ) : (
                <ul className="divide-y divide-[rgb(var(--border-secondary))]">
                  {needs.map((need) => {
                    const text = needText(need)
                    return (
                      <TileRow key={need.kind} hue={NEED[need.kind].hue} icon={NEED[need.kind].icon} title={text.title} sub={text.sub}>
                        <Link {...needLink(need)} className={tonal(need.kind === 'leftlogin' ? 'red' : 'teal')}>{needDo(need)}</Link>
                      </TileRow>
                    )
                  })}
                </ul>
              )}
            </PCard>
          )}

          <PCard
            title={t('peopleOverview.load.title')}
            caption={yearName ? t('peopleOverview.load.caption', { year: yearName }) : t('peopleOverview.load.captionNoYear')}
            aside={<HeadLink href="/academics/classrooms">{t('peopleOverview.load.open')}</HeadLink>}
            bodyClassName="flex flex-col gap-4 px-4 pb-4 pt-6"
          >
            <div className="grid grid-cols-5 items-end gap-3" role="list" aria-label={t('peopleOverview.load.title')}>
              {counts.load.map((v, i) => {
                const label = i === 4 ? t('peopleOverview.load.sevenPlus') : t(`peopleOverview.load.${LOAD_KEYS[i]}`)
                const bar = (
                  <>
                    <b className="text-xs font-bold tabular-nums text-[rgb(var(--text-primary))]">{n(v)}</b>
                    <span
                      className={cn('block w-14 rounded-md', i === 0 ? 'shadow-[inset_0_0_0_2px_rgb(var(--crayon-gold-ink))]' : i === 4 ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--crayon-violet))]')}
                      style={{ height: `${Math.max(8, (v / maxLoad) * 96)}px` }}
                      aria-hidden="true"
                    />
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{label}</span>
                  </>
                )
                return (
                  <div key={LOAD_KEYS[i]} role="listitem" aria-label={t('peopleOverview.load.bar', { count: v, what: label })} className="flex flex-col items-center gap-1.5 text-center">
                    {i === 0 && v > 0 ? <Link to="/staff" search={{ flag: 'noroom' }} className="flex flex-col items-center gap-1.5 rounded-lg px-2 hover:bg-[rgb(var(--background-tertiary)/0.6)]">{bar}</Link> : bar}
                  </div>
                )
              })}
            </div>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Legend items={[{ tone: 'violet', label: t('peopleOverview.load.teachers') }, { tone: 'gold', label: t('peopleOverview.load.worth') }]} />
              <span className="inline-flex items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]">{t('peopleOverview.load.periods')} <Pending>{t('staffLook.needsBackend')}</Pending></span>
            </span>
          </PCard>

          <PCard title={t('peopleOverview.coming.title')} caption={t('peopleOverview.coming.caption')}>
            {upcoming.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.coming.none')}</p>
            ) : (
              <ul className="divide-y divide-[rgb(var(--border-secondary))]">
                {upcoming.map((c) => {
                  const text = comingText(c)
                  return (
                    <TileRow key={`${c.kind}-${c.staffId}-${c.date}`} hue={COMING[c.kind].hue} icon={COMING[c.kind].icon} title={text.title} sub={text.sub}>
                      <span className="hidden shrink-0 text-sm text-[rgb(var(--text-secondary))] sm:inline">{format(c.date, 'monthDay')}</span>
                      <Link {...comingLink(c)} className={tonal('teal')}>{t(`peopleOverview.coming.do.${c.kind}`)}</Link>
                    </TileRow>
                  )
                })}
              </ul>
            )}
          </PCard>
        </div>

        <aside className="flex flex-col gap-5" aria-label={t('peopleOverview.rail')}>
          <PCard tint="blue" title={t('peopleOverview.away.title')} caption={t('peopleOverview.away.caption', { count: away.length, n: n(away.length), date: format(today, 'monthDay') })}>
            {away.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.away.none')}</p>
            ) : (
              <ul className="divide-y divide-[rgb(var(--border-secondary))]">
                {away.map((r: PersonRow) => {
                  const l = r.today.kind === 'leave' || r.today.kind === 'long' ? r.today.leave : undefined
                  return (
                    <li key={r.id}>
                      <Link to="/staff" search={{ sel: r.id }} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[rgb(var(--background-tertiary)/0.5)]">
                        <PersonCell row={r} sub={l ? t('peopleOverview.away.line', { type: leaveType(l), dates: formatRange(l.startDate, l.endDate, 'monthDay') }) : undefined} />
                        {l && <span className="shrink-0 text-xs text-[rgb(var(--text-secondary))]">{t('peopleOverview.away.back', { date: back(l.endDate) })}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm">
              <span className="inline-flex items-center gap-1.5 text-[rgb(var(--text-secondary))]">
                {coverRooms > 0 && <>{t('peopleOverview.away.cover', { count: coverRooms, n: n(coverRooms) })} <Pending>{t('staffLook.needsBackend')}</Pending></>}
              </span>
              <Link to="/leave" search={{ f: 'away' }} className="font-semibold text-[rgb(var(--text-primary))] hover:underline">{t('peopleOverview.away.month')}</Link>
            </div>
          </PCard>
          {isLead && (
            <PCard title={t('peopleOverview.latest.title')} caption={t('peopleOverview.latest.caption')}>
              {audit.length === 0 ? (
                <p className="px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('peopleOverview.latest.none')}</p>
              ) : (
                <ol className="divide-y divide-[rgb(var(--border-secondary))] text-sm">
                  {audit.slice(0, 6).map((e) => {
                    const subject = rows.find((r) => r.id === e.subject.staffId || (e.subject.userId && r.staff.userId === e.subject.userId))
                    return (
                      <li key={e.auditId} className="flex items-center gap-3 px-4 py-3">
                        <Avatar name={subject?.name ?? '?'} src={subject ? avatarUrl('staff', subject.id) : undefined} size="sm" />
                        <span className="min-w-0 flex-1 text-[rgb(var(--text-primary))]">{eventText(e, rows, t)}</span>
                        <span className="shrink-0 text-xs text-[rgb(var(--text-tertiary))]">{format(e.occurredAt, 'monthDay')}</span>
                      </li>
                    )
                  })}
                </ol>
              )}
            </PCard>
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
