/**
 * The Leave board's Month view (P6, approved screen "Leave board", iPad and
 * desktop): what waits for a decision first, the oldest ask first, then who
 * is away today, then the month as a calendar of first names, approved in a
 * neutral fill and asking in an outline, never a coloured stripe. Closed
 * days (the weekly day off, holidays named from the school calendar) read
 * Closed. Each name and each waiting request opens the Decide panel.
 */
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { cn, focusRing } from '@edforge/ui'
import { covers, weekdayOf, type LeaveRow, type MonthDay, type PersonRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { daysAgo } from '../staff-list/quick-action'
import { useLeaveRange, useLeaveTypeWord } from './leave-words'

const GROUP = 'flex flex-col overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]'
const ROW = cn('flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[rgb(var(--background-tertiary))]', focusRing)
const PILL = cn('inline-flex h-9 touch:h-11 items-center rounded-full bg-[rgb(var(--background-secondary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] hover:bg-[rgb(var(--background-tertiary))]', focusRing)
const CIRCLE = cn('grid h-9 w-9 touch:h-11 touch:w-11 place-items-center rounded-full bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] hover:bg-[rgb(var(--background-tertiary))]', focusRing)
/** Names a day cell shows before "+N". */
const PER_DAY = 3

export interface LeaveMonthProps {
  rows: readonly LeaveRow[]
  weeks: readonly MonthDay[][]
  today: string
  decides: boolean
  /** The waiting requests shown, oldest ask first; `waitingTotal` counts them all. */
  waiting: readonly LeaveRow[]
  waitingTotal: number
  label: string
  bs: boolean
  thisMonth: boolean
  selectedId?: string
  personOf: (staffId: string) => PersonRow | undefined
  onOpen: (row: LeaveRow) => void
  onMonth: (delta: -1 | 1) => void
  onToday: () => void
  /** Department ("Everyone"), and the Month / List switch. */
  tools: ReactNode
}

export function LeaveMonth({ rows, weeks, today, decides, waiting, waitingTotal, label, bs, thisMonth, selectedId, personOf, onOpen, onMonth, onToday, tools }: LeaveMonthProps) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const range = useLeaveRange()
  const typeWord = useLeaveTypeWord()
  const n = (v: number) => localDigits(v, i18n.language)
  const awayToday = rows.filter((r) => r.state === 'away')
  const onDay = (day: string) => rows.filter((r) => r.state !== 'no' && covers(r.leave, day))
  const gregorian = (day: string) => (day.endsWith('-01') ? format(day, 'monthDay', { calendar: 'gregorian' }) : n(Number(day.slice(8, 10))))

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <section aria-labelledby="leave-waiting">
          <h2 id="leave-waiting" className="m-0 mb-2 px-1 font-display text-lg font-semibold text-[rgb(var(--text-primary))]">
            {decides ? t('leaveBoard.board.waitingYou') : t('leaveBoard.board.waitingPrincipal')} <span className="font-sans font-normal text-[rgb(var(--text-tertiary))]">{n(waitingTotal)}</span>
          </h2>
          {waiting.length === 0 ? (
            <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.noneWaiting')}</p>
          ) : (
            <div className={GROUP}>
              {waiting.map((r) => {
                const asked = daysAgo(t, r.leave.createdAt, today, i18n.language)
                return (
                  <button
                    key={r.leave.leaveId}
                    type="button"
                    aria-current={selectedId === r.leave.leaveId ? 'true' : undefined}
                    className={cn(ROW, selectedId === r.leave.leaveId && 'bg-[rgb(var(--tint-soft))]')}
                    onClick={() => onOpen(r)}
                    data-clarity-mask="true"
                  >
                    <StaffAvatar decorative name={r.leave.staffName || '?'} size="lg" staffId={r.leave.staffId} photoUrl={personOf(r.leave.staffId)?.staff.photoUrl} />
                    <span className="min-w-0">
                      <span className={cn('block truncate text-base', selectedId === r.leave.leaveId ? 'text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]')}>{r.leave.staffName}</span>
                      <span className="block text-sm text-[rgb(var(--text-secondary))]">
                        {[typeWord(r), range(r.leave.startDate, r.leave.endDate), t('leaveBoard.table.days', { count: r.days, n: n(r.days) })].join(' · ')}
                      </span>
                      {asked && <span className="block text-sm text-[rgb(var(--text-primary))]">{t('leaveBoard.board.asked', { when: asked })}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {!decides && waitingTotal > 0 && <p className="m-0 mt-2 px-4 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.principalDecides')}</p>}
        </section>

        <section aria-labelledby="leave-away-today">
          <h2 id="leave-away-today" className="m-0 mb-1.5 px-4 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('leaveBoard.awayToday')}</h2>
          {awayToday.length === 0 ? (
            <p className="m-0 px-4 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.nobodyToday')}</p>
          ) : (
            <div className={GROUP}>
              {awayToday.map((r) => (
                <button key={r.leave.leaveId} type="button" className={ROW} onClick={() => onOpen(r)} data-clarity-mask="true">
                  <StaffAvatar decorative name={r.leave.staffName || '?'} size="sm" staffId={r.leave.staffId} photoUrl={personOf(r.leave.staffId)?.staff.photoUrl} />
                  <span className="min-w-0">
                    <span className="block truncate text-base text-[rgb(var(--text-primary))]">{r.leave.staffName}</span>
                    <span className="block text-sm text-[rgb(var(--text-secondary))]">{typeWord(r)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={CIRCLE} aria-label={t('leaveBoard.prevMonth')} onClick={() => onMonth(-1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <b className="min-w-32 text-center text-lg font-semibold text-[rgb(var(--text-primary))]" aria-live="polite">{label}</b>
          <button type="button" className={CIRCLE} aria-label={t('leaveBoard.nextMonth')} onClick={() => onMonth(1)}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={PILL} aria-pressed={thisMonth} onClick={onToday}>{t('leaveBoard.board.today')}</button>
          <span className="flex-1" />
          {tools}
        </div>
        <div className="overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]">
          <div role="table" aria-label={label} className="text-sm">
            <div role="row" className="grid grid-cols-7">
              {weeks[0]?.map((d) => (
                <span key={d.day} role="columnheader" className="truncate px-2.5 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                  {weekdayName(weekdayOf(d.day), i18n.language, 'short')}
                </span>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={week[0]!.day} role="row" className="grid grid-cols-7 border-t border-[rgb(var(--separator))]">
                {week.map((d) => {
                  const people = d.inMonth && !d.closed ? onDay(d.day) : []
                  return (
                    <div
                      key={d.day}
                      role="cell"
                      aria-label={format(d.day, 'weekday')}
                      className={cn(
                        'min-h-24 min-w-0 border-l border-[rgb(var(--separator))] px-1.5 pb-1.5 pt-1 first:border-l-0',
                        d.closed && 'bg-[rgb(var(--background-tertiary))]',
                      )}
                    >
                      <span className={cn('mb-1 flex items-center justify-between gap-1 px-1', !d.inMonth && 'text-[rgb(var(--text-tertiary))]')}>
                        <b className={cn('font-semibold tabular-nums', d.today && 'grid h-6 min-w-6 place-items-center rounded-full bg-[rgb(var(--text-primary))] px-1 text-[rgb(var(--background-primary))]')}>{n(d.num)}</b>
                        {bs && d.inMonth && <small className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{gregorian(d.day)}</small>}
                      </span>
                      {d.closed ? (
                        <span className="block px-1 text-sm text-[rgb(var(--text-secondary))]">{d.closed.name ? t('leaveBoard.board.closedFor', { name: d.closed.name }) : t('leaveBoard.board.closed')}</span>
                      ) : (
                        <span className="flex flex-col gap-1">
                          {people.slice(0, PER_DAY).map((r) => {
                            const asks = r.state === 'wait'
                            const first = r.leave.staffName.split(' ')[0]
                            return (
                              <button
                                key={r.leave.leaveId}
                                type="button"
                                onClick={() => onOpen(r)}
                                aria-label={`${r.leave.staffName}, ${typeWord(r)}${asks ? `, ${t('leaveBoard.state.wait')}` : ''}`}
                                className={cn(
                                  'block min-h-6 w-full truncate rounded-md px-1.5 py-1 text-left text-xs',
                                  focusRing,
                                  selectedId === r.leave.leaveId
                                    ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                                    : asks
                                      ? 'text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--text-secondary))]'
                                      : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
                                )}
                                data-clarity-mask="true"
                              >
                                {asks ? t('leaveBoard.board.asks', { name: first }) : first}
                              </button>
                            )
                          })}
                          {people.length > PER_DAY && <span className="px-1.5 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.more', { n: n(people.length - PER_DAY) })}</span>}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <p className="m-0 px-4 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.key')}</p>
      </div>
    </div>
  )
}
