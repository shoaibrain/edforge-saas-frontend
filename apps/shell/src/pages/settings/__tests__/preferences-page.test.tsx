/**
 * Preferences (SS4): every row saves at once with the field it owns, the
 * language is live, examples show the workspace's format, the page reads in
 * Nepali, and Notifications stay behind their flag.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, initI18n } from '@edforge/i18n'
import { PERSONAS, schoolRow } from '@/test/personas'

const getPreferences = vi.hoisted(() => vi.fn())
const updatePreferences = vi.hoisted(() => vi.fn())
vi.mock('@/services/users.service', () => ({ usersService: { getPreferences, updatePreferences } }))
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: PERSONAS.principalOfTwo }),
}))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('goldenGate'), schoolRow('himalayan'), schoolRow('scoggins')] }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', dateFormat: 'DD/MM/YYYY', timeFormat: '24h' }),
}))

import PreferencesPage from '../preferences'

const PREFS = {
  tenantId: 't',
  userId: PERSONAS.principalOfTwo.id,
  theme: 'system',
  language: 'en-US',
  timezone: 'America/New_York',
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
  weekStartsOn: 'sunday',
  notifications: {
    channels: { email: { enabled: true, digest: 'immediate' }, push: { enabled: true }, sms: { enabled: false } },
    categories: { announcements: true, attendance: true, grades: true, messages: true, calendar: true, billing: true, security: true },
  },
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  version: 1,
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <PreferencesPage />
    </QueryClientProvider>,
  )
}

const row = async (name: string) => (await screen.findAllByRole('group', { name }))[0]

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  window.localStorage.clear()
  await i18n.changeLanguage('en')
  getPreferences.mockResolvedValue(PREFS)
  updatePreferences.mockImplementation(async (_id: string, dto: object) => ({ ...PREFS, ...dto }))
})

afterEach(() => vi.unstubAllEnvs())

describe('Preferences', () => {
  it('shows the date order and clock as the organization’s, read-only, until they can follow the person (W3, BA13)', async () => {
    renderPage()
    const dates = await row('Date order')
    expect(within(dates).getByText(/Today shows as \d{2}\/\d{2}\/\d{4}\. Your organization sets the date order for everyone\./)).toBeInTheDocument()
    expect(within(dates).getByText('DD/MM/YYYY')).toBeInTheDocument()
    expect(within(dates).queryByRole('button')).not.toBeInTheDocument()
    const clock = await row('Clock')
    expect(within(clock).getByText('24-hour')).toBeInTheDocument()
    expect(within(clock).queryByRole('button')).not.toBeInTheDocument()
    expect(updatePreferences).not.toHaveBeenCalled()
  })

  it('saves the appearance on the device and the account', async () => {
    renderPage()
    fireEvent.click(within(await row('Appearance')).getByRole('button', { name: 'Dark' }))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.principalOfTwo.id, { theme: 'dark' }))
  })

  it('switches the language live and saves it', async () => {
    renderPage()
    fireEvent.click(within(await row('Language')).getByRole('button', { name: 'Language: English' }))
    fireEvent.click(screen.getByRole('option', { name: /नेपाली/ }))
    await waitFor(() => expect(i18n.language).toBe('ne'))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.principalOfTwo.id, { language: 'ne' }))
  })

  it('offers the schools the person works at to start in, and no "none" it can’t save', async () => {
    renderPage()
    const startIn = within(await row('Start in')).getByRole('combobox')
    // The first option is the placeholder, which cannot be chosen.
    const [placeholder, ...schools] = within(startIn).getAllByRole('option')
    expect(placeholder).toBeDisabled()
    expect(schools.map((o) => o.textContent)).toEqual(['Himalayan Model School', 'Scoggins Middle School'])
    fireEvent.change(startIn, { target: { value: 'school-sm' } })
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(PERSONAS.principalOfTwo.id, { defaultSchoolId: 'school-sm' }))
  })

  it('says Saved only once the server has the language', async () => {
    let resolve: (v: unknown) => void = () => undefined
    updatePreferences.mockImplementation(() => new Promise((r) => (resolve = r)))
    renderPage()
    fireEvent.click(within(await row('Language')).getByRole('button', { name: 'Language: English' }))
    fireEvent.click(screen.getByRole('option', { name: /नेपाली/ }))
    await waitFor(() => expect(updatePreferences).toHaveBeenCalled())
    expect(screen.queryByText('सुरक्षित भयो।')).not.toBeInTheDocument()
    resolve({ ...PREFS, language: 'ne' })
    expect(await screen.findByText('सुरक्षित भयो।')).toBeInTheDocument()
  })

  it('says so when the preferences can’t be read, instead of showing defaults', async () => {
    getPreferences.mockRejectedValue({ response: { status: 500, data: {} } })
    renderPage()
    expect(await screen.findByText("We couldn't load your preferences.")).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Clock' })).not.toBeInTheDocument()
  })

  it('reads in Nepali', async () => {
    await i18n.changeLanguage('ne')
    renderPage()
    expect(await row('घडी')).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'मितिको क्रम' })[0]).toBeInTheDocument()
    expect(screen.getAllByRole('group', { name: 'सुरु गर्ने विद्यालय' })[0]).toBeInTheDocument()
  })

  it('keeps Notifications behind their flag, off by default', async () => {
    renderPage()
    await row('Clock')
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
  })

  it('shows Notifications when the flag is on', async () => {
    vi.stubEnv('PUBLIC_SETTINGS_NOTIFICATIONS', 'true')
    renderPage()
    expect(await screen.findByRole('region', { name: 'Notifications' })).toBeInTheDocument()
  })
})
