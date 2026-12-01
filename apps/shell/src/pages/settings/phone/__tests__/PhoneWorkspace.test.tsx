/**
 * Workspace on a phone (G6): locked rows with a reason, a plain time zone
 * name and a lock; changeable rows through picker sheets and a switch; the
 * save bar only once something changed, sending only the changed field.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { PERSONAS, schoolRow } from '@/test/personas'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ Navigate: () => null, useNavigate: () => vi.fn() }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: PERSONAS.orgAdmin }) }))
vi.mock('@/stores/app.store', () => ({ useAppStore: (s: (x: unknown) => unknown) => s({ activeSchoolId: 'school-sm' }) }))
const shell = vi.hoisted(() => ({ locked: true }))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({
    availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate'), schoolRow('himalayan')],
    schoolsLoadFailed: false,
    workspaceIsLocked: shell.locked,
    workspaceLockHolders: [],
  }),
  useTenant: () => ({ tenantName: 'Kathmandu Valley Schools', archetype: 'PABSON', country: 'NPL', createdAt: '2026-05-07T00:00:00Z' }),
}))
const svc = vi.hoisted(() => ({ getWorkspaceSettings: vi.fn(), updateWorkspaceSettings: vi.fn() }))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import WorkspaceSettingsPage from '../../workspace'

const SETTINGS = (isLocked: boolean) => ({
  tenantId: 'tenant-test',
  regional: {
    defaultTimezone: 'Asia/Kathmandu', defaultLocale: 'en-US', defaultDateFormat: 'DD/MM/YYYY', defaultTimeFormat: '24h',
    defaultWeekStartsOn: 'sunday', defaultCurrency: 'NPR', defaultCalendarSystem: 'bikram_sambat', enableDualDateDisplay: true, defaultNumberFormat: 'south_asian',
  },
  isLocked,
  lockHolders: [],
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <WorkspaceSettingsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  shell.locked = true
  svc.getWorkspaceSettings.mockResolvedValue(SETTINGS(true))
  svc.updateWorkspaceSettings.mockResolvedValue({})
  setPhone()
})

afterEach(() => resetViewport())

describe('Workspace — phone', () => {
  it('reads once and leads with the schools it applies to', async () => {
    renderPage()
    expect(await screen.findByText(/for all 3 schools in Kathmandu Valley Schools/)).toBeInTheDocument()
    expect(svc.getWorkspaceSettings).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
  })

  it('shows the locked rows with their reason and the time zone in plain words', async () => {
    renderPage()
    const locked = (await screen.findByRole('heading', { name: 'Locked' })).closest('section')!
    expect(within(locked).getByText('Nepal time')).toBeInTheDocument()
    expect(within(locked).queryByText(/Asia\/Kathmandu/)).not.toBeInTheDocument()
    expect(within(locked).getByText('Fees, receipts and reports')).toBeInTheDocument()
    expect(within(locked).queryAllByRole('button')).toHaveLength(0)
  })

  it('the save bar appears once something changed and sends only that field', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'Locked' })
    expect(screen.queryByRole('button', { name: /Save for all 3 schools/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Clock/ }))
    fireEvent.click(await screen.findByRole('radio', { name: '12-hour' }))
    fireEvent.click(await screen.findByRole('button', { name: /Save for all 3 schools/ }))
    await waitFor(() => expect(svc.updateWorkspaceSettings).toHaveBeenCalledWith('tenant-test', { regional: { defaultTimeFormat: '12h' } }))
  })

  it('the second calendar is a switch', async () => {
    renderPage()
    const dual = await screen.findByRole('switch', { name: 'Second calendar' })
    expect(dual).toHaveAttribute('aria-checked', 'true')
  })

  it('a failed read shows an error', async () => {
    svc.getWorkspaceSettings.mockRejectedValue(new Error('boom'))
    renderPage()
    expect(await screen.findByRole('button', { name: /Try again/i })).toBeInTheDocument()
  })
})
