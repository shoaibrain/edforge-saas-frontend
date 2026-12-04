/**
 * The People overview upright on a phone (#756 §6.4, board E1), a Level-2
 * place that keeps the dock: two stat cards, Needs you with the staff who
 * can't sign in first (PE-1), who is away today, and the row that opens the
 * account sheet, where users, access and roles are set up. No teaching load
 * and nothing "coming soon" (X-5).
 *
 * Every figure comes from what the People screens already read: the roster
 * (staff, leave, classrooms, accounts), today's staff attendance (the same
 * read as the day list) and the staff summary the dock's Staff badge reads,
 * under its query key. A figure with no source is left out, never a zero.
 * On its side the phone keeps `PhonePeople`.
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarX, ChevronRight, KeyRound, Lock, Phone, Presentation, SlidersHorizontal, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useTenantContext } from '@edforge/forms'
import { openAccountSheet } from '@edforge/config/account-sheet'
import { Button, EmptyState, GroupedList, ListRow, MobileCardRow, MobilePageFrame, RowInitials, cn, focusRing, type CrayonHue } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster, useSchoolConfig, useStaffAttendance, useStaffCantSignIn } from '../../hooks/usePeopleData'
import { awayPeople, buildRegister, hasFlag, inToday, jobKey, leaveTypeKey, needsYou, phoneNeeds, type AwayPerson, type PhoneNeed, type PhoneNeedKind } from '../../lib/people'
import { usePush } from './push'

const NEED_LOOK: Record<PhoneNeedKind, { icon: LucideIcon; tone: CrayonHue }> = {
  signIn: { icon: KeyRound, tone: 'orange' },
  requests: { icon: CalendarX, tone: 'teal' },
  leftlogin: { icon: Lock, tone: 'red' },
  noroom: { icon: Presentation, tone: 'violet' },
  nophone: { icon: Phone, tone: 'blue' },
}

const HEADING = 'm-0 mb-2 mt-6 text-xl font-bold leading-tight tracking-[-0.01em] text-[rgb(var(--text-primary))]'

interface Stat {
  key: string
  label: string
  value: string
  sub: string
  warn?: boolean
}

/** A stat card (#756 §3.3): padding 14, radius 20; the figure 22 / 28 bold. */
function StatCard({ label, value, sub, warn }: Stat) {
  return (
    <div className="min-w-0 rounded-[20px] bg-[rgb(var(--background-secondary))] p-3.5">
      <p className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{label}</p>
      <p className={cn('m-0 mt-1 text-phone-title3 font-bold leading-7 tracking-[-0.02em] tabular-nums', warn ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-primary))]')}>{value}</p>
      <p className="m-0 mt-0.5 text-phone-footnote text-[rgb(var(--text-tertiary))]">{sub}</p>
    </div>
  )
}

