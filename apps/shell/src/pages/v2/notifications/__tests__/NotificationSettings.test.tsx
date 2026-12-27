// The design's principal at Alder Ridge School choosing what may reach their devices.
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { SAMPLE } from '../../../../../../../test-utils/fixtures/sample-school'

vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => vi.fn() }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../components/settings/SettingsShared', () => ({ SettingsFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('../../../settings/phone/shared', () => ({ useBack: () => undefined }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u1' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: SAMPLE.school.id }) }))
vi.mock('../../../../config/nav-v2', () => ({ v2Role: () => 'principal' }))

import NotificationSettingsPage from '..'

const wait = { timeout: 5000 }

function show(state = 'default') {
  server.use(...sampleSchoolHandlers({ persona: 'principal' }))
  server.use(...sampleScenarios[`pending-messages-preferences:${state}@principal`]!)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <NotificationSettingsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('notification settings', () => {
  it('saves a category as it is switched off, keeping the rest', async () => {
    const saved: unknown[] = []
    show()
    server.use(
      http.put('/api/messages/preferences', async ({ request }) => {
        saved.push(await request.json())
        return HttpResponse.json(saved[0] as object)
      }),
    )
    fireEvent.click(await screen.findByRole('switch', { name: 'Notices' }, wait))
    await vi.waitFor(() => expect(saved).toEqual([{ push: true, quietHours: { start: '21:00', end: '06:00' }, mutedCategories: ['notice'], schoolId: SAMPLE.school.id }]))
  })

  it('puts the switch back and says so when the save fails', async () => {
    show('save-error')
    const control = await screen.findByRole('switch', { name: 'Notices' }, wait)
    fireEvent.click(control)
    expect(await screen.findByText(/Notices/, { selector: '[role="alert"] *, [role="alert"], [role="status"] *' }, wait)).toBeInTheDocument()
    await vi.waitFor(() => expect(control).toBeChecked())
  })

  it('says the school sends none while the switch is off', async () => {
    show('off')
    expect(await screen.findByText('Notifications are set by the school', undefined, wait)).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('shows only this role’s categories', async () => {
    show()
    expect(await screen.findByRole('switch', { name: 'Reminders' }, wait)).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Fees' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Bus' })).not.toBeInTheDocument()
  })
})
