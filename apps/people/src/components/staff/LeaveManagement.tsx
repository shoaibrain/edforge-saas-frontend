/**
 * One person's leave on their profile (Leave and records), drawn as the
 * approved "My leave" screen draws it: a sentence that says how much of the
 * year they have been away, the days themselves by month (taken, approved and
 * coming up, asked and waiting), then what is coming up and what came
 * before. Whoever decides leave answers a waiting request in its row and can
 * cancel approved leave that has not started.
 */
import { useMemo, type ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { bsOf, getBsMonthNames, localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { StatusWord, cn, type StatusWordTone } from '@edforge/ui'
import { useConfirm } from '../people-ui/confirm'
import { tonal } from '../people-ui/tones'
import { addDays, daysBetween, weekdayOf, isHalfDay, isTaken, isWaiting, leaveTypeKey, workingDaysOff, type LeaveRow, type LeaveState } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { useStaffLeaveRequests } from '../../hooks'
import { useLeaveDecisions } from '../../hooks/useLeaveDecisions'

type DayKind = 'taken' | 'coming' | 'asked'

const DAY: Record<DayKind, string> = {
  taken: 'bg-[rgb(var(--text-primary))] text-[rgb(var(--background-secondary))]',
  coming: 'border-[1.5px] border-[rgb(var(--text-primary))] text-[rgb(var(--text-primary))]',
  asked: 'border border-dashed border-[rgb(var(--text-secondary))] text-[rgb(var(--text-secondary))]',
}

const KEY: Record<DayKind, string> = {
  taken: 'bg-[rgb(var(--text-primary))]',
  coming: 'border-[1.5px] border-[rgb(var(--text-primary))]',
  asked: 'border border-dashed border-[rgb(var(--text-secondary))]',
}

const TONE: Record<LeaveState, StatusWordTone> = { wait: 'warning', ok: 'success', away: 'neutral', taken: 'neutral', no: 'neutral', cancelled: 'neutral' }

const OUTLINE =
  'inline-flex h-8 touch:h-11 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-50'

function stateOf(l: LeaveRequestResponseDto, today: string): LeaveState {
  if (isWaiting(l.status)) return 'wait'
  if (l.status === 'rejected') return 'no'
  if (l.status === 'cancelled') return 'cancelled'
  if (!isTaken(l.status)) return 'taken'
  const start = l.startDate.slice(0, 10)
  const end = l.endDate.slice(0, 10)
  return start <= today && end >= today ? 'away' : end < today ? 'taken' : 'ok'
}

export function LeaveManagement({
  staffId,
  firstName,
  canDecide = false,
  yearStart,
  yearName,
  schoolDays,
}: {
  staffId: string
  firstName: string
  /** Approve, turn down and cancel: the Principal or a TenantAdmin (manage:staff). Everyone else reads. */
  canDecide?: boolean
  /** The school year's first day; the calendar year's when the school has none. */
  yearStart?: string
  yearName?: string
  schoolDays: readonly number[]
}) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.language
  const n = (v: number) => localDigits(v, language)
  const { today, calendar, format, formatRange } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const { askReason, sheet: reasonSheet } = useConfirm()
  const decisions = useLeaveDecisions()
  const leave = useStaffLeaveRequests(staffId)
  const from = yearStart ?? `${today.slice(0, 4)}-01-01`

  const rows = useMemo<LeaveRow[]>(
    () =>
      (leave.data ?? [])
        .map((l) => ({ leave: l, state: stateOf(l, today), days: workingDaysOff(l, schoolDays), overlaps: 0 }))
        .sort((a, b) => a.leave.startDate.localeCompare(b.leave.startDate)),
    [leave.data, today, schoolDays],
  )

  const comingUp = rows.filter((r) => (r.state === 'wait' || r.state === 'ok' || r.state === 'away') && r.leave.endDate.slice(0, 10) >= today)
  const past = rows.filter((r) => !comingUp.includes(r)).reverse()
  const earlier = past.filter((r) => r.leave.endDate.slice(0, 10) >= from)
  const before = past.filter((r) => r.leave.endDate.slice(0, 10) < from)

  const taken = rows.filter((r) => isTaken(r.leave.status))
  const away = taken.reduce((sum, r) => (r.leave.startDate.slice(0, 10) > today || r.leave.endDate.slice(0, 10) < from ? sum : sum + workingDaysOff(r.leave, schoolDays, from, r.leave.endDate.slice(0, 10) < today ? r.leave.endDate.slice(0, 10) : today)), 0)
  const ahead = taken.reduce((sum, r) => (r.leave.endDate.slice(0, 10) <= today ? sum : sum + workingDaysOff(r.leave, schoolDays, r.leave.startDate.slice(0, 10) > today ? r.leave.startDate.slice(0, 10) : addDays(today, 1), r.leave.endDate.slice(0, 10))), 0)
  const waiting = comingUp.filter((r) => r.state === 'wait').length

  const open = new Set(schoolDays)
  const days = new Map<string, DayKind>()
  for (const r of rows) {
    if (r.state === 'no' || r.state === 'cancelled') continue
    for (const d of daysBetween(r.leave.startDate.slice(0, 10), r.leave.endDate.slice(0, 10))) {
      if (d < from || !open.has(weekdayOf(d))) continue
      const kind: DayKind = r.state === 'wait' ? 'asked' : d <= today ? 'taken' : 'coming'
      if (!days.has(d) || kind === 'taken') days.set(d, kind)
    }
  }
  const months = monthsOf([...days.keys()].sort(), calendar, language)

  const more = [
    ahead > 0 && t('leave.person.moreApproved', { count: ahead, n: n(ahead) }),
    waiting > 0 && t('leave.person.waiting', { count: waiting, n: n(waiting) }),
  ].filter((s): s is string => !!s)
  const lead = [
    away > 0 ? t('leave.person.away', { count: away, n: n(away), name: firstName }) : t('leave.person.noneAway', { name: firstName }),
    more.length === 2 ? t('leave.person.and', { a: more[0], b: more[1] }) : more.length === 1 ? t('leave.person.one', { a: more[0] }) : '',
  ]
    .filter(Boolean)
    .join(' ')

  const typeOf = (l: LeaveRequestResponseDto) => {
    const type = t(leaveTypeKey(l.leaveType, archetype))
    return isHalfDay(l.durationType) ? t('today.halfDay', { what: type }) : type
  }
  const when = (l: LeaveRequestResponseDto) => (l.startDate.slice(0, 10) === l.endDate.slice(0, 10) ? `${weekdayName(weekdayOf(l.startDate.slice(0, 10)), language)} ${format(l.startDate, 'monthDay')}` : formatRange(l.startDate, l.endDate, 'monthDay'))
  const gregorian = (l: LeaveRequestResponseDto) =>
    calendar === 'bikram_sambat'
      ? l.startDate.slice(0, 10) === l.endDate.slice(0, 10)
        ? format(l.startDate, 'monthDay', { calendar: 'gregorian' })
        : formatRange(l.startDate, l.endDate, 'monthDay', { calendar: 'gregorian' })
      : undefined

  const turnDown = async (r: LeaveRow) => {
    const reason = await askReason({ title: t('common.phone.turnDownTitle', { name: firstName }), body: t('common.phone.turnDownBody'), reasonLabel: t('leaveBoard.look.reason'), confirmLabel: t('leaveBoard.do.turnDown'), tone: 'danger' })
    if (reason) decisions.turnDown(r, reason)
  }
  const cancel = async (r: LeaveRow) => {
    const reason = await askReason({ title: t('leaveBoard.do.cancelConfirm'), body: t('common.phone.cancelBody', { name: firstName }), reasonLabel: t('leaveBoard.look.cancelReason'), confirmLabel: t('leaveBoard.do.cancel'), cancelLabel: t('leaveBoard.do.back'), tone: 'danger' })
    if (reason) decisions.cancel(r, reason)
  }

  if (leave.isPending) {
    return <p className="text-sm text-[rgb(var(--text-secondary))]" role="status">{t('leaveBoard.loading')}</p>
  }
  if (leave.isError) {
    return (
      <p className="flex items-center gap-3 text-sm text-[rgb(var(--text-secondary))]" role="alert">
        {t('leaveBoard.error')}
        <button type="button" className={OUTLINE} onClick={() => void leave.refetch()}>{t('staffList.retry')}</button>
      </p>
    )
  }

  const row = (r: LeaveRow, trailing: ReactNode, sub?: string) => (
    <li key={r.leave.leaveId} className={cn('flex items-center gap-3 px-4 py-2', sub ? 'min-h-14' : 'min-h-12')}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-phone-subhead font-medium leading-5.5 text-[rgb(var(--text-primary))]">
          {typeOf(r.leave)} · {when(r.leave)}
        </span>
        {sub && <span className={cn('block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]', r.state === 'no' ? 'break-words' : 'truncate')}>{sub}</span>}
      </span>
      {trailing}
    </li>
  )
  const H2 = 'font-display text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))] px-1'
  const GROUP = 'm-0 flex list-none flex-col overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))] p-0'

  const answer = (r: LeaveRow) => {
    const busy = decisions.busy === r.leave.leaveId
    if (r.state === 'wait' && canDecide) {
      return (
        <span className="flex flex-none gap-2">
          <button type="button" className={tonal('action')} disabled={busy} onClick={() => decisions.approve(r)} aria-label={t('leaveBoard.do.approveFor', { name: firstName })}>
            {t('leaveBoard.do.approve')}
          </button>
          <button type="button" className={OUTLINE} disabled={busy} onClick={() => void turnDown(r)} aria-label={t('leaveBoard.do.turnDownFor', { name: firstName })}>
            {t('leaveBoard.do.turnDown')}
          </button>
        </span>
      )
    }
    return (
      <span className="flex flex-none items-center gap-2">
        <StatusWord tone={TONE[r.state]} label={t(`leaveBoard.state.${r.state}`)} />
        {r.state === 'ok' && canDecide && (
          <button type="button" className={OUTLINE} disabled={busy} onClick={() => void cancel(r)}>
            {t('leaveBoard.do.cancel')}
          </button>
        )}
      </span>
    )
  }
  const comingSub = (r: LeaveRow) => {
    const l = r.leave
    if (r.state === 'wait') return t('leave.person.asked', { when: daysAgo(t, l.createdAt, today, language) ?? t('time.today') })
    return [t('leave.person.schoolDays', { count: r.days, n: n(r.days) }), gregorian(l)].filter(Boolean).join(' · ')
  }
  /** Why it was turned down, which the panel says the person sees. */
  const refusal = (r: LeaveRow) => (r.state === 'no' ? r.leave.rejectionReason : undefined)
  const pastValue = (r: LeaveRow) =>
    r.state === 'no' || r.state === 'cancelled' ? (
      <span className="flex-none text-phone-footnote leading-4.5 text-[rgb(var(--text-tertiary))]">{t(`leaveBoard.state.${r.state}`)}</span>
    ) : (
      <span className="flex-none text-phone-footnote leading-4.5 tabular-nums text-[rgb(var(--text-secondary))]">{t('leave.person.days', { count: r.days, n: n(r.days) })}</span>
    )

  return (
    <section className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,463px)]" aria-label={t('leave.person.label')}>
      <div className="flex min-w-0 flex-col gap-4">
        {yearName && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('leave.person.year', { year: yearName })}</p>}
        <h2 className="max-w-107.5 font-display text-phone-title2 font-semibold leading-8 text-[rgb(var(--text-primary))]">{lead}</h2>
        {months.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-x-7 gap-y-3.5 rounded-xl bg-[rgb(var(--background-secondary))] px-4.5 py-4" role="img" aria-label={t('leave.person.strip', { year: yearName ?? '' })}>
              {months.map((m) => (
                <div key={m.key} className="flex flex-col gap-2">
                  <span className="text-phone-footnote font-semibold leading-5.5 text-[rgb(var(--text-secondary))]">{m.label}</span>
                  <span className="flex flex-wrap gap-1.25">
                    {m.days.map((d) => (
                      <span key={d.iso} className={cn('inline-flex size-7.5 items-center justify-center rounded-lg text-xs font-semibold tabular-nums', DAY[days.get(d.iso)!])}>
                        {d.label}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-1.5 px-0.5 text-phone-footnote leading-5.5 text-[rgb(var(--text-secondary))]">
              {(['taken', 'coming', 'asked'] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn('inline-block size-2.75 rounded-[3px]', KEY[k])} aria-hidden="true" />
                  {t(`leave.person.key.${k}`)}
                </span>
              ))}
            </p>
          </div>
        )}
        {rows.length === 0 && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('profile.phone.noLeave')}</p>}
      </div>

      {rows.length > 0 && (
        <div className="flex min-w-0 flex-col gap-6">
          {comingUp.length > 0 && (
            <section className="flex flex-col gap-2" aria-label={t('phoneLists.leave.comingUp')}>
              <h3 className={H2}>{t('phoneLists.leave.comingUp')}</h3>
              <ul className={GROUP}>{comingUp.map((r) => row(r, answer(r), comingSub(r)))}</ul>
            </section>
          )}
          {earlier.length > 0 && (
            <section className="flex flex-col gap-2" aria-label={t('leave.person.earlier')}>
              <h3 className={H2}>{t('leave.person.earlier')}</h3>
              <ul className={GROUP}>{earlier.map((r) => row(r, pastValue(r), refusal(r)))}</ul>
            </section>
          )}
          {before.length > 0 && (
            <section className="flex flex-col gap-2" aria-label={t('leave.person.before')}>
              <h3 className={H2}>{t('leave.person.before')}</h3>
              <ul className={GROUP}>{before.map((r) => row(r, pastValue(r), refusal(r)))}</ul>
            </section>
          )}
        </div>
      )}
      {reasonSheet}
    </section>
  )
}

interface Month {
  key: string
  label: string
  days: Array<{ iso: string; label: string }>
}

/** The days by month in the school's calendar, months in order. */
function monthsOf(days: readonly string[], calendar: string, language: string): Month[] {
  const out: Month[] = []
  const ne = language.startsWith('ne')
  for (const iso of days) {
    const bs = calendar === 'bikram_sambat' ? bsOf(iso) : null
    const key = bs ? `${bs.year}-${bs.month}` : iso.slice(0, 7)
    const label = bs
      ? getBsMonthNames(ne ? 'ne' : 'en')[bs.month - 1]
      : new Intl.DateTimeFormat(ne ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
    const day = localDigits(bs ? bs.day : Number(iso.slice(8, 10)), language)
    const last = out[out.length - 1]
    if (last?.key === key) last.days.push({ iso, label: day })
    else out.push({ key, label, days: [{ iso, label: day }] })
  }
  return out
}
