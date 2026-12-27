/**
 * My child's bus (parent-bus) with the approved difference until stop times
 * and trip events reach the server: "On the way, as of <the bus's last fix>"
 * with no minutes, timetable times with none passed, got on from the card
 * scan, and only the parent's own child.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'

const SCHOOL = 'school-hill'
const m = vi.hoisted(() => ({
  params: { studentId: 'k-ethan' } as Record<string, string>,
  navigate: vi.fn(),
  family: {} as Record<string, unknown>,
  bus: {} as Record<string, unknown>,
  apiGet: vi.fn(),
}))
vi.mock('../../../lib/shell-context', async (orig) => ({ ...(await orig<object>()), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p>, useParams: () => m.params, useSearch: () => ({}), useNavigate: () => m.navigate }))
const dock = vi.hoisted(() => vi.fn())
vi.mock('@edforge/config/dock-place', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useDockPlace: dock }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }) }))
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => m.family }))
vi.mock('../../../lib/api', () => ({ apiGet: m.apiGet }))
vi.mock('@edforge/api-client/hooks', () => ({ useStudentBus: (_s: string, id: string | undefined) => (id ? m.bus : { state: 'loading' }) }))

const gate = vi.hoisted(() => ({ on: true, status: 'ready', switches: [] as string[] }))
const api = vi.hoisted(() => ({ sayNotRiding: vi.fn(), cancelChange: vi.fn() }))
vi.mock('../../../lib/child-bus/collectors-api', async (orig) => ({ ...(await orig<object>()), ...api }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => gate.on }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: gate.status, isOn: (s: string) => gate.switches.includes(s) }) }))

import ChildBusPage from '../ChildBusPage'

const ETHAN = { studentId: 'k-ethan', firstName: 'Ethan', lastName: 'Carter', email: '', schoolId: SCHOOL }
const ANNA = { studentId: 'k-anna', firstName: 'Anna', lastName: 'Carter', email: '', schoolId: SCHOOL }
const STOPS = [
  { stopId: 'mc', name: 'Mill Creek bus stop', pickupTime: '07:45', dropTime: '16:40' },
  { stopId: 'mp', name: 'Mill Creek plaza', pickupTime: '08:12', dropTime: '16:22' },
  { stopId: 'sc', name: 'School', pickupTime: '08:44', dropTime: '16:10' },
]
const TRIP = {
  routeId: 'r1', tripId: 't1', direction: 'to_school', startedAt: '2027-02-10T07:45:00', stale: false,
  position: { latitude: 1, longitude: 2, recordedAt: '2027-02-10T08:04:00' },
}
function busView(over: Record<string, unknown> = {}) {
  return { studentId: 'k-ethan', routeId: 'r1', routeName: 'Mill Creek', pickupStopId: 'mp', dropStopId: 'mp', stops: STOPS, trip: TRIP, ride: null, ...over }
}
const ready = (bus: unknown) => ({ state: 'ready', data: { bus }, refetch: vi.fn() })

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ChildBusPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n('en')
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-02-10T08:05:00'))
  m.params = { studentId: 'k-ethan' }
  m.family = { children: [ETHAN], isParent: true, isLoading: false, error: null, refetch: vi.fn() }
  m.bus = ready(busView())
  m.apiGet.mockResolvedValue({ institutionTelephones: [{ institutionTelephoneNumberTypeDescriptor: 'Main', telephoneNumber: '(555) 010-2000' }] })
  setDesktop()
  gate.on = true
  gate.status = 'ready'
  gate.switches = []
  api.sayNotRiding.mockReset().mockResolvedValue({ changeId: 'c1' })
  api.cancelChange.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  vi.useRealTimers()
  resetViewport()
})

describe('My child’s bus', () => {
  it('gives the phone dock Back to Today and no places', () => {
    renderPage()
    expect(dock).toHaveBeenCalledWith({ shape: 'record', kind: 'Student', back: { label: 'Today', href: '/home' } })
  })

  it('says the bus is on the way as of its last fix, with timetable times and no minutes', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Ethan’s bus' })).toBeInTheDocument()
    expect(screen.getByText('On the way')).toBeInTheDocument()
    expect(screen.getByText('As of 8:04 AM')).toBeInTheDocument()
    expect(screen.getByText('Mill Creek plaza is at 8:12 AM on the timetable.')).toBeInTheDocument()
    expect(screen.getByText('Mill Creek plaza · your stop')).toBeInTheDocument()
    expect(screen.getByText('Times are from the timetable.')).toBeInTheDocument()
    expect(screen.queryByText(/min/)).not.toBeInTheDocument()
  })

  it('says when the child got on, from the card scan', () => {
    m.bus = ready(busView({ ride: { boardedAt: '2027-02-10T08:12:00' } }))
    renderPage()
    expect(screen.getByText('Ethan got on at 8:12 AM.')).toBeInTheDocument()
    expect(screen.getByText('Got on at Mill Creek plaza')).toBeInTheDocument()
  })

  it('says the ride is over once the child got off, and drops the stop line', () => {
    m.bus = ready(busView({ ride: { boardedAt: '2027-02-10T08:12:00', droppedAt: '2027-02-10T08:44:00' } }))
    renderPage()
    expect(screen.getByText('Off the bus')).toBeInTheDocument()
    expect(screen.getByText('Ethan got off at 8:44 AM.')).toBeInTheDocument()
    expect(screen.queryByText('Times are from the timetable.')).not.toBeInTheDocument()
  })

  it('greys the headline and offers the office when the position is stale', async () => {
    m.bus = ready(busView({ trip: { ...TRIP, stale: true } }))
    renderPage()
    expect(screen.getByText('Last update at 8:04 AM. The bus may be out of signal here.')).toBeInTheDocument()
    expect(screen.queryByText('As of 8:04 AM')).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Call the school office/ })).toHaveAttribute('href', 'tel:5550102000')
  })

  it('shows the timetable, not a bus, when no trip runs', () => {
    m.bus = ready(busView({ trip: null }))
    renderPage()
    expect(screen.getByText('No trip running')).toBeInTheDocument()
    expect(screen.queryByText('On the way')).not.toBeInTheDocument()
  })

  it('runs the afternoon from school on the drop times', () => {
    vi.setSystemTime(new Date('2027-02-10T15:00:00'))
    m.bus = ready(busView({ trip: null }))
    renderPage()
    const names = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(names[0]).toContain('School')
    expect(screen.getByText('Mill Creek plaza is at 4:22 PM on the timetable.')).toBeInTheDocument()
  })

  it('says so when the child has no bus', () => {
    m.bus = ready(null)
    renderPage()
    expect(screen.getByText('Ethan doesn’t ride a school bus')).toBeInTheDocument()
  })

  it('shows another family’s child to nobody', () => {
    m.params = { studentId: 'k-someone-else' }
    renderPage()
    expect(screen.getByText('This bus is for the child’s own family')).toBeInTheDocument()
    expect(screen.queryByText('On the way')).not.toBeInTheDocument()
  })

  it('refuses a signed-in person who is not a parent', () => {
    m.family = { children: [], isParent: false, isLoading: false, error: null, refetch: vi.fn() }
    renderPage()
    expect(screen.getByText('This bus is for the child’s own family')).toBeInTheDocument()
  })

  it('refuses when the school has bus tracking off', () => {
    m.bus = { state: 'off', refetch: vi.fn() }
    renderPage()
    expect(screen.getByText('This bus is for the child’s own family')).toBeInTheDocument()
  })

  it('offers a retry when the read fails', async () => {
    const refetch = vi.fn()
    m.bus = { state: 'failed', refetch }
    renderPage()
    expect(screen.getByText('The bus didn’t load')).toBeInTheDocument()
    vi.useRealTimers()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(refetch).toHaveBeenCalled()
  })

  it('switches between two children by face on a phone', async () => {
    setPhone()
    m.family = { children: [ETHAN, ANNA], isParent: true, isLoading: false, error: null, refetch: vi.fn() }
    renderPage()
    vi.useRealTimers()
    await userEvent.click(screen.getByRole('button', { name: /Anna/ }))
    expect(m.navigate).toHaveBeenCalledWith({ to: '/home/bus/$studentId', params: { studentId: 'k-anna' } })
  })
})

describe('the page switch', () => {
  it('goes home while switched off', () => {
    gate.on = false
    renderPage()
    expect(screen.getByText('went to /home')).toBeInTheDocument()
  })

  it('waits for the school’s switches before deciding', () => {
    gate.on = false
    gate.status = 'loading'
    renderPage()
    expect(screen.queryByText('went to /home')).not.toBeInTheDocument()
  })
})

describe('a page left open', () => {
  it('reads the bus again on an interval', () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    const refetch = vi.fn()
    m.bus = { ...ready(busView()), refetch }
    renderPage()
    vi.advanceTimersByTime(31_000)
    expect(refetch).toHaveBeenCalledTimes(2)
  })
})

describe('with learned times and the crew from the server', () => {
  const stops = [
    { stopId: 'mc', reachedAt: '2027-02-10T07:47:00Z', leftAt: '2027-02-10T07:48:00Z', expectedAt: '2027-02-10T07:46:00Z' },
    { stopId: 'mp', expectedAt: '2027-02-10T08:13:00Z' },
    { stopId: 'sc', expectedAt: '2027-02-10T08:50:00Z' },
  ]
  const trip = { ...TRIP, startedAt: '2027-02-10T07:45:00Z', position: { ...TRIP.position, recordedAt: '2027-02-10T08:04:00Z' }, stops, lateMinutes: 4 }
  const crew = { driverFirstName: 'Robert', aideFirstName: 'Walter', plate: 'SBX 4417', busLabel: 'Bus 2' }

  beforeEach(() => {
    vi.setSystemTime(new Date('2027-02-10T08:05:00Z'))
  })

  it('counts down to the child’s stop, says how late, and names the bus and crew', () => {
    m.bus = ready(busView({ trip, crew }))
    renderPage()
    expect(screen.getByText('About 8 minutes')).toBeInTheDocument()
    expect(screen.getByText(/Running 4 minutes late\./)).toBeInTheDocument()
    expect(screen.getByText('Bus 2 · Mill Creek plaza stop')).toBeInTheDocument()
    expect(screen.getByText('Robert drives, Walter helps')).toBeInTheDocument()
    expect(screen.getByText(/Expected times are learned/)).toBeInTheDocument()
  })

  it('says no minutes and no delay once the position is old', () => {
    m.bus = ready(busView({ trip: { ...trip, stale: true }, crew }))
    renderPage()
    expect(screen.queryByText(/About \d+ minutes/)).not.toBeInTheDocument()
    expect(screen.queryByText(/late/)).not.toBeInTheDocument()
  })
})

describe('Not riding', () => {
  beforeEach(() => {
    gate.switches = ['acadTransportPlanChanges', 'acadBusAides']
  })
  const person = () => userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })

  it('is not offered while the school’s switch is off', () => {
    gate.switches = []
    renderPage()
    expect(screen.queryByText('Not riding')).not.toBeInTheDocument()
  })

  it('is not offered when the driver has no list to read it from', () => {
    gate.switches = ['acadTransportPlanChanges']
    renderPage()
    expect(screen.queryByText('Not riding')).not.toBeInTheDocument()
  })

  it('sends this afternoon, today, as drawn, and reads the bus again', async () => {
    const user = person()
    const read = ready(busView())
    m.bus = read
    renderPage()
    await user.click(screen.getByText('Not riding'))
    expect(await screen.findByRole('heading', { name: 'Ethan isn’t riding' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Not riding this afternoon' }))
    expect(api.sayNotRiding).toHaveBeenCalledWith(SCHOOL, 'k-ethan', ['from_school'], ['2027-02-10'], expect.any(String))
    expect(read.refetch).toHaveBeenCalled()
  })

  it('sends both trips on the days picked', async () => {
    const user = person()
    renderPage()
    await user.click(screen.getByText('Not riding'))
    await user.click(await screen.findByRole('radio', { name: 'Both' }))
    await user.click(screen.getByRole('radio', { name: 'Some days…' }))
    expect(screen.getByRole('button', { name: 'Choose a day' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
    await user.click(screen.getByRole('button', { name: 'Fri, Feb 12' }))
    await user.click(screen.getByRole('button', { name: 'Not riding on 2 days' }))
    expect(api.sayNotRiding).toHaveBeenCalledWith(SCHOOL, 'k-ethan', ['to_school', 'from_school'], ['2027-02-11', '2027-02-12'], expect.any(String))
  })

  it('says a started trip can’t be changed, and keeps the same key for a retry', async () => {
    api.sayNotRiding.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { code: 'TRANSPORT_TRIP_STARTED' } } }))
    const user = person()
    renderPage()
    await user.click(screen.getByText('Not riding'))
    await user.click(await screen.findByRole('button', { name: 'Not riding this afternoon' }))
    expect(screen.getByText('This trip has started. Call the school office.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Not riding this afternoon' }))
    expect(api.sayNotRiding.mock.calls[1]![4]).toBe(api.sayNotRiding.mock.calls[0]![4])
  })

  it('shows a notice already sent, and cancels it', async () => {
    m.bus = ready(busView({ notRiding: [{ changeId: 'c9', direction: 'from_school', date: '2027-02-10', by: { name: 'Sam Carter', relation: 'father' } }] }))
    const user = person()
    renderPage()
    expect(screen.getByText('Ethan isn’t riding: Today, afternoon.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel, Ethan rides as usual' }))
    expect(api.cancelChange).toHaveBeenCalledWith(SCHOOL, 'k-ethan', 'c9')
  })
})
