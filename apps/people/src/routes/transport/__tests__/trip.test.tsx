/**
 * The helper's trip (helper-trip, design 2.0.7): faces at a pick-up stop, a named adult (or the
 * bus) at a drop, and the walk to the back at the end. Taps survive a lost signal.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const api = vi.hoisted(() => ({ apiPost: vi.fn() }))
const mine = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiPost: api.apiPost }))
vi.mock('@edforge/api-client/hooks', () => ({ useMyTrips: () => mine.value }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p> }))
const gate = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => gate.on }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready' }) }))

import HelperRoute from '../trip'

const rider = (id: string, name: string, stop: string, over: object = {}) => ({ studentId: id, name, pickupStopId: stop, dropStopId: stop, collectors: [], ...over })
const stops = [
  { stopId: 's1', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:42' },
  { stopId: 's2', name: 'Cedar', pickupTime: '08:33', dropTime: '16:30' },
]

function route(direction: 'to_school' | 'from_school' | null, riders: object[], rides: object[] = []) {
  return {
    routeId: 'r1', routeName: 'Mill Creek', crewRole: 'aide', driverFirstName: 'Robert', vehicle: { vehicleId: 'v', label: 'Bus 2' }, stops,
    riders, rides,
    trip: direction && { tripId: 't1', routeId: 'r1', direction, startedAt: '2027-02-10T07:45:00Z', stale: false },
  }
}
const serve = (items: object[]) => {
  mine.value = { state: 'ready', data: { items }, refetch: vi.fn() }
}
const scansSent = () => api.apiPost.mock.calls.filter(([url]) => String(url).endsWith('/scans')).flatMap(([, body]) => (body as { scans: Record<string, unknown>[] }).scans)

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HelperRoute />
    </QueryClientProvider>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  localStorage.clear()
  gate.on = true
  api.apiPost.mockReset().mockResolvedValue({ results: [] })
})
afterEach(() => localStorage.clear())

describe('the helper page', () => {
  it('goes home while the bus pages are switched off', () => {
    gate.on = false
    serve([])
    open()
    expect(screen.getByText('went to /home')).toBeInTheDocument()
  })

  it('says so when no bus is theirs', () => {
    serve([{ ...route('to_school', []), crewRole: 'driver' }])
    open()
    expect(screen.getByText('No bus is yours yet')).toBeInTheDocument()
  })

  it('records a child getting on, and holds the bus until each is on or accounted for', async () => {
    serve([route('to_school', [rider('a', 'Theo', 's1'), rider('b', 'Lily', 's1')])])
    open()
    expect(screen.getByRole('button', { name: /leave stop/i })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Theo' }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', event: 'boarded' })])
    expect(screen.getByRole('timer')).toHaveTextContent('Lily')
  })

  it('keeps a tap on the phone when the signal is gone', async () => {
    api.apiPost.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }))
    serve([route('to_school', [rider('a', 'Theo', 's1')])])
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Theo' }))
    expect(await screen.findByText(/1 tap is saved on this phone/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('edforge.helper.taps.t1')!)).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Theo' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('hands a child to a listed adult, and shows who must never take them', async () => {
    serve([route('from_school', [rider('a', 'Ethan', 's2', { collectors: [{ collectorId: 'c1', name: 'Maya', relationship: 'aunt' }], neverHandTo: [{ name: 'Kurt Carter' }] })])])
    open()
    const child = screen.getByRole('listitem', { name: 'Ethan' })
    expect(within(child).getByText('Never hand to Kurt Carter')).toBeInTheDocument()
    await userEvent.click(within(child).getByRole('button', { name: /maya/i }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', event: 'dropped', handedToCollectorId: 'c1' })])
  })

  it('keeps a child on the bus when no one comes', async () => {
    serve([route('from_school', [rider('a', 'Aria', 's2')])])
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Stays on the bus' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep Aria on the bus' }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', event: 'staysOnBus' })])
  })

  it('at school, marks everyone off and records the walk to the back', async () => {
    localStorage.setItem('edforge.helper.left.t1', JSON.stringify(['s1']))
    serve([route('to_school', [rider('a', 'Theo', 's1')], [{ tripId: 't1', studentId: 'a', boardedAt: '2027-02-10T08:12:00Z' }])])
    open()
    await userEvent.click(screen.getByRole('button', { name: 'No one on board' }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', event: 'dropped' })])
    expect(api.apiPost).toHaveBeenLastCalledWith(expect.stringContaining('/trips/t1/empty-check'), expect.anything(), expect.anything())
  })
})
