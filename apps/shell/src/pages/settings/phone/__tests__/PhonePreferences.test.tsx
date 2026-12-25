/**
 * Preferences on a phone (G2): the focused screen with its own "‹ Settings"
 * bar, 44px segmented controls, date order and clock as plain rows, Start in
 * through a picker, and the notification topics as a pushed list of switches
 * (`?view=topics`). Desktop's card layout does not render.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { PERSONAS, schoolRow } from '@/test/personas'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const getPreferences = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
// The language save never finishes here, as if its strings were still loading.
const saveLanguage = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/useLanguagePreference', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSaveLanguage: () => saveLanguage,
}))
vi.mock('@/services/users.service', () => ({ usersService: { getPreferences, updatePreferences } }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => nav.navigate, useSearch: () => nav.search }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: PERSONAS.principalOfTwo }),
}))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('goldenGate'), schoolRow('himalayan'), schoolRow('scoggins')] }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'DD/MM/YYYY', timeFormat: '24h' }),
}))

import PreferencesPage from '../../preferences'

const PREFS = {
  theme: 'system',
  language: 'en-US',
  notifications: {
    channels: { email: { enabled: true, digest: 'daily' }, push: { enabled: true }, sms: { enabled: false } },
    categories: { announcements: false, attendance: true, grades: true, messages: false, calendar: false, billing: true, security: true },
  },
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <PreferencesPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  nav.search = {}
  getPreferences.mockResolvedValue(PREFS)
  updatePreferences.mockImplementation(async (_id: string, dto: object) => ({ ...PREFS, ...dto }))
  vi.stubEnv('PUBLIC_SETTINGS_NOTIFICATIONS', 'true')
  setPhone()
})

afterEach(() => {
  vi.unstubAllEnvs()
  resetViewport()
})

describe('Preferences — phone', () => {
  it('renders the phone screen with its own back bar, not the desktop card', async () => {
    renderPage()
    expect(await screen.findByRole('radiogroup', { name: 'Language' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Appearance' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Contrast' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Preferences' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(getPreferences).toHaveBeenCalledTimes(1)
  })

  it('date order and clock are plain rows; the organization sets them', async () => {
    renderPage()
    await screen.findByRole('radiogroup', { name: 'Language' })
    const dates = screen.getByRole('heading', { name: 'Dates and school' }).closest('section')!
    expect(within(dates).queryByRole('link', { name: /Date order/ })).not.toBeInTheDocument()
    expect(within(dates).getByText(/24-hour/)).toBeInTheDocument()
    expect(screen.getByText('Your organization sets date order and clock.')).toBeInTheDocument()
  })

  it('Start in opens a picker and saves the school picked', async () => {
    renderPage()
    await screen.findByRole('radiogroup', { name: 'Language' })
    fireEvent.click(screen.getByRole('button', { name: /Start in/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Himalayan/ }))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.principalOfTwo.id, { defaultSchoolId: expect.any(String) }))
  })

  it('email is a segmented control and "Tell me about" summarises the topics', async () => {
    renderPage()
    const email = await screen.findByRole('radiogroup', { name: 'Email' })
    expect(within(email).getByRole('radio', { name: 'Daily summary' })).toHaveAttribute('aria-checked', 'true')
    const topics = screen.getByRole('link', { name: /Tell me about/ })
    expect(topics).toHaveTextContent('Attendance and 2 more')
    fireEvent.click(topics)
    expect(nav.navigate).toHaveBeenCalledWith({ to: '/settings/preferences', search: { view: 'topics' } })
  })

  it('?view=topics is a list of switches that save as they change', async () => {
    nav.search = { view: 'topics' }
    renderPage()
    const messages = await screen.findByRole('switch', { name: 'Messages' })
    expect(screen.getByRole('link', { name: 'Preferences' })).toBeInTheDocument()
    fireEvent.click(messages)
    await waitFor(() =>
      expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.principalOfTwo.id, {
        notifications: { channels: PREFS.notifications.channels, categories: { ...PREFS.notifications.categories, messages: true, security: true } },
      }),
    )
  })

  it('moves the language selection at once, before the strings have loaded (L-15)', async () => {
    renderPage()
    const group = await screen.findByRole('radiogroup', { name: 'Language' })
    fireEvent.click(within(group).getByRole('radio', { name: 'नेपाली' }))
    expect(within(group).getByRole('radio', { name: 'नेपाली' })).toHaveAttribute('aria-checked', 'true')
    expect(within(group).getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'false')
    expect(saveLanguage).toHaveBeenCalledWith('ne', expect.any(Function))
    expect(i18n.language).toBe('en')
  })

  it('a failed read shows the error with a retry', async () => {
    getPreferences.mockRejectedValue(new Error('boom'))
    renderPage()
    expect(await screen.findByText("We couldn't load your preferences.")).toBeInTheDocument()
  })
})
