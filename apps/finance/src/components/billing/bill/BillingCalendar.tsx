/**
 * The billing calendar: the year as one band, the school's terms as bands
 * over the months they cover, and the twelve months. Each slot says billed,
 * now or to come; a billed slot can't be picked again. Several months can be
 * picked together (one invoice per month); a term or the year is one pick.
 */
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import type { PeriodPick, SlotState } from '../../../lib/finance'

export interface CalendarSlot {
  key: string
  name: string
  short: string
  state: SlotState
}

export interface BillingCalendarProps {
  year: { name: string; state: SlotState; note: string }
  terms: readonly (CalendarSlot & { span: number; range: string })[]
  months: readonly CalendarSlot[]
  pick: PeriodPick | null
  onPick: (pick: PeriodPick) => void
}

const SLOT = 'min-h-11 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const OFF = 'border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-primary))] hover:border-[rgb(var(--tint))]'
const ON = 'border-2 border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))]'
const BILLED = 'border-transparent bg-[rgb(var(--tint-soft)/0.45)] text-[rgb(var(--text-secondary))] cursor-default'

export function BillingCalendar({ year, terms, months, pick, onPick }: BillingCalendarProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`bill.period.${key}`, o)
  const stateWord = (s: SlotState) => k(`state.${s}`)
  const pickedMonths = pick?.kind === 'months' ? pick.keys : []

  const toggleMonth = (key: string) => {
    if (pick?.kind !== 'months') return onPick({ kind: 'months', keys: [key] })
    const keys = pickedMonths.includes(key) ? pickedMonths.filter((m) => m !== key) : [...pickedMonths, key].sort()
    onPick({ kind: 'months', keys: keys.length ? keys : [key] })
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-[rgb(var(--tint-soft)/0.35)] p-3" role="group" aria-label={k('calendar')}>
      <button
        type="button"
        aria-pressed={pick?.kind === 'year'}
        disabled={year.state === 'billed'}
        onClick={() => onPick({ kind: 'year' })}
        className={cn(SLOT, 'px-4 py-2.5 text-sm', year.state === 'billed' ? BILLED : pick?.kind === 'year' ? ON : OFF)}
      >
        <b className="text-[rgb(var(--text-primary))]">{k('year', { year: year.name })}</b> <span className="text-[rgb(var(--text-secondary))]">{year.note}</span>
      </button>
      {terms.length > 0 && (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, terms.reduce((n, x) => n + x.span, 0))}, minmax(0, 1fr))` }}>
          {terms.map((term) => {
            const on = pick?.kind === 'term' && pick.termId === term.key
            return (
              <button
                key={term.key}
                type="button"
                aria-pressed={on}
                disabled={term.state === 'billed'}
                onClick={() => onPick({ kind: 'term', termId: term.key })}
                style={{ gridColumn: `span ${Math.max(1, term.span)}` }}
                className={cn(SLOT, 'min-w-0 px-3 py-2 text-sm phone:px-1.5 phone:text-sm', term.state === 'billed' ? BILLED : on ? ON : OFF)}
              >
                <b className="text-[rgb(var(--text-primary))] phone:block">{term.name}</b>{' '}
                <span className={cn('phone:block', term.state === 'now' ? 'font-semibold text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]')}>
                  {term.state === 'later' || term.state === 'open' ? term.range : stateWord(term.state)}
                </span>
              </button>
            )
          })}
        </div>
      )}
      <div className="grid grid-cols-6 gap-1.5 2xl:grid-cols-12 phone:grid-cols-4">
        {months.map((m) => {
          const on = pickedMonths.includes(m.key)
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={on}
              disabled={m.state === 'billed'}
              onClick={() => toggleMonth(m.key)}
              className={cn(SLOT, 'flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-center', m.state === 'billed' ? BILLED : on ? ON : OFF)}
            >
              <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                <span aria-hidden="true">{m.short}</span>
                <span className="sr-only">{m.name}</span>
              </span>
              <span className={cn('flex items-center gap-0.5 text-sm', m.state === 'now' ? 'font-bold uppercase text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                {m.state === 'billed' && <Check className="h-3 w-3" aria-hidden="true" />}
                {m.state === 'billed' || m.state === 'now' ? (
                  stateWord(m.state)
                ) : (
                  <>
                    <span className="sr-only">{stateWord(m.state)}</span>
                    <span aria-hidden="true">{'\u00a0'}</span>
                  </>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
