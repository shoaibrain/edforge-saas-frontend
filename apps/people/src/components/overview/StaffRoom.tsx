/**
 * The People overview's band and panels (S10-03, P-3 board 3, L-24), the
 * same at every width:
 *
 * - the band: "Staff room · today · N on staff", then the columns with what
 *   needs doing first (Round 4 C-07): Can't sign in and Leave to decide, then
 *   the figures, Working today (or In today, where staff attendance is kept,
 *   opening the day list at /people/attendance) and Logins;
 * - Who's in today: the staff room as faces (away outlined in orange, can't
 *   sign in marked with a red dot), on iPad and desktop only;
 * - Leave this week as a timeline, and the teams as one bar;
 * - Set up: users, access and roles are set up in Settings.
 *
 * Every figure comes from the roster People › Staff reads, so the two pages
 * agree. A figure whose read is not in (logins for a non-leader, leave on an
 * older server, today's attendance before it is saved) is left out, never a 0.
 */
import type { MouseEvent, ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { LoadingState, OverviewLinks, OverviewPanel, PulseBand, PulseSection, SkeletonAvatar, StackBar, cn, focusRing } from '@edforge/ui'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { CANT_SIGN_IN_STATES } from '@edforge/types'
import { JOB_FAMILIES, isWaiting, leaveTypeKey, type PersonRow, type WeekLeaveDay, type WeekLeaveItem } from '../../lib/people'
import { FAMILY_FILL } from '../people-ui/tones'
import { Legend, SeriesBar } from '../people-ui/kit'
import { usePush } from '../../routes/phone/push'
import type { PeopleOverview } from './usePeopleOverview'

/** On a phone the page is the grouped background, so the band and the panels take the cell surface. */
const PHONE_SURFACE = 'max-md:bg-[rgb(var(--background-secondary))]'
/** Faces drawn in the strip; past this the strip ends with "+N", which opens Staff. */
const FACE_LIMIT = 48

function Face({ row, away, cantSignIn, label, link }: { row: PersonRow; away: boolean; cantSignIn: boolean; label: string; link: { href: string; onPress: () => void } }) {
  return (
    <li>
      <a
        {...anchor(link)}
        aria-label={label}
        title={row.name}
        className={cn(
          'relative grid h-8 w-8 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-2xs font-bold text-[rgb(var(--tint-ink))] no-underline',
          away && 'bg-transparent text-[rgb(var(--state-warning-fg))] shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-mark))]',
          focusRing,
        )}
      >
        <StaffAvatar decorative name={row.name} size="sm" staffId={row.id} photoUrl={row.staff.photoUrl} />
        {cantSignIn && <i aria-hidden="true" className="absolute -right-0.5 -top-0.5 block h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-warning-mark))] ring-2 ring-[rgb(var(--background-primary))] max-md:ring-[rgb(var(--background-secondary))]" />}
      </a>
    </li>
  )
}

function Key({ children, mark }: { children: ReactNode; mark: 'working' | 'away' | 'cant' }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i
        aria-hidden="true"
        className={cn(
          'block h-2.5 w-2.5 rounded-[3px]',
          mark === 'working' && 'bg-[rgb(var(--tint-soft))] shadow-[inset_0_0_0_1px_rgb(var(--tint))]',
          mark === 'away' && 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-mark))]',
          mark === 'cant' && 'rounded-full bg-[rgb(var(--action-danger-bg))]',
        )}
      />
      {children}
    </span>
  )
}

function BandSkeleton({ label }: { label: string }) {
  return (
    <LoadingState label={label} size="inline">
      <span className="flex flex-wrap gap-2">
        {Array.from({ length: 12 }, (_, i) => <SkeletonAvatar key={i} size="sm" />)}
      </span>
    </LoadingState>
  )
}

