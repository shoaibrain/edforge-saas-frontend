import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { rule, YEARS } from './discount-rule-fixture'
import { yearGroups } from '../discount-rule-model'
import { DiscountRulesList } from '../DiscountRulesList'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => ({ label: (y: { name?: string }) => y?.name ?? '' }) }))

describe('DiscountRulesList', () => {
  it('shows a rule\'s fee types under its name for the phone, and lets a long name wrap', () => {
    const long = 'X'.repeat(200)
    const r = rule({ name: long, applicableFeeTypes: ['tuition'] })
    render(<DiscountRulesList groups={yearGroups([r], YEARS)} rules={[r]} money={(n) => String(n)} onOpen={vi.fn()} empty="none" />)
    const name = screen.getByText(long)
    expect(name.className).toContain('overflow-wrap:anywhere')
    expect(screen.getAllByText(/tuition/i).length).toBe(2)
  })
})

describe('DiscountRulesList, stored rules with nobody to apply to', () => {
  const show = (r: ReturnType<typeof rule>) =>
    render(<DiscountRulesList groups={yearGroups([r], YEARS)} rules={[r]} money={(n) => String(n)} onOpen={vi.fn()} empty="none" />)

  it.each(['scholarship', 'staff_child'] as const)('says a %s rule with no student list names no students', (type) => {
    show(rule({ condition: { type } as never }))
    expect(screen.getByText('discountRules.tags.namesNobody')).toBeTruthy()
    expect(screen.queryByText('discountRules.condition.named')).toBeNull()
  })

  it.each(['early_payment', 'manual'] as const)('says a stored %s rule is not applied', (type) => {
    show(rule({ condition: { type } as never }))
    expect(screen.getAllByText('discountRules.tags.notApplied')).toHaveLength(1)
  })
})
