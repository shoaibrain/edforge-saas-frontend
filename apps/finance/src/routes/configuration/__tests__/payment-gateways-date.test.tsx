import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@edforge/finance-services', () => ({
  useGatewayConfigs: () => ({ data: [], isLoading: false, isError: false }),
  useSaveGatewayConfig: () => ({ mutateAsync: vi.fn() }),
  useCounterMethods: () => ({ data: undefined }),
  useSaveCounterMethods: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-24' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY', timezone: 'Asia/Kathmandu', locale: 'ne-NP' }),
}))
vi.mock('../../../components/configuration/GatewayConfigCard', () => ({ GatewayConfigCard: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))

import PaymentGatewaysPage from '../payment-gateways'

describe('Payment gateways header', () => {
  it("shows the school's today in its calendar, not DD/MM AD", () => {
    render(<PaymentGatewaysPage />)
    expect(screen.getByText('Tuesday, 8 Mangsir 2083 · Nov 24')).toBeInTheDocument()
    expect(screen.queryByText('24/11/2026')).not.toBeInTheDocument()
  })
})
