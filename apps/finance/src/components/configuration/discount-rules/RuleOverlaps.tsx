/** How a rule stands against the other rules of its year on the same fees. */
import { cn } from '@edforge/ui'
import type { Overlap } from './discount-rule-model'
import { useRuleWords } from './rule-words'

export function RuleOverlaps({ overlaps }: { overlaps: readonly Overlap[] }) {
  const w = useRuleWords()
  if (overlaps.length === 0) return <p className="text-sm text-[rgb(var(--text-secondary))]">{w.k('overlap.none')}</p>
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {overlaps.map((o) => (
        <li
          key={o.rule.id}
          className={cn(o.outcome === 'never' || o.outcome === 'tie' ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}
        >
          {w.k(`overlap.${o.outcome}`, { name: o.rule.name, priority: o.rule.priority, fees: w.fees(o.feeTypes), children: o.from })}
        </li>
      ))}
    </ul>
  )
}
