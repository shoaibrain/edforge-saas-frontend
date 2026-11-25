/**
 * R-6: reading and saving gateway settings both need billing:manage on the
 * server (PaymentGatewaysController). Without it the page says so instead of
 * offering clickable gateway cards, and asks the server for nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPut: vi.fn(),
}))

let canManageBilling = true
vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => (action === 'manage' && resource === 'billing' ? canManageBilling : true),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY', timezone: 'Asia/Kathmandu', locale: 'ne-NP' }),
}))
vi.mock('../../../components/configuration/GatewayConfigCard', () => ({ GatewayConfigCard: ({ gateway }: { gateway: string }) => <button type="button">{gateway}</button> }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

import PaymentGatewaysPage from '../payment-gateways'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <PaymentGatewaysPage />
    </QueryClientProvider>,
  )
}

const refused = Object.assign(new Error('Request failed with status code 403'), {
  response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Insufficient permissions', timestamp: 't', requestId: 'r', path: '/finance/schools/s-1/payment-gateways/admin' } },
})

beforeEach(() => {
  apiGet.mockReset()
  canManageBilling = true
})

describe('Payment gateways role gate', () => {
  it('shows the gateways to a role that manages billing', async () => {
    apiGet.mockResolvedValue([])
    renderPage()
    expect(await screen.findByRole('button', { name: 'esewa' })).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/finance/schools/s-1/payment-gateways/admin')
  })

  it('says the role cannot change gateways, with no cards and no request, without billing:manage', () => {
    canManageBilling = false
    renderPage()
    expect(screen.getByText('paymentGateways.notForRole')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'esewa' })).toBeNull()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('shows the role message, not a load failure, when the server refuses the read', async () => {
    apiGet.mockRejectedValue(refused)
    renderPage()
    await waitFor(() => expect(screen.getByText('paymentGateways.notForRole')).toBeInTheDocument())
    expect(screen.queryByText('paymentGateways.loadFailed')).toBeNull()
  })
})