export function StaffRoomBand({ data }: { data: PeopleOverview }) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const push = usePush()
  const n = (v: number) => localDigits(v, i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.room.${key}`, o)
  const { counts, leaves, today, ready, isLead, leaveKnown, closed, loginsKnown, attendanceOn, tally } = data
  const away = data.away.map((a) => a.row)
  const leaveType = (r: PersonRow) => (r.today.kind === 'leave' || r.today.kind === 'long' ? t(leaveTypeKey(r.today.leave.leaveType, archetype)).toLowerCase() : '')
  const awayNames = away.slice(0, 2).map((r) => (leaveType(r) ? k('awayName', { name: r.name, type: leaveType(r) }) : r.name))
  const awayCaption = away.length === 0 ? undefined : away.length > 2 ? `${awayNames.join(' · ')} · ${k('more', { n: n(away.length - 2) })}` : awayNames.join(' · ')
  const waiting = leaveKnown ? leaves.filter((l) => isWaiting(l.status)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) : []
  const first = waiting[0]
  const login = counts.login

  const working = closed ? (
    <PulseSection tone="teal" label={k('working')} value={k('closedToday')} caption={awayCaption} />
  ) : attendanceOn ? (
    tally ? (
      <PulseSection
        tone="teal"
        label={k('inToday')}
        value={n(tally.in)}
        unit={k('of', { n: n(tally.of) })}
        caption={awayCaption}
        go={{ label: k('attendance'), ...goTo(push({ to: '/attendance', search: {} })) }}
      >
        <StackBar label={k('inBar', { in: n(tally.in), of: n(tally.of) })} parts={[{ value: tally.in, tone: 'done' }, { value: tally.of - tally.in, tone: 'orange' }]} />
      </PulseSection>
    ) : (
      <PulseSection tone="teal" label={k('inToday')} value={k('notTaken')} caption={awayCaption} go={{ label: k('takeAttendance'), ...goTo(push({ to: '/attendance', search: {} })) }} />
    )
  ) : data.leaveMissing ? (
    <PulseSection tone="teal" label={k('working')} value={k('unknown')} />
  ) : (
    <PulseSection tone="teal" label={k('working')} value={n(counts.working)} unit={k('of', { n: n(counts.onStaff) })} caption={awayCaption}>
      <StackBar label={k('workingBar', { working: n(counts.working), of: n(counts.onStaff) })} parts={[{ value: counts.working, tone: 'done' }, { value: counts.onStaff - counts.working, tone: 'orange' }]} />
    </PulseSection>
  )

  return (
    <PulseBand
      label={k('band')}
      className={PHONE_SURFACE}
      head={
        <>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('title')}</b>
          <span>
            <span aria-hidden="true">· </span>
            {format(today, 'weekday')}
          </span>
          {ready && (
            <span>
              <span aria-hidden="true">· </span>
              {k('onStaff', { count: counts.onStaff, n: n(counts.onStaff) })}
            </span>
          )}
        </>
      }
    >
      {ready && isLead && data.cantSignIn !== undefined && (
        <PulseSection
          tone="red"
          label={k('cant')}
          value={n(data.cantSignIn)}
          unit={k('staffUnit', { count: data.cantSignIn })}
          caption={loginsKnown ? [login.invited > 0 && k('invited', { n: n(login.invited) }), login.none > 0 && k('noLogin', { n: n(login.none) }), login.disabled > 0 && k('loginOff', { n: n(login.disabled) })].filter(Boolean).join(' · ') || undefined : undefined}
          go={data.cantSignIn > 0 ? { label: k('inviteThem'), ...goTo(push({ to: '/staff', search: {} })) } : undefined}
        />
      )}
      {ready && data.canDecideLeave && leaveKnown && (
        <PulseSection
          tone="blue"
          label={k('decide')}
          value={n(waiting.length)}
          unit={k('requestUnit', { count: waiting.length })}
          caption={first ? `${first.staffName} · ${formatRange(first.startDate, first.endDate, 'monthDay')}` : undefined}
          go={first ? { label: k('decideGo'), ...goTo(push({ to: '/leave', search: {} })) } : undefined}
        />
      )}
      {ready && working}
      {ready && isLead && loginsKnown && (
        <PulseSection tone="violet" label={k('logins')} value={n(login.active)} unit={k('signInOf', { n: n(counts.onStaff) })} caption={k('loginLine', { active: n(login.active), invited: n(login.invited), none: n(login.none) })}>
          <StackBar label={k('loginLine', { active: n(login.active), invited: n(login.invited), none: n(login.none) })} parts={[{ value: login.active, tone: 'done' }, { value: login.invited, tone: 'gold' }, { value: login.none + login.disabled, tone: 'rest' }]} />
        </PulseSection>
      )}
    </PulseBand>
  )
}

const goTo = (link: { href: string; onPress: () => void }) => ({ href: link.href, onClick: link.onPress })
const anchor = (link: { href: string; onPress: () => void }) => ({
  href: link.href,
  onClick: (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    link.onPress()
  },
})

/** Who's in today (Round 4 C-07): the staff room as faces, below the band. A phone leaves it out. */
export function WhoIsInPanel({ data }: { data: PeopleOverview }) {
  const { t, i18n } = useTranslation('people')
  const push = usePush()
  const n = (v: number) => localDigits(v, i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.room.${key}`, o)
  const { rows, ready, loginsKnown, awayIds } = data
  const onStaff = rows.filter((r) => r.onStaff)
  const cant = (r: PersonRow) => loginsKnown && (CANT_SIGN_IN_STATES as readonly string[]).includes(r.login)
  const shown = onStaff.slice(0, FACE_LIMIT)
  const more = onStaff.length - shown.length
  return (
    <OverviewPanel title={k('whoIn')} more={{ label: t('staffList.title'), ...goTo(push({ to: '/staff', search: {} })) }}>
      {!ready ? (
        <BandSkeleton label={t('staffList.loading')} />
      ) : (
        <div className="flex flex-col gap-2.5">
          <ul aria-label={k('faces')} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {shown.map((r) => {
              const isAway = awayIds.has(r.id)
              const label = [r.name, isAway && k('awayMark'), cant(r) && k('cantMark')].filter(Boolean).join(', ')
              return <Face key={r.id} row={r} away={isAway} cantSignIn={cant(r)} label={label} link={push({ to: '/staff', search: { sel: r.id } })} />
            })}
            {more > 0 && (
              <li>
                <a {...anchor(push({ to: '/staff', search: {} }))} className={cn('grid h-8 min-w-8 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2 text-2xs font-bold text-[rgb(var(--text-secondary))] no-underline', focusRing)}>
                  {k('moreFaces', { n: n(more) })}
                </a>
              </li>
            )}
          </ul>
          <span className="flex flex-wrap gap-x-3.5 gap-y-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
            {!data.leaveMissing && <Key mark="working">{k('keyWorking')}</Key>}
            {!data.leaveMissing && <Key mark="away">{k('keyAway')}</Key>}
            {loginsKnown && <Key mark="cant">{k('keyCant')}</Key>}
          </span>
        </div>
      )}
    </OverviewPanel>
  )
}

