import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@edforge/ui'
import type { DiscountRule } from '@edforge/types'
import { kindOf, neverUsed, overlapsOf, shapeOf, siblingsOf, studentsOf, type RuleYearGroup } from './discount-rule-model'
import { useRuleWords } from './rule-words'
import { useYearLabel } from '../../../hooks/useYearLabel'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'
const TAG = 'inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold'
const WARN_TAG = cn(TAG, 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]')

export function DiscountRulesList(p: {
  groups: readonly RuleYearGroup[]
  rules: readonly DiscountRule[]
  money: (n: number) => string
  selectedId?: string
  onOpen: (rule: DiscountRule) => void
  compact?: boolean
  empty: ReactNode
}) {
  const w = useRuleWords()
  const k = (key: string, o?: Record<string, unknown>) => w.k(`table.${key}`, o)
  const { label: yearLabel } = useYearLabel()
  const side = p.compact ? 'hidden 2xl:table-cell' : 'hidden sm:table-cell'
  const sideOff = p.compact ? '2xl:hidden' : 'sm:hidden'
  const onKey = (e: KeyboardEvent<HTMLElement>, rule: DiscountRule) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(rule)
    }
  }
  if (p.groups.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        {p.empty}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[rgb(var(--border-secondary))]">
            <tr>
              <th className={TH}>{k('rule')}</th>
              <th className={cn(TH, 'text-right')}>{k('discount')}</th>
              <th className={cn(TH, side)}>{k('fees')}</th>
              <th className={cn(TH, 'hidden text-right sm:table-cell')}>{k('priority')}</th>
            </tr>
          </thead>
          {p.groups.map((g) => (
            <tbody key={g.yearId} className="divide-y divide-[rgb(var(--border-secondary))] border-t border-[rgb(var(--border-secondary))]">
              <tr className="bg-[rgb(var(--background-primary))]">
                <td colSpan={4} className="px-3 py-2 text-xs text-[rgb(var(--text-secondary))]">
                  <span className="inline-flex items-center gap-2">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{g.year ? yearLabel(g.year) : k('unknownYear')}</b>
                    {g.year?.isCurrent && (
                      <span className={cn(TAG, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>{k('current')}</span>
                    )}
                    {k('count', { count: g.rules.length })}
                  </span>
                </td>
              </tr>
              {g.rules.map((rule) => {
                const siblings = siblingsOf(rule)
                const students = studentsOf(rule)
                const shape = shapeOf(rule)
                const tie = overlapsOf(shape, p.rules).some((o) => o.outcome === 'tie')
                const on = p.selectedId === rule.id
                const legacy = students === null && siblings === null
                return (
                  <tr
                    key={rule.id}
                    data-row-id={rule.id}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => p.onOpen(rule)}
                    onKeyDown={(e) => onKey(e, rule)}
                    className={cn(
                      'cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                      on && 'bg-[rgb(var(--crayon-teal-soft)/0.5)]',
                    )}
                  >
                    <td className={TD}>
                      <b className="block text-[rgb(var(--text-primary))] [overflow-wrap:anywhere]">{rule.name}</b>
                      {rule.description && <span className="block max-w-sm truncate text-xs text-[rgb(var(--text-tertiary))]">{rule.description}</span>}
                      <span className="mt-1 flex flex-wrap gap-1">
                        {siblings !== null ? (
                          <span className={cn(TAG, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>
                            {w.k('condition.short', { children: siblings })}
                          </span>
                        ) : students !== null ? (
                          <span className={cn(TAG, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>
                            {w.k('condition.named', { count: students.length })}
                          </span>
                        ) : (
                          <span className={WARN_TAG}>{w.k('tags.notApplied', { kind: w.kind(kindOf(rule)) })}</span>
                        )}
                        {legacy && <span className={WARN_TAG}>{w.k('tags.notApplied', { kind: w.kind(rule.condition.type) })}</span>}
                        {neverUsed(shape, p.rules) && <span className={WARN_TAG}>{w.k('tags.neverUsed')}</span>}
                        {tie && <span className={WARN_TAG}>{w.k('tags.tie')}</span>}
                      </span>
                      <span className={cn('mt-1 flex flex-wrap gap-1', sideOff)}>
                        {rule.applicableFeeTypes.map((ft) => (
                          <span key={ft} className={cn(TAG, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                            {w.fee(ft)}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={cn(TD, 'text-right')}>
                      <b className="block whitespace-nowrap tabular-nums text-[rgb(var(--text-primary))]">{w.amount(rule, p.money)}</b>
                      <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">{w.per(rule, p.money)}</span>
                      <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))] sm:hidden">
                        {k('priority')} {w.num(rule.priority)}
                      </span>
                    </td>
                    <td className={cn(TD, side)}>
                      <span className="flex max-w-xs flex-wrap gap-1">
                        {rule.applicableFeeTypes.map((ft) => (
                          <span key={ft} className={cn(TAG, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                            {w.fee(ft)}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={cn(TD, 'hidden text-right tabular-nums font-semibold text-[rgb(var(--text-primary))] sm:table-cell')}>{w.num(rule.priority)}</td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}
