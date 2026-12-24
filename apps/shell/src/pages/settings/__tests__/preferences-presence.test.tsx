import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { usersService } from '@/services/users.service'
import PreferencesPage from '../preferences'

vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) =>
    selector({ user: { id: 'u-1', email: 'a@b.example', globalRole: 'TenantAdmin', assignments: {} } }),
}))

vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [{ id: 's1', name: 'Hillside' }], activeSchoolId: 's1' }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY', timeFormat: '12h' }),
}))

vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => 'desktop' }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(usersService, 'getPreferences').mockResolvedValue({
    tenantId: 't1',
    userId: 'u-1',
    theme: 'light',
    language: 'en',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    weekStartsOn: 'sunday',
    hidePresence: false,
    notifications: {
      channels: {
        email: { enabled: true, digest: 'immediate' },
        push: { enabled: true },
        sms: { enabled: false },
      },
      categories: { announcements: true, attendance: true, grades: true, messages: true, calendar: true, billing: true, security: true },
    },
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    version: 1,
  })
})

afterEach(cleanup)

describe('Preferences — Show when I am online', () => {
  it('toggles hidePresence via PATCH preferences', async () => {
    const updateSpy = vi.spyOn(usersService, 'updatePreferences').mockResolvedValueOnce({
      tenantId: 't1',
      userId: 'u-1',
      theme: 'light',
      language: 'en',
      timezone: 'Asia/Kathmandu',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: '12h',
      weekStartsOn: 'sunday',
      hidePresence: true,
      notifications: {
        channels: { email: { enabled: true, digest: 'immediate' }, push: { enabled: true }, sms: { enabled: false } },
        categories: { announcements: true, attendance: true, grades: true, messages: true, calendar: true, billing: true, security: true },
      },
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      version: 2,
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <PreferencesPage />
      </QueryClientProvider>,
    )

    const toggle = await screen.findByRole('switch', { name: "Show when I'm online" })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(toggle)

    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith('u-1', { hidePresence: true }))
  })
})
