import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({
  getConsent: vi.fn(),
  grantConsent: vi.fn(),
  withdrawConsent: vi.fn(),
  listRoutes: vi.fn(),
  listLive: vi.fn(),
  startTrip: vi.fn(),
  sendFixes: vi.fn(),
  endTrip: vi.fn(),
}))
vi.mock('../drive-api', () => ({
  ...api,
  driveKeys: {
    consent: (s: string) => ['drive', 'consent', s],
    routes: (s: string) => ['drive', 'routes', s],
    live: (s: string) => ['drive', 'live', s],
  },
}))
const switches = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/api-client/features', () => ({
  useFeatureSwitches: () => ({ isOn: () => switches.on, status: 'ready' }),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }) }))

import { DrivePage } from '../DrivePage'

const consentGranted = { consentVersion: 'bus-location-v1', consent: { schoolId: 'school-1', staffId: 's', consentVersion: 'bus-location-v1', status: 'granted', updatedAt: 'x' } }
const route = { routeId: 'route-1', name: 'Gajuri route', isActive: true }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return render(<DrivePage />, { wrapper })
}

function stubPosition(result: 'ok' | 'denied') {
  const getCurrentPosition = vi.fn((ok: PositionCallback, fail: PositionErrorCallback) => {
    if (result === 'ok') ok({ coords: { latitude: 1, longitude: 2, accuracy: 5, heading: null, speed: null }, timestamp: Date.now() } as GeolocationPosition)
    else fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError)
  })
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition, watchPosition: vi.fn(() => 7), clearWatch: vi.fn() },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  switches.on = true
  api.getConsent.mockResolvedValue(consentGranted)
  api.listRoutes.mockResolvedValue({ items: [route] })
  api.listLive.mockResolvedValue({ items: [] })
  stubPosition('ok')
})

describe('DrivePage', () => {
  it('says so, and calls nothing, when bus tracking is off', async () => {
    switches.on = false
    renderPage()
    expect(await screen.findByText('Bus tracking is not on')).toBeInTheDocument()
    expect(api.getConsent).not.toHaveBeenCalled()
  })

  it('asks for consent first and agrees to the named text', async () => {
    api.getConsent.mockResolvedValueOnce({ consentVersion: 'bus-location-v1', consent: null })
    api.grantConsent.mockResolvedValue({})
    api.getConsent.mockResolvedValue(consentGranted)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'I agree' }))
    expect(api.grantConsent).toHaveBeenCalledWith('school-1')
    expect(await screen.findByRole('button', { name: 'Start trip' })).toBeInTheDocument()
  })

  it('starts a trip, then ends it', async () => {
    api.startTrip.mockResolvedValue({ tripId: 'trip-1', routeId: 'route-1', direction: 'to_school', startedAt: '2026-12-18T07:00:00Z', stale: false })
    api.endTrip.mockResolvedValue(undefined)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(api.startTrip).toHaveBeenCalledWith('school-1', 'route-1', expect.stringMatching(/_school$/))
    expect(await screen.findByText('Trip running')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'End trip' }))
    expect(api.endTrip).toHaveBeenCalledWith('school-1', 'route-1', 'trip-1')
    expect(await screen.findByText(/Trip ended/)).toBeInTheDocument()
  })

  it('does not start without location permission', async () => {
    stubPosition('denied')
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Location is off for this page')
    expect(api.startTrip).not.toHaveBeenCalled()
  })

  it('says it plainly when the route is not the driver’s', async () => {
    api.startTrip.mockRejectedValue({ response: { status: 403, data: { code: 'TRANSPORT_NOT_ROUTE_DRIVER', message: 'x' } } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(await screen.findByText('You are not the driver of this route.')).toBeInTheDocument()
  })

  it('withdrawing consent from a running trip ends it and says so', async () => {
    api.startTrip.mockResolvedValue({ tripId: 'trip-1', routeId: 'route-1', direction: 'to_school', startedAt: 'x', stale: false })
    api.withdrawConsent.mockResolvedValue({})
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    await screen.findByText('Trip running')
    api.getConsent.mockResolvedValue({ consentVersion: 'bus-location-v1', consent: { ...consentGranted.consent, status: 'withdrawn' } })
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing my position' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    await waitFor(() => expect(api.withdrawConsent).toHaveBeenCalledWith('school-1'))
    expect(await screen.findByText('Sharing is off and your trip has ended.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I agree' })).toBeInTheDocument()
  })

  it('picks up a trip the server still shows after a reload', async () => {
    sessionStorage.setItem('edforge.drive.run', JSON.stringify({ routeId: 'route-1', tripId: 'trip-9', direction: 'from_school', startedAt: 'x' }))
    api.listLive.mockResolvedValue({ items: [{ routeId: 'route-1', tripId: 'trip-9', direction: 'from_school', startedAt: 'x', stale: false }] })
    renderPage()
    expect(await screen.findByText('Trip running')).toBeInTheDocument()
  })
})
