/** The words a discount rule is shown in: its amount, its fees, who gets it. */
import { useTranslation } from '@edforge/i18n'
import type { DiscountRule, FeeType } from '@edforge/types'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { siblingsOf, studentsOf } from './discount-rule-model'

type Amount = Pick<DiscountRule, 'type' | 'value' | 'maxDiscountAmount'>
type Money = (n: number) => string

export function useRuleWords() {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`discountRules.${key}`, vals(o))
  const fee = (ft: FeeType) => (ft === 'custom' ? t('feeStructure.types.custom') : t(`feeForm.types.${ft}`))
  return {
    k,
    num,
    fee,
    fees: (list: readonly FeeType[]) => list.map(fee).join(', '),
    amount: (r: Amount, money: Money) => (r.type === 'percentage' ? k('amount.percent', { value: r.value }) : money(r.value)),
    per: (r: Amount, money: Money) =>
      r.type === 'percentage' && r.maxDiscountAmount ? k('amount.cap', { amount: money(r.maxDiscountAmount) }) : k('amount.perFee'),
    kind: (type: string) => k(`condition.kinds.${type}`),
    who: (rule: Pick<DiscountRule, 'condition'>) =>
      studentsOf(rule).length > 0 ? k('condition.named', { count: studentsOf(rule).length }) : k('condition.long', { children: siblingsOf(rule) ?? 2 }),
  }
}
