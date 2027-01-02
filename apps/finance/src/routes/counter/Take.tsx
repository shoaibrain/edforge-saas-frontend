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
      return k('overBills', { amount: money(c.sums.extra) })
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

/**
 * What the money does to the cash on hand. The admin and principal see the
 * counter's cash as the server counted it, before and after; an accountant's own
 * drawer can't be read, so only what this adds is said.
 */
export function DrawerCash({ adds, before }: { adds: number; before: number | undefined }) {
  const { k, money } = useCounterWords()
  if (before === undefined) return <>{adds > 0 ? `+ ${money(adds)}` : k('noChange')}</>
  return (
    <>
      {money(before)} <em>{adds > 0 ? '→' : k('noChangeAfter')}</em>
      {adds > 0 ? ` ${money(before + adds)}` : null}
    </>
  )
}

export function TakeCard({ c, studentName, commits }: { c: Counter; studentName: string; commits: boolean }) {
  const { k, money } = useCounterWords()
  const hold = useTakeHold(c)
  const label = useTakeLabel(c)
  const unsure = c.state === 'unsure' || c.state === 'checking'
  const first = studentName.split(' ')[0] ?? studentName
  const { sums } = c

  return (
    <div className="ct-bar">
      {unsure ? (
        <div role="alert" className="ct-unsure">
          <AlertCircle aria-hidden="true" />
          <p>
            <b>{k('mayBeRecorded')}</b> {k('connectionDropped')}
          </p>
        </div>
      ) : (
        <div className="ct-after">
          <div>
            <span>{k('account', { name: first })}</span>
            <b>{sums.left > 0 ? k('owedAfter', { amount: money(sums.left) }) : k('paidUp')}</b>
          </div>
          <div>
            <span>{k('drawerCash')}</span>
            <b>
              <DrawerCash adds={sums.drawerCash} before={c.cashInDrawer} />
            </b>
          </div>
        </div>
      )}
      <div className="ct-bar-foot">
        {hold && c.hold !== 'offline' && !unsure ? <p className="ct-why">{hold}</p> : null}
        {/* On a phone and a tablet in the hand the foot holds the button. */}
        {commits ? (
          <button
            type="button"
            data-task-commit=""
            onClick={() => void (unsure ? c.check() : c.take())}
            disabled={c.state === 'busy' || c.state === 'checking' || c.hold === 'offline' || (!unsure && !!hold) || (!unsure && c.lines.length === 0)}
            aria-busy={c.state === 'busy' || c.state === 'checking' || undefined}
            className={cn('ef-press ct-btn ct-btn-filled', focusRingInset)}
          >
            {unsure ? <RefreshCw aria-hidden="true" /> : null}
            {c.state === 'busy' ? k('taking') : label}
          </button>
        ) : null}
      </div>
    </div>
  )
}