export function PortraitPeople() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { format } = useSchoolDate()
  const { rows, counts, leaves, today, ready, error, refetch, leaveMissing, classroomsReady } = usePeopleRoster(schoolId)
  const config = useSchoolConfig(schoolId)
  const attendanceOn = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const summaryCantSignIn = useStaffCantSignIn(schoolId, isLead)
  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const lines = useMemo(() => buildRegister(rows, leaves, day, today), [rows, leaves, day, today])
  const n = (v: number) => localDigits(v, i18n.language)

  if (!schoolId) return null

  // Today's figures. "In today" only where staff attendance is kept, and "Not taken" until it is saved;
  // a school without it sees who is on staff instead. Who is away needs the leader's leave read.
  const tally = inToday(lines, day)
  const inCard: Stat | null = !attendanceOn
    ? { key: 'staff', label: t('peopleOverview.phone.stat.onStaff'), value: n(counts.onStaff), sub: t('peopleOverview.phone.stat.onStaffSub', { n: n(counts.working) }) }
    : !attendance.isSuccess
      ? null
      : tally
        ? { key: 'in', label: t('peopleOverview.phone.stat.inToday'), value: t('peopleOverview.phone.stat.inOf', { n: n(tally.in), of: n(tally.of) }), sub: t('peopleOverview.phone.stat.inSub') }
        : { key: 'in', label: t('peopleOverview.phone.stat.inToday'), value: t('peopleOverview.phone.stat.notTaken'), sub: t('peopleOverview.phone.stat.notTakenSub'), warn: true }
  const awayKnown = isLead && !leaveMissing
  const away = awayKnown ? awayPeople(rows, day ? lines : null) : []
  const onLeave = away.filter((a) => !a.notIn).length
  const notIn = away.length - onLeave
  const awayCard: Stat | null = awayKnown
    ? {
        key: 'away',
        label: t('peopleOverview.phone.stat.away'),
        value: n(away.length),
        sub:
          away.length === 0
            ? t('peopleOverview.phone.stat.nobody')
            : [
                onLeave > 0 && t('peopleOverview.phone.onLeave', { count: onLeave, n: n(onLeave) }),
                notIn > 0 && t('peopleOverview.phone.stat.notIn', { count: notIn, n: n(notIn) }),
              ]
                .filter(Boolean)
                .join(' · '),
        warn: away.length > 0,
      }
    : null
  const stats = [inCard, awayCard].filter((s): s is Stat => s !== null)

  // The dock's Staff badge figure; the roster's own count only when that read has no answer.
  const cantSignIn = summaryCantSignIn ?? (rows.some((r) => r.login !== 'unknown') ? counts.cantSignIn : undefined)
  const needs = isLead ? phoneNeeds(needsYou(rows, leaves), cantSignIn, classroomsReady) : []
  const needLink = (need: PhoneNeed) => {
    switch (need.kind) {
      case 'signIn':
        return push({ to: '/staff', search: {} })
      case 'requests':
        return push({ to: '/leave', search: {} })
      case 'leftlogin': {
        // No list on the phone shows people who left: open the first one's sign-in, to turn it off.
        const first = rows.find((r) => hasFlag(r, 'leftlogin'))
        return first ? push({ to: '/staff/$staffId', params: { staffId: first.id }, search: { tab: 'access' } }) : push({ to: '/staff', search: {} })
      }
      case 'noroom':
      case 'nophone':
        return push({ to: '/staff', search: { flag: need.kind } })
    }
  }

  const awayLine = (a: AwayPerson) => {
    const job = t(jobKey(a.row.staff.role), { defaultValue: a.row.staff.role })
    if (a.notIn) return t('peopleOverview.phone.awayNotIn', { job })
    if (!a.leave) return t('peopleOverview.phone.awayMarked', { job })
    return t('peopleOverview.phone.awayLeave', { job, type: t(leaveTypeKey(a.leave.leaveType, archetype)).toLowerCase() })
  }
  const until = (a: AwayPerson) =>
    a.leave ? (a.leave.endDate.slice(0, 10) <= today ? t('peopleOverview.phone.tillToday') : t('peopleOverview.phone.till', { date: format(a.leave.endDate, 'monthDay') })) : undefined

  const loading = !ready || (isLead && config.isPending) || (attendanceOn && attendance.isPending)
  return (
    <MobilePageFrame title={t('peopleOverview.title')} chrome="root" state={error ? 'error' : loading ? 'loading' : 'ready'} onRetry={refetch} errorTitle={t('staffList.error')}>
      {rows.length === 0 ? (
        <EmptyState
          size="card"
          title={t('peopleOverview.first.title')}
          description={t('peopleOverview.first.body')}
          action={isAdmin ? <Button onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</Button> : undefined}
        />
      ) : (
        <div className="flex flex-col">
          {stats.length > 0 && (
            <div className={cn('grid gap-3', stats.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
              {stats.map((s) => (
                <StatCard {...s} key={s.key} />
              ))}
            </div>
          )}

          {needs.length > 0 && (
            <>
              <h2 className={cn(HEADING, stats.length === 0 && 'mt-0')}>{t('peopleOverview.phone.needsYou')}</h2>
              <GroupedList aria-label={t('peopleOverview.phone.needsYou')}>
                {needs.map((need) => (
                  <ListRow
                    key={need.kind}
                    icon={NEED_LOOK[need.kind].icon}
                    iconTone={NEED_LOOK[need.kind].tone}
                    title={t(`peopleOverview.phone.needRow.${need.kind}`, { count: need.count, n: n(need.count) })}
                    truncate
                    {...needLink(need)}
                  />
                ))}
              </GroupedList>
            </>
          )}

          {away.length > 0 && (
            <>
              <h2 className={HEADING}>{t('peopleOverview.phone.awayToday')}</h2>
              <GroupedList aria-label={t('peopleOverview.phone.awayToday')}>
                {away.map((a) => (
                  <MobileCardRow
                    key={a.row.id}
                    leading={<RowInitials name={a.row.name} />}
                    title={a.row.name}
                    meta={awayLine(a)}
                    trailing={until(a)}
                    {...push({ to: '/staff/$staffId', params: { staffId: a.row.id }, search: {} })}
                  />
                ))}
              </GroupedList>
            </>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={openAccountSheet}
              className={cn('mt-6 flex min-h-14 w-full items-center gap-3 rounded-2xl border-0 bg-[rgb(var(--background-tertiary))] px-3.5 text-left', focusRing)}
            >
              <SlidersHorizontal aria-hidden="true" strokeWidth={2} className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" />
              <span className="flex-1 text-sm leading-[1.35] text-[rgb(var(--text-secondary))]">{t('peopleOverview.phone.setup')}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
            </button>
          )}
        </div>
      )}
    </MobilePageFrame>
  )
}
