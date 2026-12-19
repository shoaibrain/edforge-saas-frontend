/**
 * The People overview (P5, the approved `overview/people-overview`), the same
 * at every width: one idea, who is here today.
 *
 * - the lead says it in a sentence ("44 of 48 are in. Three are away.");
 * - the staff room as faces seated by department: whoever is away leaves an
 *   empty seat and is lifted out into Away today; whoever today's saved
 *   attendance has not marked yet waits with a dashed ring;
 * - Waiting on you, holding the page's one filled button.
 *
 * Leave, away and attendance marks are the school's leaders' only (D-19);
 * anyone else sees the faces. Who covers an absent teacher's classes waits on
 * cover data (gap A5), so nothing here says classes are covered.
 */
import type { LucideIcon } from 'lucide-react'
import { CalendarCheck, ClipboardCheck, KeyRound } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Button, GroupedList, ListRow, LoadingState, SectionHead, SkeletonAvatar, cn, useIsPhone } from '@edforge/ui'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { leaveTypeKey, type AwayPerson, type RoomDesk, type SeatMark } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { usePush } from '../../routes/phone/push'
import type { PeopleOverview } from './usePeopleOverview'

/** Past this many on staff the seats shrink, so a big school's room still fits beside the lists. */
const BIG_ROOM = 80

function useOverviewText() {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => localDigits(v, i18n.language)
  const k = (key: string, o?: Record<string, unknown>) => t(`peopleOverview.${key}`, o)
  return { t, i18n, n, k }
}

export function OverviewLead({ data }: { data: PeopleOverview }) {
  const { n, k } = useOverviewText()
  const { lead } = data
  const word = (v: number) => (v >= 1 && v <= 9 ? k(`lead.word.${v}`) : n(v))
  const away = (v: number) => (v === 0 ? k('lead.nobodyAway') : k('lead.away', { count: v, w: word(v) }))
  const text =
    lead.kind === 'closed'
      ? k('lead.closed')
      : lead.kind === 'staff'
        ? k('lead.staff', { count: lead.onStaff, n: n(lead.onStaff) })
        : lead.kind === 'in'
          ? `${k('lead.in', { in: n(lead.in), of: n(lead.of) })} ${away(lead.away)}`
          : `${k('lead.working', { working: n(lead.working), of: n(lead.of) })} ${away(lead.away)}`
  return <h2 className="title-1 m-0 max-w-[32ch] text-[rgb(var(--text-primary))] max-md:text-phone-title3 max-md:leading-7 md:text-phone-title2 md:leading-8">{text}</h2>
}

function Seat({ row, mark, big, name }: { row: RoomDesk['seats'][number]['row']; mark: SeatMark; big: boolean; name: string }) {
  const phone = useIsPhone()
  const size = big ? (phone ? 'xs' : 'sm') : phone ? 'sm' : 'md'
  const box = size === 'xs' ? 'h-6 w-6' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'
  return (
    <li title={name} className="flex">
      <span className="sr-only">{name}</span>
      {mark === 'away' ? (
        <span aria-hidden="true" className={cn('block rounded-full border-[1.5px] border-dashed border-[rgb(var(--separator))]', box)} />
      ) : (
        <span
          aria-hidden="true"
          className={cn('block rounded-full', mark === 'unmarked' && 'opacity-45 grayscale-[0.7] outline-dashed outline-[1.5px] outline-offset-2 outline-[rgb(var(--text-secondary))]')}
        >
          <StaffAvatar decorative name={row.name} size={size} staffId={row.id} photoUrl={row.staff.photoUrl} />
        </span>
      )}
    </li>
  )
}

function KeyMark({ mark }: { mark: SeatMark }) {
  return (
    <i
      aria-hidden="true"
      className={cn(
        'block h-3 w-3 rounded-full',
        mark === 'in' && 'bg-[rgb(var(--text-tertiary))]',
        mark === 'away' && 'border-[1.5px] border-dashed border-[rgb(var(--separator))]',
        mark === 'unmarked' && 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-tertiary))]',
      )}
    />
  )
}

