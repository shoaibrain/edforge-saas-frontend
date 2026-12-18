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
  listVehicles: vi.fn(),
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
    vehicles: (s: string) => ['drive', 'vehicles', s],
    live: (s: string) => ['drive', 'live', s],
  },
}))
const switches = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/api-client/features', () => ({
  useFeatureSwitches: () => ({ isOn: () => switches.on, status: 'ready' }),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }) }))

vi.mock('../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserProfile: () => ({ data: { staffId: 'staff-1' }, isPending: false, isError: false }) }))
vi.mock('../../../lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-1', activeSchool: { name: 'Janata Secondary School', phone: '01 555 0100' } }),
}))

import { DrivePage } from '../DrivePage'

const consentGranted = {
  consentVersion: 'bus-location-v1',
  consent: { schoolId: 'school-1', staffId: 's', consentVersion: 'bus-location-v1', status: 'granted', updatedAt: 'x' },
}
const route = {
  routeId: 'route-1',
  name: 'Gajuri route',
  isActive: true,
  vehicleId: 'bus-2',
  driverStaffId: 'staff-1',
  riderCount: 29,
  stops: [
    { stopId: 'a', name: 'Gajuri bus park', pickupTime: '06:45' },
    { stopId: 'b', name: 'Bazaar' },
  ],
}
const vehicle = { vehicleId: 'bus-2', registrationNumber: 'Ba 2 Kha 4417', label: 'Bus 2', driverStaffId: 'staff-1' }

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
  api.listVehicles.mockResolvedValue({ items: [vehicle] })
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

  it('asks for consent in a sheet before the first trip', async () => {
    api.getConsent.mockResolvedValueOnce({ consentVersion: 'bus-location-v1', consent: null })
    api.grantConsent.mockResolvedValue({})
    api.getConsent.mockResolvedValue(consentGranted)
    api.startTrip.mockResolvedValue({ tripId: 'trip-1', routeId: 'route-1', direction: 'to_school', startedAt: '2026-12-18T07:00:00Z', stale: false })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(api.startTrip).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Agree and start' }))
    expect(api.grantConsent).toHaveBeenCalledWith('school-1')
    await waitFor(() => expect(api.startTrip).toHaveBeenCalled())
    expect(await screen.findByRole('button', { name: 'End trip' })).toBeInTheDocument()
  })

  it('starts a trip, then ends it', async () => {
    api.startTrip.mockResolvedValue({ tripId: 'trip-1', routeId: 'route-1', direction: 'to_school', startedAt: '2026-12-18T07:00:00Z', stale: false })
    api.endTrip.mockResolvedValue(undefined)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(api.startTrip).toHaveBeenCalledWith('school-1', 'route-1', expect.stringMatching(/_school$/))
    expect(await screen.findByRole('button', { name: 'End trip' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'End trip' }))
    expect(api.endTrip).toHaveBeenCalledWith('school-1', 'route-1', 'trip-1')
    expect(await screen.findByText(/Trip ended/)).toBeInTheDocument()
  })

  it('does not start without location permission', async () => {
    stubPosition('denied')
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(await screen.findByText('Turn on location for this page in your phone settings.')).toBeInTheDocument()
    expect(api.startTrip).not.toHaveBeenCalled()
  })

  it('says it plainly when the route is not the driver’s', async () => {
    api.startTrip.mockRejectedValue({ response: { status: 403, data: { code: 'TRANSPORT_NOT_ROUTE_DRIVER', message: 'x' } } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Start trip' }))
    expect(await screen.findByText('You are not the driver of this route.')).toBeInTheDocument()
  })

  it('offers stopping the sharing only while no trip runs', async () => {
    api.withdrawConsent.mockResolvedValue({})
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Stop sharing my location' }))
    await userEvent.click(screen.getByRole('button', { name: 'Stop sharing' }))
    await waitFor(() => expect(api.withdrawConsent).toHaveBeenCalledWith('school-1'))
  })

  it('leads with the assigned trip and asks nothing it can infer', async () => {
    renderPage()
    expect(await screen.findByText(/^Leave/)).toBeInTheDocument()
    expect(screen.getByText(/stops · .*children/)).toBeInTheDocument()
    expect(screen.getByText('Your location is sent only during the trip.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('says so when no route is assigned to the driver', async () => {
    api.listRoutes.mockResolvedValue({ items: [{ ...route, driverStaffId: 'someone-else' }] })
    api.listVehicles.mockResolvedValue({ items: [{ ...vehicle, driverStaffId: 'someone-else' }] })
    renderPage()
    expect(await screen.findByText('No route yet')).toBeInTheDocument()
  })

  it('picks up a trip the server still shows after a reload', async () => {
    sessionStorage.setItem('edforge.drive.run', JSON.stringify({ routeId: 'route-1', tripId: 'trip-9', direction: 'from_school', startedAt: 'x' }))
    api.listLive.mockResolvedValue({ items: [{ routeId: 'route-1', tripId: 'trip-9', direction: 'from_school', startedAt: 'x', stale: false }] })
    renderPage()
    expect(await screen.findByRole('button', { name: 'End trip' })).toBeInTheDocument()
  })
})
