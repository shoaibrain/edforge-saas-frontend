/**
 * The helper's trip (helper-trip, design 2.0.7): faces at a pick-up stop, a named adult (or the
 * bus) at a drop, and the walk to the back at the end. Taps survive a lost signal.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const api = vi.hoisted(() => ({ apiPost: vi.fn() }))
const mine = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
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
    expect(JSON.parse(localStorage.getItem('edforge.transport.taps.t1')!).scans).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Theo' })).toHaveAttribute('aria-pressed', 'true')
  })

  const waitedAt = (stopId: string) => localStorage.setItem(`edforge.helper.wait.t1.${stopId}`, String(Date.now() - 180_000))
  const handovers = (riders: object[]) => [route('to_school', riders)]

  it('tells no family by the clock: the helper says who is not there', async () => {
    waitedAt('s1')
    serve(handovers([rider('a', 'Theo', 's1'), rider('b', 'Lily', 's1')]))
    open()
    await new Promise((r) => setTimeout(r, 1500))
    expect(scansSent()).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: "Lily isn't here" }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'b', event: 'notAtStop' })])
    expect(scansSent()[0]!.waitedSeconds).toBeGreaterThanOrEqual(120)
  })

  it('records nothing more when a tick is taken back after the wait', async () => {
    api.apiPost.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }))
    waitedAt('s1')
    serve(handovers([rider('a', 'Theo', 's1'), rider('b', 'Lily', 's1')]))
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Theo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Theo' }))
    await new Promise((r) => setTimeout(r, 1500))
    const saved = JSON.parse(localStorage.getItem('edforge.transport.taps.t1')!) as { scans: { event: string }[] }
    expect(saved.scans.map((x) => x.event)).toEqual(['boarded', 'undo'])
  })

  it("does not carry one stop's wait to the next", async () => {
    waitedAt('s1')
    serve([route('to_school', [rider('a', 'Theo', 's1'), rider('c', 'Aria', 's2')], [{ tripId: 't1', studentId: 'a', boardedAt: '2027-02-10T08:12:00Z' }])])
    open()
    await userEvent.click(screen.getByRole('button', { name: /leave stop/i }))
    expect(screen.queryByRole('button', { name: "Aria isn't here" })).toBeNull()
    expect(screen.getByRole('button', { name: 'Wait 2 min' })).toBeInTheDocument()
    expect(scansSent()).toEqual([])
  })

  it('sends taps saved for a trip that has since ended, with the time they were made', async () => {
    const at = '2027-02-10T08:12:00.000Z'
    localStorage.setItem('edforge.transport.taps.t0', JSON.stringify({ schoolId: 'school-hill', routeId: 'r1', scans: [{ studentId: 'a', event: 'boarded', at, mutationId: 'm0' }] }))
    serve([route(null, [rider('a', 'Theo', 's1')])])
    open()
    await waitFor(() => expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', at, mutationId: 'm0' })]))
    expect(api.apiPost.mock.calls[0]![0]).toContain('/trips/t0/scans')
    await waitFor(() => expect(localStorage.getItem('edforge.transport.taps.t0')).toBeNull())
  })

  it('shows taps that have not gone, also after the trip ends', async () => {
    api.apiPost.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK', request: {} }))
    localStorage.setItem('edforge.transport.taps.t0', JSON.stringify({ schoolId: 'school-hill', routeId: 'r1', scans: [{ studentId: 'a', event: 'boarded', at: '2027-02-10T08:12:00.000Z', mutationId: 'm0' }] }))
    serve([route(null, [rider('a', 'Theo', 's1')])])
    open()
    expect(await screen.findByText(/1 tap is saved on this phone/)).toBeInTheDocument()
  })

  it('hands a child to a listed adult, and shows who must never take them', async () => {
    serve([route('from_school', [rider('a', 'Ethan', 's2', { collectors: [{ collectorId: 'c1', name: 'Maya', relationship: 'aunt' }], neverHandTo: [{ name: 'Kurt Carter' }] })])])
    open()
    const child = screen.getByRole('listitem', { name: 'Ethan' })
    expect(within(child).getByText('Never hand to Kurt Carter')).toBeInTheDocument()
    await userEvent.click(within(child).getByRole('button', { name: /maya/i }))
    expect(scansSent()).toEqual([expect.objectContaining({ studentId: 'a', event: 'dropped', handedToCollectorId: 'c1' })])
  })

  it('says at the drop, too, that a child is not riding', () => {
    const today = new Intl.DateTimeFormat('en-CA').format(new Date())
    serve([route('from_school', [rider('a', 'Ethan', 's2', { notRiding: [{ date: today, direction: 'from_school', by: { name: 'Sam Carter' } }] })])])
    open()
    expect(screen.getByText('Ethan isn\'t riding · Sam Carter')).toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: 'Ethan' })).not.toBeInTheDocument()
  })

  it("waits as long as the school asks, and names where an uncollected child goes", async () => {
    waitedAt('s1')
    serve([{ ...route('to_school', [rider('a', 'Theo', 's1'), rider('b', 'Lily', 's1')]), rules: { stopWaitMinutes: 5 } }])
    open()
    expect(screen.queryByRole('button', { name: "Lily isn't here" })).not.toBeInTheDocument()
    cleanup()
    serve([{ ...route('from_school', [rider('a', 'Aria', 's2')]), rules: { noCollectPlace: 'the homework club' } }])
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Stays on the bus' }))
    expect(screen.getByText(/goes to the homework club\./)).toBeInTheDocument()
  })

  it("says in words when the school's walk-home rule refuses a tap", async () => {
    api.apiPost.mockResolvedValue({ results: [{ mutationId: 'm', studentId: 'a', result: 'refused', code: 'TRANSPORT_WALK_HOME_GRADE' }] })
    serve([route('from_school', [rider('a', 'Aria', 's2')])])
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Stays on the bus' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep Aria on the bus' }))
    expect(await screen.findByText(/rule doesn’t let this child walk home/)).toBeInTheDocument()
  })

  it("says from which grade a child may walk home, and offers no Off button below it", () => {
    serve([{ ...route('from_school', [rider('a', 'Aria', 's2', { gradeLevel: '4', mayWalkHome: false })]), rules: { walkHomeFromGrade: '6' } }])
    open()
    expect(screen.getByText('No one here yet · may walk home from Grade 6')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Off' })).not.toBeInTheDocument()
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
