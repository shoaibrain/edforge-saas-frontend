/**
 * Workspace (SS6): locked and changeable sections, the lock line with no
 * date, holders named by an ID left out, fixed lists, only changed fields
 * sent, "Save for all N schools", lock refusals in words, read-only name.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { PERSONAS, schoolRow } from '@/test/personas'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({ Navigate: () => null }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: PERSONAS.orgAdmin }) }))
vi.mock('@/stores/app.store', () => ({ useAppStore: (s: (x: unknown) => unknown) => s({ activeSchoolId: 'school-sm' }) }))
const shell = vi.hoisted(() => ({ locked: true, tenantName: 'Kathmandu Valley Schools' as string | null }))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({
    availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate'), schoolRow('himalayan')],
    schoolsLoadFailed: false,
    workspaceIsLocked: shell.locked,
    workspaceLockHolders: [],
  }),
  useTenant: () => ({ tenantName: shell.tenantName, archetype: 'PABSON', country: 'NPL', createdAt: '2026-05-07T00:00:00Z' }),
}))
const svc = vi.hoisted(() => ({ getWorkspaceSettings: vi.fn(), updateWorkspaceSettings: vi.fn() }))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import WorkspaceSettingsPage from '../workspace'

const SETTINGS = (isLocked: boolean) => ({
  tenantId: 'tenant-test',
  regional: {
    defaultTimezone: 'Asia/Kathmandu', defaultLocale: 'en-US', defaultDateFormat: 'DD/MM/YYYY', defaultTimeFormat: '24h',
    defaultWeekStartsOn: 'sunday', defaultCurrency: 'NPR', defaultCalendarSystem: 'bikram_sambat', enableDualDateDisplay: true, defaultNumberFormat: 'south_asian',
  },
  branding: { organizationName: 'Kathmandu Valley Schools' },
  policies: { defaultAttendancePolicy: 'daily' },
  isLocked,
  lockReason: 'Workspace settings are locked because an academic year is active.',
  lockHolders: isLocked
    ? [
        { schoolId: 'school-sm', schoolName: 'Scoggins Middle School', yearId: 'y1', yearName: '2082/83' },
        { schoolId: 'school-x', schoolName: '3f2a9c4e-1b7d-4e2a-9c3f-8a1b2c3d4e5f', yearId: 'y2', yearName: '2083' },
      ]
    : [],
  createdAt: '2026-05-07', updatedAt: '2026-11-22',
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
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
  shell.tenantName = 'Kathmandu Valley Schools'
  svc.getWorkspaceSettings.mockResolvedValue(SETTINGS(true))
  svc.updateWorkspaceSettings.mockResolvedValue({})
})

describe('Workspace', () => {
  it('shows the lock line and names only holders it can; no developer note', async () => {
    const { container } = renderPage()
    expect(await screen.findByText('Locked for every school once a school year opens. Only EdForge support can change them.')).toBeInTheDocument()
    expect(container.querySelector('[data-pending-backend]')).toBeNull()
    expect(screen.queryByText(/backend/i)).not.toBeInTheDocument()
    expect(screen.getByText('Held by: Scoggins Middle School · 2082/83')).toBeInTheDocument()
    expect(screen.queryByText(/3f2a9c4e/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Workspace settings are locked because/)).not.toBeInTheDocument()
  })

  it('shows currency, time zone, calendar and week as locked values', async () => {
    renderPage()
    for (const label of ['Currency', 'Time zone', 'Main calendar', 'School week']) {
      expect(await screen.findByRole('textbox', { name: label })).toHaveAttribute('aria-readonly', 'true')
    }
    expect(screen.getByRole('textbox', { name: 'Main calendar' })).toHaveTextContent('Bikram Sambat')
  })

  it('sends only what changed, and saves for all N schools', async () => {
    renderPage()
    const dates = (await screen.findAllByRole('group', { name: 'Date order' }))[0]
    fireEvent.click(within(dates).getByRole('radio', { name: 'YYYY-MM-DD' }))
    const bar = screen.getByRole('region', { name: 'Unsaved changes' })
    expect(within(bar).getByText('1 change for all 3 schools.')).toBeInTheDocument()
    fireEvent.click(within(bar).getByRole('button', { name: 'Save for all 3 schools' }))
    await waitFor(() => expect(svc.updateWorkspaceSettings).toHaveBeenCalledWith('tenant-test', { regional: { defaultDateFormat: 'YYYY-MM-DD' } }))
  })

  it('stores the language as the workspace locale, English or Nepali only', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Language: English' }))
    expect(screen.getAllByRole('option')).toHaveLength(2)
    fireEvent.click(screen.getByRole('option', { name: /नेपाली/ }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: /Save for all/ }))
    await waitFor(() => expect(svc.updateWorkspaceSettings).toHaveBeenCalledWith('tenant-test', { regional: { defaultLocale: 'ne-NP' } }))
  })

  it('says a lock refusal in words, never the server text', async () => {
    svc.updateWorkspaceSettings.mockRejectedValue({
      response: { status: 403, data: { message: 'Field lock violation', details: { violations: [{ field: 'regional.defaultDateFormat', reason: 'raw English reason', class: 'locked_during_active_year' }] } } },
    })
    renderPage()
    const dates = (await screen.findAllByRole('group', { name: 'Date order' }))[0]
    fireEvent.click(within(dates).getByRole('radio', { name: 'MM/DD/YYYY' }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: /Save for all/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Date order: locked once a school year opens. Only EdForge support can change it.'))
    expect(toast.error).not.toHaveBeenCalledWith(expect.stringContaining('raw English reason'))
  })

  it('while unlocked, offers fixed lists and warns that they lock', async () => {
    shell.locked = false
    svc.getWorkspaceSettings.mockResolvedValue(SETTINGS(false))
    renderPage()
    expect(await screen.findByText('Check these before the first school year opens.')).toBeInTheDocument()
    const currency = screen.getByRole('combobox', { name: 'Currency' })
    expect(within(currency).getAllByRole('option').map((o) => o.textContent)).toContain('Nepalese rupee (NPR)')
    await act(async () => {})
  })

  it('keeps the organization name read-only, with no logo or colour editor, and never says schools can override', async () => {
    renderPage()
    expect(await screen.findByRole('complementary', { name: 'Kathmandu Valley Schools' })).toBeInTheDocument()
    expect(screen.getByText("The organization's name is set by EdForge support.")).toBeInTheDocument()
    expect(screen.queryByLabelText(/Organization name|Logo|Colour|Color/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/override/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/tier|BASIC/)).not.toBeInTheDocument()
  })

  it('shows a sample receipt in the workspace format', async () => {
    renderPage()
    const receipt = await screen.findByRole('figure', { name: 'Sample fee receipt' })
    expect(within(receipt).getByText('Sample')).toBeInTheDocument()
    expect(within(receipt).getAllByText('NPR 1,25,000.00')).toHaveLength(2)
  })

  it('still reads as a sentence when the organization name has not loaded', async () => {
    shell.tenantName = null
    renderPage()
    expect(await screen.findByText("Currency, dates and numbers for all 3 schools in your organization. Schools can't change these on their own.")).toBeInTheDocument()
  })
})