export function WeekLeavePanel({ data }: { data: PeopleOverview }) {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const push = usePush()
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.room.${key}`, o)
  if (!data.isLead || !data.ready) return null
  const more = { label: k('leave'), ...goTo(push({ to: '/leave', search: {} })) }
  const what = (item: WeekLeaveItem) => {
    const type = item.leave ? t(leaveTypeKey(item.leave.leaveType, archetype)).toLowerCase() : ''
    return item.kind === 'returns' ? k('back') : type
  }
  const body = !data.leaveKnown ? (
    <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{t('staffList.leaveUnknown')}</p>
  ) : data.week.length === 0 ? (
    <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('noLeave')}</p>
  ) : (
    <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
      {data.week.map((day: WeekLeaveDay) => (
        <li key={day.date} className="relative flex min-w-0 flex-col gap-0.5 border-l-[1.5px] border-[rgb(var(--tint)/0.4)] pl-3">
          <i aria-hidden="true" className="absolute -left-1 top-0.5 block h-2 w-2 rounded-full bg-[rgb(var(--background-primary))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]" />
          <span className="text-2xs font-bold uppercase tracking-[0.05em] text-[rgb(var(--tint))]">{day.date === data.today ? k('today') : format(day.date, 'monthDay')}</span>
          <b className="text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{day.items.map((i) => i.name).join(', ')}</b>
          <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{[...new Set(day.items.map(what).filter(Boolean))].join(' · ')}</span>
        </li>
      ))}
    </ol>
  )
  return (
    <OverviewPanel className={PHONE_SURFACE} title={k('week')} more={more}>
      {body}
    </OverviewPanel>
  )
}

export function TeamsPanel({ data }: { data: PeopleOverview }) {
  const { t, i18n } = useTranslation('people')
  const push = usePush()
  const n = (v: number) => localDigits(v, i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.room.${key}`, o)
  if (!data.ready) return null
  const { counts } = data
  const families = JOB_FAMILIES.filter((f) => counts.families[f.family] > 0)
  const name = (f: (typeof JOB_FAMILIES)[number]) => t(`addStaff.job.family.${f.family}`)
  return (
    <OverviewPanel
      className={PHONE_SURFACE}
      title={k('teams')}
      note={k('joinedLeft', { joined: n(counts.isNew), left: n(counts.leftThisYear) })}
      more={{ label: t('staffList.title'), ...goTo(push({ to: '/staff', search: {} })) }}
    >
      <SeriesBar label={families.map((f) => `${name(f)} ${counts.families[f.family]}`).join(', ')} parts={families.map((f) => ({ value: counts.families[f.family], fill: FAMILY_FILL[f.family] }))} />
      <Legend items={families.map((f) => ({ fill: FAMILY_FILL[f.family], label: name(f), count: n(counts.families[f.family]) }))} />
    </OverviewPanel>
  )
}

export function PeopleSetUp({ data }: { data: PeopleOverview }) {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => localDigits(v, i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.room.${key}`, o)
  if (!data.isAdmin) return null
  return (
    <OverviewLinks
      label={k('setUp')}
      items={[
        {
          id: 'access',
          label: k('settings'),
          icon: ShieldCheck,
          tone: 'teal',
          count: data.ready && data.loginsKnown ? k('signIns', { active: n(data.counts.login.active), of: n(data.counts.onStaff) }) : null,
          href: '/settings/organization/access',
        },
      ]}
    />
  )
}
