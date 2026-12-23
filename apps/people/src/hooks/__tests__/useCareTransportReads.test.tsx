import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({ get: vi.fn(), on: new Set<string>() }))
vi.mock('../../lib/api', () => ({ apiGet: h.get }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: string) => h.on.has(k) }))

import { useNightAlerts, useNightAttendance, useOccupancy, useResidences, useStays, useWeekendPasses } from '../useResidence'
import { useBuses, useChildBus, useRoute, useRouteRiders, useRoutes, useTripsNow } from '../useTransport'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeEach(() => {
  h.get.mockReset()
  h.on.clear()
})

describe('residence reads', () => {
  it('make no call while the residence is off for the school', async () => {
    renderHook(() => useResidences('s'), { wrapper })
    renderHook(() => useOccupancy('s', 'girls'), { wrapper })
    await new Promise((r) => setTimeout(r, 10))
    expect(h.get).not.toHaveBeenCalled()
  })

  it('read the contract routes once it is on', async () => {
    h.on.add('acadResidential').add('acadRollCall')
    h.get.mockResolvedValue([])
    renderHook(() => useResidences('s'), { wrapper })
    renderHook(() => useOccupancy('s', 'girls'), { wrapper })
    renderHook(() => useWeekendPasses('s'), { wrapper })
    renderHook(() => useNightAttendance('s', 'girls', '2027-02-10', 'night'), { wrapper })
    await waitFor(() => expect(h.get).toHaveBeenCalledTimes(4))
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residences')
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residences/girls/occupancy')
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residential-leaves', { status: 'open' })
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residences/girls/roll-calls/2027-02-10/night')
  })

  it('read a residence\'s live stays and the night alerts', async () => {
    h.on.add('acadResidential').add('acadRollCallAlerts')
    h.get.mockResolvedValue([])
    renderHook(() => useStays('s', 'girls'), { wrapper })
    renderHook(() => useNightAlerts('s'), { wrapper })
    await waitFor(() => expect(h.get).toHaveBeenCalledTimes(2))
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residencies', { residenceId: 'girls', status: 'active' })
    expect(h.get).toHaveBeenCalledWith('/academics/schools/s/residential-roll-call-alerts')
  })

  it('wait for night attendance to be on separately', async () => {
    h.on.add('acadResidential')
    renderHook(() => useNightAttendance('s', 'girls', '2027-02-10', 'night'), { wrapper })
    await new Promise((r) => setTimeout(r, 10))
    expect(h.get).not.toHaveBeenCalled()
  })
})

describe('transport reads', () => {
  it('unwrap the item lists and pass the school', async () => {
    h.on.add('acadTransport')
    h.get.mockResolvedValue({ items: [{ vehicleId: 'bus-2' }] })
    const buses = renderHook(() => useBuses('s'), { wrapper })
    const riders = renderHook(() => useRouteRiders('s', 'mill-creek'), { wrapper })
    await waitFor(() => expect(buses.result.current.data).toEqual([{ vehicleId: 'bus-2' }]))
    await waitFor(() => expect(riders.result.current.isSuccess).toBe(true))
    expect(h.get).toHaveBeenCalledWith('/academics/transport/vehicles', { schoolId: 's' })
    expect(h.get).toHaveBeenCalledWith('/academics/transport/routes/mill-creek/riders', { schoolId: 's' })
  })

  it('read the routes and one route', async () => {
    h.on.add('acadTransport')
    h.get.mockResolvedValue({ items: [] })
    renderHook(() => useRoutes('s'), { wrapper })
    renderHook(() => useRoute('s', 'mill-creek'), { wrapper })
    await waitFor(() => expect(h.get).toHaveBeenCalledTimes(2))
    expect(h.get).toHaveBeenCalledWith('/academics/transport/routes', { schoolId: 's' })
    expect(h.get).toHaveBeenCalledWith('/academics/transport/routes/mill-creek', { schoolId: 's' })
  })

  it('need live tracking on as well before following a bus', async () => {
    h.on.add('acadTransport')
    renderHook(() => useTripsNow('s'), { wrapper })
    renderHook(() => useChildBus('s', 'ethan'), { wrapper })
    await new Promise((r) => setTimeout(r, 10))
    expect(h.get).not.toHaveBeenCalled()
  })

  it('read a child with no bus as null', async () => {
    h.on.add('acadTransport').add('acadBusTracking')
    h.get.mockResolvedValue({ bus: null })
    const { result } = renderHook(() => useChildBus('s', 'ethan'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
    expect(h.get).toHaveBeenCalledWith('/academics/transport/students/ethan/bus', { schoolId: 's' })
  })
})
