/**
 * What this payment will do, and the one filled button that does it. When the
 * connection drops after Take, the form holds still and the button checks
 * before the money can be taken again.
 */
import { AlertCircle, RefreshCw } from 'lucide-react'
import { cn, focusRingInset } from '@edforge/ui'
import type { Counter } from './useCounter'
import { useCounterWords } from './words'

/** Why Take is off, in words; null when it is on. */
export function useTakeHold(c: Counter) {
  const { k, money } = useCounterWords()
  switch (c.hold) {
    case null:
      return null
    case 'enter-amount':
      return k('hold.amount')
    case 'place-extra':
      return k('hold.place', { amount: money(c.sums.extra) })
    case 'nothing-over':
      return k('nothingOver', { amount: money(c.sums.extra) })
    case 'enter-cash-given':
      return k('hold.given')
    case 'cash-short':
      return k('short', { amount: money(c.sums.cashShort) })
    case 'reference':
      return k('hold.reference')
    case 'discount':
      return k('hold.discount')
    case 'date':
      return k('hold.date')
    case 'offline':
      return k('hold.offline')
    case 'held':
      return k('hold.held')
  }
}

export function useTakeLabel(c: Counter) {
  const { k, money } = useCounterWords()
  if (c.state === 'unsure' || c.state === 'checking') return k('checkRecorded')
  return c.recent ? k('takeAgain', { amount: money(c.sums.taken) }) : k('take', { amount: money(c.sums.taken) })
}

export function TakeCard({ c, studentName }: { c: Counter; studentName: string }) {
  const { k, money } = useCounterWords()
  const hold = useTakeHold(c)
  const label = useTakeLabel(c)
  const unsure = c.state === 'unsure' || c.state === 'checking'
  const first = studentName.split(' ')[0] ?? studentName
  const { sums } = c
  const row = (name: string, value: string) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-[rgb(var(--separator))] py-1.75 text-sm last:border-b-0">
      <span className="text-[rgb(var(--text-secondary))]">{name}</span>
      <b className="text-right font-semibold tabular-nums">{value}</b>
    </div>
  )

  return (
    <div className="sticky bottom-4 mt-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4 shadow-raised">
      {unsure ? (
        <div role="alert" className="mb-3 flex items-start gap-2 text-sm">
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--state-danger-fg))]" />
          <span>
            <b className="block">{k('mayBeRecorded')}</b>
            {k('connectionDropped')}
          </span>
        </div>
      ) : (
        <div className="mb-3">
          {row(k('account', { name: first }), sums.left > 0 ? k('owedAfter', { amount: money(sums.left) }) : k('paidUp'))}
          {row(k('drawerCash'), sums.drawerCash > 0 ? `+ ${money(sums.drawerCash)}` : k('noChange'))}
        </div>
      )}
      {hold && (!unsure || c.hold === 'offline') ? <p className="mt-0 mb-2.5 text-center text-sm">{hold}</p> : null}
      <button
        type="button"
        data-task-commit=""
        onClick={() => void (unsure ? c.check() : c.take())}
        disabled={c.state === 'busy' || c.state === 'checking' || c.hold === 'offline' || (!unsure && !!hold) || (!unsure && c.lines.length === 0)}
        aria-busy={c.state === 'busy' || c.state === 'checking' || undefined}
        className={cn(
          'ef-press inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--tint))] px-4 text-phone-subhead font-semibold text-[rgb(var(--on-tint))] disabled:cursor-not-allowed disabled:opacity-45',
          focusRingInset,
        )}
      >
        {unsure ? <RefreshCw aria-hidden="true" className="h-4 w-4" /> : null}
        {c.state === 'busy' ? k('taking') : label}
      </button>
    </div>
  )
}
