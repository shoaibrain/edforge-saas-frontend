import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const api = vi.hoisted(() => ({
  readMessagePrefs: vi.fn(),
  saveMessagePrefs: vi.fn(),
  readPushKey: vi.fn(),
  subscribePushDevice: vi.fn(),
  unsubscribePushDevice: vi.fn(),
}))
vi.mock('@/lib/push-api', () => api)
const who = vi.hoisted(() => ({ role: 'Parent' as string }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { id: 'u1', globalRole: 'User', assignments: { s1: who.role } } }),
}))
vi.mock('@/stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 's1' }) }))

import { DeviceNotifications } from '../DeviceNotifications'

function renderCard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <DeviceNotifications />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  who.role = 'Parent'
  api.readMessagePrefs.mockResolvedValue({ push: true, quietHours: null, mutedCategories: [] })
  api.readPushKey.mockResolvedValue({ publicKey: 'AAAA' })
})

describe('DeviceNotifications', () => {
  it('draws nothing while the school’s switch is off', async () => {
    api.readMessagePrefs.mockRejectedValue(new Error('404'))
    const { container } = renderCard()
    await waitFor(() => expect(api.readMessagePrefs).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
    expect(api.readPushKey).not.toHaveBeenCalled()
  })
  it.each([
    ['Parent', 'Parent'],
    ['Principal', 'Staff'],
  ])('asks as a %s in the %s role', async (school, sent) => {
    who.role = school
    renderCard()
    await waitFor(() => expect(api.readMessagePrefs).toHaveBeenCalledWith('s1', sent))
  })
  it('says so when this browser cannot show them', async () => {
    renderCard()
    expect(await screen.findByText(/This browser can't show notifications/)).toBeInTheDocument()
    const toggle = screen.getByRole('switch')
    expect(toggle).toBeDisabled()
    fireEvent.click(toggle)
    expect(api.subscribePushDevice).not.toHaveBeenCalled()
  })
})
