/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import AgreementDetailPage from '../$agreementId'

const agreementRead = vi.hoisted(() => vi.fn(() => ({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() })))
vi.mock('@tanstack/react-router', () => ({ Link: () => null, useNavigate: () => vi.fn(), useParams: () => ({ agreementId: 'agr-1' }), useSearch: () => ({}) }))
vi.mock('@edforge/finance-services', async (orig) => ({
  ...(await orig<object>()),
  useAgreement: agreementRead,
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }) }))

const show = (role: string, globalRole = 'TenantUser') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: { id: 'u1', tenantId: 't1', globalRole, assignments: { 'school-1': role } } as unknown as UserIdentity, activeSchoolId: 'school-1' }}>
        <AgreementDetailPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

const refusal = () => screen.queryByRole('link', { name: 'Back to Today' })

describe('A fee agreement by role', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['VicePrincipal', 'Teacher', 'Staff', 'Counselor', 'Nurse'])('refuses a %s and reads nothing', (role) => {
    agreementRead.mockClear()
    show(role)
    expect(refusal()).not.toBeNull()
    expect(agreementRead).not.toHaveBeenCalled()
  })

  it.each([['Principal', 'TenantUser'], ['Accountant', 'TenantUser'], ['Teacher', 'TenantAdmin']])('reads it for a %s (%s)', (role, globalRole) => {
    agreementRead.mockClear()
    show(role, globalRole)
    expect(refusal()).toBeNull()
    expect(agreementRead).toHaveBeenCalled()
  })
})
