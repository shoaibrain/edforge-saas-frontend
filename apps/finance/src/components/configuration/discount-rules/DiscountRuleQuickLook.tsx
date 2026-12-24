import { Button, QuickLookBlock, QuickLookLine, QuickLookPanel } from '@edforge/ui'
import type { SchoolDateOptions } from '@edforge/date-utils'
import type { AcademicYearOption } from '@edforge/finance-services'
import type { DiscountRule } from '@edforge/types'
import { SchoolDay } from '../../billing/credit-notes/SchoolDay'
import { SUPPORTED_KINDS, neverUsed, overlapsOf, shapeOf, siblingsOf, studentsOf, type RuleKind } from './discount-rule-model'
import { RuleOverlaps } from './RuleOverlaps'
import { useRuleWords } from './rule-words'
import { useYearLabel } from '../../../hooks/useYearLabel'

export interface DiscountRuleQuickLookProps {
  rule: DiscountRule
  rules: readonly DiscountRule[]
  year?: AcademicYearOption
  dates: SchoolDateOptions
  money: (n: number) => string
  onClose: () => void
  returnFocus?: () => void
  /** Absent when the user may not edit it. */
  onEdit?: () => void
  /** Absent when the user may not delete it. */
  onDelete?: () => void
}

export function DiscountRuleQuickLook({ rule, rules, year, dates, money, onClose, returnFocus, onEdit, onDelete }: DiscountRuleQuickLookProps) {
  const w = useRuleWords()
  const { label: yearLabel } = useYearLabel()
  const k = (key: string, o?: Record<string, unknown>) => w.k(`quick.${key}`, o)
  const siblings = siblingsOf(rule)
  const students = studentsOf(rule)
  const shape = shapeOf(rule)
  const applied = SUPPORTED_KINDS.includes(rule.condition.type as RuleKind)
  const nobody = applied && siblings === null && students.length === 0
  const notes = [!applied && k('notApplied', { kind: w.kind(rule.condition.type) }), nobody && k('namesNobody'), neverUsed(shape, rules) && k('neverUsed')].filter(Boolean) as string[]

  const whoLine =
    siblings !== null ? w.k('condition.long', { children: siblings }) : students.length > 0 ? w.k('condition.named', { count: students.length }) : null

  return (
    <QuickLookPanel
      label={k('label')}
      title={<span className="truncate font-sans text-sm font-semibold text-[rgb(var(--text-primary))]">{rule.name}</span>}
      status={<span className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{year ? yearLabel(year) : w.k('table.unknownYear')}</span>}
      onClose={onClose}
      closeLabel={k('close')}
      returnFocus={returnFocus}
      top={
        <>
          {rule.description && <span className="text-sm text-[rgb(var(--text-secondary))]">{rule.description}</span>}
          <span className="flex items-baseline gap-2">
            <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{w.amount(rule, money)}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{w.per(rule, money)}</span>
          </span>
          {whoLine && <span className="text-sm text-[rgb(var(--text-secondary))]">{whoLine}</span>}
        </>
      }
      actions={
        onEdit || onDelete ? (
          <div className="flex flex-wrap gap-2">
            {onEdit && (
              <Button className="flex-1" onClick={onEdit}>
                {k('edit')}
              </Button>
            )}
            {onDelete && (
              <Button variant="outline" onClick={onDelete}>
                {k('delete')}
              </Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-[rgb(var(--text-tertiary))]">{w.k('staffOnly')}</p>
        )
      }
    >
      {notes.map((n) => (
        <div key={n} role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          {n}
        </div>
      ))}
      <QuickLookBlock title={k('fees')}>
        <p className="text-sm text-[rgb(var(--text-primary))]">{w.fees(rule.applicableFeeTypes)}</p>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('feesHow')}</p>
      </QuickLookBlock>
      <QuickLookBlock title={k('priority')}>
        <QuickLookLine label={k('priorityIs')} value={w.num(rule.priority)} strong />
        <RuleOverlaps overlaps={overlapsOf(shape, rules)} />
      </QuickLookBlock>
      <QuickLookBlock title={k('changed')}>
        <span className="text-sm text-[rgb(var(--text-primary))]">
          <SchoolDay value={rule.updatedAt} options={dates} />
        </span>
      </QuickLookBlock>
    </QuickLookPanel>
  )
}
