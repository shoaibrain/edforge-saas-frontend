/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type { ComponentType } from 'react'
import type { UserIdentity } from '@edforge/types'
import { EditFeePage, NewFeePage, PriceFeePage } from '../fee-structure-form'
import { EditDiscountRulePage, NewDiscountRulePage } from '../discount-rule-form'

const read = vi.hoisted(() => vi.fn(() => ({ data: undefined, isSuccess: false, isLoading: true, isError: false })))
vi.mock('@tanstack/react-router', () => ({ Link: () => null, useParams: () => ({ feeId: 'f1', ruleId: 'r1' }) }))
vi.mock('@edforge/finance-services', () => ({ useFeeStructures: read, useDiscountRule: read }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../components/configuration/fee-form/FeeFormPage', () => ({ FeeFormPage: () => <div>fee-form</div> }))
vi.mock('../../../components/configuration/price-change/PriceChangePage', () => ({ PriceChangePage: () => <div>price-form</div> }))
vi.mock('../../../components/configuration/discount-rules/DiscountRuleFormPage', () => ({ DiscountRuleFormPage: () => <div>rule-form</div> }))

const PAGES: [string, ComponentType][] = [['new fee', NewFeePage], ['edit fee', EditFeePage], ['change price', PriceFeePage], ['new rule', NewDiscountRulePage], ['edit rule', EditDiscountRulePage]]

const show = (Page: ComponentType, role: string, globalRole = 'TenantUser') =>
  render(
    <ABACContext.Provider value={{ user: { id: 'u1', tenantId: 't1', globalRole, assignments: { 'school-1': role } } as unknown as UserIdentity, activeSchoolId: 'school-1' }}>
      <Page />
    </ABACContext.Provider>,
  )

const refusal = () => screen.queryByRole('link', { name: 'Back to Today' })

describe.each(PAGES)('The %s page by role', (_name, Page) => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['VicePrincipal', 'Teacher', 'Staff', 'Counselor', 'Nurse', 'Parent'])('refuses a %s and reads nothing', (role) => {
    read.mockClear()
    show(Page, role)
    expect(refusal()).toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
  })

  it.each([['Principal', 'TenantUser'], ['Accountant', 'TenantUser'], ['Teacher', 'TenantAdmin']])('opens for a %s (%s)', (role, globalRole) => {
    show(Page, role, globalRole)
    expect(refusal()).toBeNull()
  })
})
