/** Gate boarding: the office taps a child on and back off, sees who isn't riding, and waits for the driver. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const SCHOOL = 'school-hill'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn() }))
const gate = vi.hoisted(() => ({ on: true, trips: [] as unknown[], riders: 'ready', live: 'ready' }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: api.apiGet, apiPost: api.apiPost }))
vi.mock('@edforge/api-client/hooks', () => ({
  useBuses: () => ({ data: { items: [] } }),
  useStaffList: () => ({ rows: [] }),
  useRoutes: () => ({ state: 'ready', data: { items: [{ routeId: 'r2', name: 'Mill Creek', isActive: true, stops: [] }] }, refetch: vi.fn() }),
  useLiveTrips: () => ({ state: gate.live, data: gate.live === 'ready' ? { items: gate.trips } : undefined, refetch: vi.fn() }),
  useStudentList: () => ({ rows: [{ studentId: 'a', firstName: 'Theo', lastName: 'Hunt' }, { studentId: 'b', firstName: 'Lily', lastName: 'Cole' }], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  useRouteRiders: () => ({
    state: gate.riders,
    data: gate.riders !== 'ready' ? undefined : { items: [{ studentId: 'a' }, { studentId: 'b', notRiding: [{ date: new Date().toISOString().slice(0, 10), direction: 'from_school', by: { name: 'Mother' } }] }] },
    refetch: vi.fn(),
  }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p>, useNavigate: () => vi.fn() }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => gate.on }) }))

import GateRoute from '../gate'

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AsPersona persona="TenantAdmin" schoolId={SCHOOL}>
        <GateRoute />
      </AsPersona>
    </QueryClientProvider>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  localStorage.clear()
  gate.on = true
  gate.riders = 'ready'
  gate.live = 'ready'
  gate.trips = [{ routeId: 'r2', tripId: 't9', direction: 'from_school' }]
  api.apiGet.mockReset().mockResolvedValue({ items: [] })
  api.apiPost.mockReset().mockResolvedValue({ results: [] })
})

describe('Gate boarding', () => {
  it('taps a child on and back off, and lists who is not riding', async () => {
    open()
    expect(await screen.findByText('1 child still to board.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Not by bus today' })).getByText('Lily Cole · Mother said not riding')).toBeInTheDocument()
    const face = screen.getByRole('button', { name: 'Theo Hunt' })
    await userEvent.click(face)
    expect(face).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(1))
    expect(api.apiPost.mock.calls[0]![1].scans[0]).toMatchObject({ studentId: 'a', event: 'boarded' })
    await userEvent.click(face)
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(2))
    expect(api.apiPost.mock.calls[1]![1].scans[0]).toMatchObject({ event: 'undo', undoes: 'boarded' })
  })

  it.each(['failed', 'loading'])('claims no one is on, or all by bus, while the riders are %s', (state) => {
    gate.riders = state
    open()
    expect(screen.queryByText('No one is waiting to board.')).not.toBeInTheDocument()
    expect(screen.queryByText('Everyone on a route is riding.')).not.toBeInTheDocument()
    expect(!!screen.queryByText(/Not every bus could be read/)).toBe(state === 'failed')
  })

  it.each(['failed', 'loading'])('does not say it is waiting for the driver while the live trips are %s', (state) => {
    gate.live = state
    open()
    expect(screen.queryByText(/Waiting for the driver/)).not.toBeInTheDocument()
    expect(screen.queryByText(/still to board/)).not.toBeInTheDocument()
    expect(!!screen.queryByText(/Couldn't check whether/)).toBe(state === 'failed')
  })

  it('counts the children where handovers are off and the server has no checks', async () => {
    api.apiGet.mockRejectedValue(Object.assign(new Error('404'), { response: { status: 404 } }))
    open()
    expect(await screen.findByText('1 child still to board.')).toBeInTheDocument()
    expect(screen.queryByText(/Not every bus could be read/)).not.toBeInTheDocument()
  })

  it('claims no count when the checks fail with handovers on', async () => {
    api.apiGet.mockRejectedValue(new Error('500'))
    open()
    expect(await screen.findByText(/Not every bus could be read/)).toBeInTheDocument()
    expect(screen.queryByText(/still to board/)).not.toBeInTheDocument()
  })

  it('waits for the driver before anyone can be tapped', () => {
    gate.trips = []
    open()
    expect(screen.getByText("Waiting for the driver to start this afternoon's trip.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Theo Hunt' })).toBeNull()
  })

  it('keeps an offline tap and sends it after the trip has ended, with its time', async () => {
    api.apiPost.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }))
    const first = open()
    await userEvent.click(screen.getByRole('button', { name: 'Theo Hunt' }))
    expect(await screen.findByText(/1 tap is saved on this device/)).toBeInTheDocument()
    const at = (api.apiPost.mock.calls[0]![1] as { scans: { at: string }[] }).scans[0]!.at
    first.unmount()
    gate.trips = []
    api.apiPost.mockReset().mockResolvedValue({ results: [] })
    open()
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith(expect.stringContaining('/trips/t9/scans'), expect.objectContaining({ scans: [expect.objectContaining({ event: 'boarded', at })] }), expect.anything()))
    await waitFor(() => expect(localStorage.getItem('edforge.transport.taps.t9')).toBeNull())
  })

  it('records only what was tapped: nothing by time or by leaving', async () => {
    const view = open()
    await new Promise((r) => setTimeout(r, 1200))
    view.unmount()
    expect(api.apiPost).not.toHaveBeenCalled()
  })

  it('goes home with the switch off', () => {
    gate.on = false
    open()
    expect(screen.getByText('went to /home')).toBeInTheDocument()
  })
})