/** The staff room as faces, seated by department. */
export function StaffRoomWall({ data }: { data: PeopleOverview }) {
  const { t, n, k } = useOverviewText()
  const phone = useIsPhone()
  const seats = data.desks.reduce((sum, d) => sum + d.seats.length, 0)
  const big = seats > BIG_ROOM
  const nameOf = (row: RoomDesk['seats'][number]['row'], mark: SeatMark) =>
    mark === 'away' ? k('room.seatAway', { name: row.name }) : mark === 'unmarked' ? k('room.seatUnmarked', { name: row.name }) : row.name
  return (
    <section aria-label={k('room.label')} className="flex min-w-0 flex-col gap-2.5">
      {!data.ready ? (
        <LoadingState label={t('staffList.loading')} size="inline">
          <span className="flex flex-wrap gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
            {Array.from({ length: 16 }, (_, i) => <SkeletonAvatar key={i} size="md" />)}
          </span>
        </LoadingState>
      ) : (
        <>
          <div
            data-clarity-mask="true"
            className={cn('flex flex-wrap rounded-2xl bg-[rgb(var(--background-secondary))]', phone ? 'gap-x-4 gap-y-3.5 p-3.5' : 'gap-x-5.5 gap-y-4 p-4.5')}
          >
            {data.desks.map((desk) => {
              const label = desk.department ?? k('room.noDepartment')
              return (
                <div key={desk.department ?? ''} className="flex flex-col gap-1.5">
                  <span aria-hidden="true" className="text-phone-footnote text-[rgb(var(--text-secondary))]">
                    {label}
                  </span>
                  <ul aria-label={label} className={cn('m-0 flex list-none flex-wrap p-0', big ? 'max-w-65 gap-1' : phone ? 'max-w-40 gap-1.25' : 'max-w-58 gap-1.5')}>
                    {desk.seats.map(({ row, mark }) => (
                      <Seat key={row.id} row={row} mark={mark} big={big} name={nameOf(row, mark)} />
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
          {data.leaveKnown && (
            <p className="m-0 mx-0.5 flex flex-wrap gap-x-4 gap-y-1.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
              {!data.closed && (
                <span className="inline-flex items-center gap-1.5">
                  <KeyMark mark="in" />
                  {data.attendanceTaken ? k('room.keyIn') : k('room.keyWorking')}
                </span>
              )}
              {data.away.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <KeyMark mark="away" />
                  {phone ? k('room.keyAwayBelow') : k('room.keyAway')}
                </span>
              )}
              {data.unmarked > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <KeyMark mark="unmarked" />
                  {k('room.keyUnmarked', { count: data.unmarked, n: n(data.unmarked) })}
                </span>
              )}
            </p>
          )}
        </>
      )}
    </section>
  )
}

/** Away today: who is away and until when, for the school's leaders. */
export function AwayToday({ data }: { data: PeopleOverview }) {
  const { t, k } = useOverviewText()
  const { format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const push = usePush()
  if (!data.ready || !data.leaveKnown || data.away.length === 0) return null
  const line = (a: AwayPerson) => {
    if (!a.leave) return a.notIn ? k('away.notIn') : k('away.onLeave')
    const type = k('away.type', { type: t(leaveTypeKey(a.leave.leaveType, archetype)) })
    const end = a.leave.endDate.slice(0, 10)
    const half = a.row.today.kind === 'leave' && a.row.today.half
    const when = half ? k('away.half') : end <= data.today ? k('away.today') : end === addIsoDays(data.today, 1) ? k('away.tomorrow') : k('away.until', { date: format(end, 'monthDay') })
    return `${type} · ${when}`
  }
  return (
    <section aria-labelledby="people-away-today" className="flex flex-col">
      <SectionHead id="people-away-today" className="mt-0" title={k('away.title')} more={{ label: k('away.board'), ...goTo(push({ to: '/leave', search: {} })) }} />
      <GroupedList>
        {data.away.map((a) => (
          <ListRow
            key={a.row.id}
            leading={<StaffAvatar decorative name={a.row.name} size="md" staffId={a.row.id} photoUrl={a.row.staff.photoUrl} />}
            title={a.row.name}
            subtitle={line(a)}
            accessory="none"
            {...push({ to: '/staff', search: { sel: a.row.id } })}
          />
        ))}
      </GroupedList>
    </section>
  )
}

interface Need {
  id: string
  icon: LucideIcon
  title: string
  subtitle?: string
  /** The words of the filled button, for the first need that has one. */
  act?: string
  link: { href: string; onPress: () => void }
}

/** What waits on this viewer, one list; the first need with an action holds the page's one filled button. */
export function WaitingOnYou({ data }: { data: PeopleOverview }) {
  const { t, i18n, n, k } = useOverviewText()
  const push = usePush()
  const phone = useIsPhone()
  if (!data.ready || !data.isLead) return null
  const needs: Need[] = []
  const first = data.waiting[0]
  if (first) {
    needs.push({
      id: 'leave',
      icon: CalendarCheck,
      title: k('waiting.leave', { count: data.waiting.length, n: n(data.waiting.length) }),
      subtitle: first.createdAt ? k('waiting.leaveFirst', { name: first.staffName, when: daysAgo(t, first.createdAt, data.today, i18n.language) }) : undefined,
      act: k('waiting.reviewLeave'),
      link: push({ to: '/leave', search: { f: 'wait' } }),
    })
  }
  if (data.attendanceOn && !data.closed && (!data.attendanceTaken || data.unmarked > 0)) {
    needs.push({
      id: 'attendance',
      icon: ClipboardCheck,
      title: data.attendanceTaken ? k('waiting.unmarked', { count: data.unmarked, n: n(data.unmarked) }) : k('waiting.notTaken'),
      act: k('waiting.takeAttendance'),
      link: push({ to: '/attendance', search: {} }),
    })
  }
  if (data.cantSignIn) {
    const names = data.cantSignInRows.map((r) => r.name)
    needs.push({
      id: 'cantSignIn',
      icon: KeyRound,
      title: k('waiting.cant', { count: data.cantSignIn, n: n(data.cantSignIn) }),
      subtitle: names.length === 0 ? undefined : names.length <= (phone ? 1 : 2) ? names.join(k('waiting.and')) : k('waiting.cantMore', { names: names.slice(0, phone ? 1 : 2).join(', '), n: n(names.length - (phone ? 1 : 2)) }),
      link: push({ to: '/staff', search: { show: 'cantSignIn' } }),
    })
  }
  if (needs.length === 0) return null
  const filled = phone ? undefined : needs.find((x) => x.act)?.id
  return (
    <section aria-labelledby="people-waiting" className="flex flex-col">
      <SectionHead id="people-waiting" className="mt-0" title={k('waiting.title')} />
      <GroupedList>
        {needs.map((need) =>
          need.id === filled ? (
            <ListRow
              key={need.id}
              icon={need.icon}
              title={need.title}
              subtitle={need.subtitle}
              control={
                <Button onClick={need.link.onPress} className="whitespace-nowrap">
                  {need.act}
                </Button>
              }
            />
          ) : (
            <ListRow key={need.id} icon={need.icon} title={need.title} subtitle={need.subtitle} href={need.link.href} onPress={need.link.onPress} />
          ),
        )}
      </GroupedList>
    </section>
  )
}

const goTo = (link: { href: string; onPress: () => void }) => ({ href: link.href, onClick: link.onPress })
