/**
 * The wide Today band's picture strip, by role (P-1, round 4 T band):
 * - admin and principal: one tile per classroom expected today, the kit's
 *   scale strip (R4-4: tiles up to 12, grade rows above);
 * - teacher: the day's periods along a line, the one up next filled;
 * - accountant: today's payments as blocks sized by amount, cash and bank.
 * Nothing here reads anything: the role's Today hook hands each strip its data.
 */
import { ScaleStrip, type ScaleRoom } from '@edforge/ui'
import { ATTENDANCE_TARGET } from '@edforge/config/attendance'
import { useTranslation } from '@edforge/i18n'
import type { DayRow } from '../../lib/teacher-day'
import { shortClock } from '../../lib/teacher-day'
import { classAttendanceHref } from '../../lib/today-moments'
import { cn } from '../../lib/utils'
import { useGo, useNum, useWholeMoney } from '../home/phone/hooks'
import type { PaymentBlock } from './useTodayContent'

export function ClassroomStrip({ rooms }: { rooms: ScaleRoom[] }) {
  const go = useGo()
  if (rooms.length === 0) return null
  // The 90 % line wherever attendance is judged (Q7, S3-01): a classroom below it fills gold.
  return <ScaleStrip rooms={rooms} target={ATTENDANCE_TARGET} onOpen={(room) => room.href && go(room.href)()} />
}

/** The teacher's periods today, in timetable order: time, class, then its room or roll call. */
export function PeriodStrip({ periods }: { periods: DayRow[] }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const go = useGo()
  return (
    <ol
      aria-label={t('todayWide.periodsLabel')}
      className="m-0 grid list-none gap-x-3 gap-y-3 p-0"
      style={{ gridTemplateColumns: `repeat(${periods.length}, minmax(0, 1fr))` }}
    >
      {periods.map((row) => {
        // The roll still to take: a class whose period has begun, or the one up next, not yet marked.
        const due = row.kind === 'class' && (row.pill === 'notTaken' || (row.pill === 'next' && row.roll !== undefined && row.roll !== 'taken'))
        const next = row.kind === 'class' && row.pill === 'next'
        const sub =
          row.kind === 'class'
            ? due
              ? t('phoneToday.day.notTaken')
              : row.room
                ? t('phoneToday.deck.upNext.room', { room: row.room })
                : null
            : t('phoneToday.deck.upNext.time', { start: num(shortClock(row.start)), end: num(shortClock(row.end)) })
        const title = row.kind === 'class' ? row.name : row.kind === 'free' ? t('phoneToday.day.free') : row.name
        const body = (
          <>
            <span className="relative flex h-4 items-center" aria-hidden="true">
              <span className="absolute inset-x-0 top-1/2 h-px bg-[rgb(var(--border-primary)/0.15)]" />
              <span
                className={cn(
                  'relative block h-3.5 w-3.5 rounded-full border-2',
                  due || next ? 'border-[rgb(var(--crayon-gold))] bg-[rgb(var(--crayon-gold))]' : 'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--background-secondary))]',
                )}
              />
            </span>
            <span className="mt-1.5 block text-xs font-semibold tabular-nums text-[rgb(var(--crayon-teal-ink))]">{num(shortClock(row.start))}</span>
            <span className={cn('block truncate text-phone-subhead font-semibold leading-5', row.done ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]')}>
              {title}
            </span>
            {sub && (
              <span className={cn('block text-phone-footnote leading-4', due ? 'font-semibold text-[rgb(var(--crayon-gold-ink))]' : 'text-[rgb(var(--text-secondary))]')}>{sub}</span>
            )}
          </>
        )
        if (row.kind !== 'class') return <li key={row.key} className="min-w-0">{body}</li>
        const href = due ? classAttendanceHref(row.sectionId) : `/academics/classrooms/${row.sectionId}`
        return (
          <li key={row.key} className="min-w-0">
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault()
                go(href)()
              }}
              className="block rounded-md no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
            >
              {body}
            </a>
          </li>
        )
      })}
    </ol>
  )
}

/** Today's payments as blocks sized by amount, oldest first; cash and bank in their two crayons. */
export function PaymentStrip({ blocks, paid, split }: { blocks: PaymentBlock[]; paid: number; split: { cash: number; bank: number } | null }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useWholeMoney()
  if (blocks.length === 0) return null
  // Every payment of the day is listed only when the summary's list holds them all; else say how many it shows.
  const caption =
    blocks.length === paid
      ? t('todayWide.paymentsSince', { count: blocks.length, n: num(blocks.length), time: num(shortClock(blocks[0].at)) })
      : t('todayWide.paymentsLatest', { n: num(blocks.length), total: num(paid) })
  return (
    <div className="grid gap-2">
      <ol aria-label={t('todayWide.paymentsLabel')} className="m-0 flex h-7 list-none gap-1 p-0">
        {blocks.map((b) => (
          <li
            key={b.id}
            title={`${num(shortClock(b.at))} · ${money(b.amount)}`}
            aria-label={t(b.cash ? 'todayWide.paymentCash' : 'todayWide.paymentBank', { amount: money(b.amount), time: num(shortClock(b.at)) })}
            className={cn('block min-w-1.5 rounded-md', b.cash ? 'bg-[rgb(var(--crayon-orange))]' : 'bg-[rgb(var(--crayon-blue))]')}
            style={{ flexGrow: Math.max(b.amount, 0), flexBasis: 0 }}
          />
        ))}
      </ol>
      <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
        {split && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="block h-2.5 w-2.5 rounded-sm bg-[rgb(var(--crayon-orange))]" />
              {t('todayWide.cash')} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(split.cash)}</b>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className="block h-2.5 w-2.5 rounded-sm bg-[rgb(var(--crayon-blue))]" />
              {t('todayWide.bank')} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(split.bank)}</b>
            </span>
          </>
        )}
        <span className="ml-auto">{caption}</span>
      </p>
    </div>
  )
}
