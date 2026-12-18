/**
 * Discounts (review screen "Fee setup", Discounts): the ones that apply on
 * their own (a sibling rule fits a family by itself) apart from the ones
 * someone grants to named students (scholarship, staff child). A row opens
 * the rule's quick look, which edits or deletes it.
 */
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, EmptyState, GroupedList, ListRow } from '@edforge/ui'
import type { DiscountRule } from '@edforge/types'
import { useRuleWords } from '../discount-rules/rule-words'
import { siblingsOf, studentsOf } from '../discount-rules/discount-rule-model'
import { discountGroups } from './setup-model'

export function DiscountsPanel(p: {
  rules: readonly DiscountRule[]
  money: (n: number) => string
  selectedId?: string
  onOpen: (rule: DiscountRule) => void
  onAdd?: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feeSetup.discounts.${key}`, o)
  const w = useRuleWords()
  const { automatic, granted } = discountGroups(p.rules)
  const add = p.onAdd && (
    <Button variant="secondary" onClick={p.onAdd} className="self-start">
      <Plus className="h-4 w-4" aria-hidden="true" />
      {k('add')}
    </Button>
  )
  if (p.rules.length === 0) return <EmptyState title={k('emptyTitle')} description={k('emptyBody')} action={add} />
  const row = (r: DiscountRule) => (
    <ListRow
      key={r.id}
      title={r.name}
      subtitle={`${k('line', { amount: w.amount(r, p.money), per: w.per(r, p.money), fees: w.fees(r.applicableFeeTypes) })} · ${studentsOf(r).length > 0 ? w.k('condition.named', { count: studentsOf(r).length }) : w.k('condition.short', { children: siblingsOf(r) ?? 2 })}`}
      selected={p.selectedId === r.id}
      accessory="chevron"
      onPress={() => p.onOpen(r)}
    />
  )
  return (
    <div className="flex flex-col gap-6">
      {automatic.length > 0 && <GroupedList header={k('automatic')} footer={k('automaticNote')}>{automatic.map(row)}</GroupedList>}
      {granted.length > 0 && <GroupedList header={k('granted')} footer={k('grantedNote')}>{granted.map(row)}</GroupedList>}
      {add}
    </div>
  )
}
