/**
 * The ruling of 25 Dec: a driver\u2019s place is never read without a tap on this
 * phone, and a trip the server ends is noticed while the page stays open.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'

const live = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const watch = vi.hoisted(() => ({ start: vi.fn(() => 1), clear: vi.fn() }))
const end = vi.hoisted(() => vi.fn())
const sendEmptyCheck = vi.hoisted(() => vi.fn(async () => ({})))
const sendHelp = vi.hoisted(() => vi.fn(async () => Promise.reject(new Error('404'))))
const ROUTES = vi.hoisted(() => ({
  state: 'ready',
  data: { items: [{ routeId: 'r1', name: 'Mill Creek', isActive: true, driverStaffId: 'st1', riderCount: 1, stops: [] }] },
}))
const OWN = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const BUSES = vi.hoisted(() => ({ state: 'ready', data: { items: [] } }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<object>()), apiGet: vi.fn(async () => ({ userId: 'u1', staffId: 'st1' })) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRoutes: () => ROUTES,
  useBuses: () => BUSES,
  useLiveTrips: () => live.value,
  useMyTrips: () => OWN.value,
  useStartTrip: () => ({ mutateAsync: vi.fn() }),
  useEndTrip: () => ({ mutateAsync: end }),
}))
vi.mock('../drive-api', () => ({ consentKey: () => ['consent'], getConsent: vi.fn(async () => ({ consent: null })), grantConsent: vi.fn(), sendFixes: vi.fn(), sendEmptyCheck, sendHelp }))

import { useDrive } from '../useDrive'

const TRIP = { routeId: 'r1', tripId: 't1', direction: 'to_school', startedAt: '2027-02-10T07:45:00', stale: true }
const trips = (items: unknown[]) => ({ state: 'ready', data: { items } })

function setup(role = 'Staff') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, createElement(ABACContext.Provider, { value: { user: { id: 'u1', assignments: { s1: role } } } as never }, children))
  return renderHook(() => useDrive('s1'), { wrapper })
}

beforeEach(() => {
  sessionStorage.clear()
  live.value = trips([TRIP])
  OWN.value = trips([])
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: watch.start, clearWatch: watch.clear, getCurrentPosition: vi.fn() } })
})
afterEach(() => {
  watch.start.mockClear()
  watch.clear.mockClear()
})

describe('useDrive', () => {
  it('reads a crew driver’s route and running trip from their own buses', async () => {
    live.value = { state: 'refused' }
    OWN.value = trips([{ routeId: 'r9', routeName: 'Oak', crewRole: 'driver', vehicle: null, stops: [], riders: [], trip: { ...TRIP, routeId: 'r9', tripId: 't9' } }])
    const hook = setup('TransportCrew')
    await waitFor(() => expect(hook.result.current.run?.tripId).toBe('t9'))
    expect(hook.result.current.route?.routeId).toBe('r9')
    expect(hook.result.current.refused).toBe(false)
  })

  it('reads no location for a trip picked up from the server until Keep sharing', async () => {
    const hook = setup()
    await waitFor(() => expect(hook.result.current.run?.tripId).toBe('t1'))
    expect(hook.result.current.sharing).toBe(false)
    expect(hook.result.current.stale).toBe(false)
    expect(watch.start).not.toHaveBeenCalled()
    act(() => hook.result.current.keepSharing())
    expect(watch.start).toHaveBeenCalledTimes(1)
  })

  it('marks the running trip when the driver asks for help, and stays quiet if the server cannot', async () => {
    const hook = setup()
    act(() => hook.result.current.askHelp())
    expect(sendHelp).not.toHaveBeenCalled()
    await waitFor(() => expect(hook.result.current.run?.tripId).toBe('t1'))
    act(() => hook.result.current.askHelp())
    expect(sendHelp).toHaveBeenCalledWith('s1', 'r1', 't1')
  })

  it('stops when the server no longer shows the trip', async () => {
    const hook = setup()
    await waitFor(() => expect(hook.result.current.run?.tripId).toBe('t1'))
    act(() => hook.result.current.keepSharing())
    live.value = trips([])
    hook.rerender()
    await waitFor(() => expect(hook.result.current.run).toBeNull())
    expect(watch.clear).toHaveBeenCalled()
    expect(hook.result.current.endedAt).not.toBeNull()
  })

  it('sends the empty-bus check before ending when the server asks for it', async () => {
    end.mockRejectedValueOnce({ response: { status: 409, data: { code: 'TRANSPORT_EMPTY_CHECK_NEEDED', meta: { studentIds: [] } } } }).mockResolvedValueOnce(undefined)
    const hook = setup()
    await waitFor(() => expect(hook.result.current.run?.tripId).toBe('t1'))
    await act(async () => void (await hook.result.current.finish()))
    expect(hook.result.current.check).toBe('needed')
    expect(sendEmptyCheck).not.toHaveBeenCalled()
    await act(async () => void (await hook.result.current.confirmEmpty()))
    expect(sendEmptyCheck).toHaveBeenCalledWith('s1', 'r1', 't1')
    expect(hook.result.current.run).toBeNull()
  })
})
