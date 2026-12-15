/**
 * The Discount rules band: the rules of the current year and the fees they
 * cover, and how invoice generation applies them.
 */
import { Plus } from 'lucide-react'
import { PulseBand, PulseSection, cn } from '@edforge/ui'
import type { DiscountRule, FeeType } from '@edforge/types'
import { useRuleWords } from './rule-words'

export interface DiscountRulesBandProps {
  /** The current year's rules, or every rule when the school has no current year. */
  rules: readonly DiscountRule[]
  yearName?: string
  loading: boolean
  /** Absent when the user may not add one. */
  onNew?: () => void
}

export function DiscountRulesBand({ rules, yearName, loading, onNew }: DiscountRulesBandProps) {
  const w = useRuleWords()
  const k = (key: string, o?: Record<string, unknown>) => w.k(`band.${key}`, o)
  const fees = [...new Set(rules.flatMap((r) => r.applicableFeeTypes))] as FeeType[]
  return (
    <PulseBand
      label={w.k('title')}
      head={
        <>
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{w.k('title')}</b> · {k('head')}
          </span>
          <span className="flex-1" />
          {onNew ? (
            <button
              type="button"
              onClick={onNew}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]',
              )}
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[rgb(var(--action-primary-fg)/0.18)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              {w.k('new')}
            </button>
          ) : (
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{w.k('staffOnly')}</span>
          )}
        </>
      }
    >
      <PulseSection
        tone="teal"
        label={yearName ? k('year.label') : k('all.label')}
        value={loading ? '—' : w.num(rules.length)}
        unit={yearName ? k('year.unit', { count: rules.length, year: yearName }) : k('all.unit', { count: rules.length })}
        caption={loading ? undefined : fees.length > 0 ? k('fees', { fees: w.fees(fees) }) : k('noFees')}
      />
      <PulseSection tone="gold" label={k('how.label')}>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('how.text')}</p>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('how.kept')}</p>
      </PulseSection>
    </PulseBand>
  )
}
