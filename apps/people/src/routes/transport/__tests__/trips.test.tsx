/** Trips today: a child never marked off a finished trip stands out first, by name. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const SCHOOL = 'school-hill'
const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
const reads = vi.hoisted(() => ({ routes: {} as Record<string, unknown>, live: 'ready', help: undefined as { at: string } | undefined }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: api.apiGet }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRoutes: () => reads.routes,
  useStaffList: () => ({ rows: [] }),
  useRouteRiders: () => ({ data: undefined }),
  useSchoolDocuments: () => ({ state: 'off', data: undefined, refetch: vi.fn() }),
  useStudentRecord: (_s: string, id: string) => ({ data: { a: { firstName: 'Theo', lastName: 'Hunt' }, b: { firstName: 'Ana', lastName: 'Cruz' } }[id] }),
  useBuses: () => ({ data: { items: [{ vehicleId: 'v1', label: 'Bus 1' }, { vehicleId: 'v2', label: 'Bus 2' }] } }),
  useLiveTrips: () => reads.live !== 'ready' ? { state: reads.live, data: undefined, refetch: vi.fn() } : ({ state: 'ready', data: { items: [{ routeId: 'r1', tripId: 't9', direction: 'from_school', startedAt: '2027-02-10T16:10:00Z', stale: false, help: reads.help }] } }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }), useSchoolToday: () => '2027-02-10', useSchoolDate: () => ({ format: (d: string) => d }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p>, useNavigate: () => vi.fn() }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => false }) }))

import TripsRoute from '../trips'

const route = (routeId: string, name: string, vehicleId: string) => ({ routeId, name, vehicleId, isActive: true, stops: [{ stopId: 's1', name: 'A' }, { stopId: 's2', name: 'B' }] })

const open = (persona: 'Principal' | 'Teacher' = 'Principal') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AsPersona persona={persona} schoolId={SCHOOL}>
        <TripsRoute />
      </AsPersona>
    </QueryClientProvider>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  reads.live = 'ready'
  reads.help = undefined
  reads.routes = { state: 'ready', data: { items: [route('r1', 'Ridgeton', 'v1'), route('r2', 'Mill Creek', 'v2')] }, refetch: vi.fn() }
  api.apiGet.mockReset().mockResolvedValue({
    items: [{ tripId: 't1', routeId: 'r2', direction: 'to_school', startedAt: '2027-02-10T07:45:00Z', endedAt: '2027-02-10T08:56:00Z', status: 'missed', leftOnBoard: ['a'] }],
  })
})

describe('Trips today', () => {
  it('puts the child still marked on first, and never says checked or not checked', async () => {
    open()
    expect(await screen.findByText('Theo Hunt is still marked on Bus 2')).toBeInTheDocument()
    expect(screen.getByText('Morning trip ended at 8:56 AM.')).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'All routes' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Bus 2 · Mill Creek')
    expect(rows[0]).toHaveTextContent('At school')
    expect(rows[1]).toHaveTextContent('On the road')
    expect(screen.queryByText(/checked/i)).not.toBeInTheDocument()
  })

  it('opens the names when several are still marked', async () => {
    api.apiGet.mockResolvedValue({ items: [{ tripId: 't1', routeId: 'r2', direction: 'from_school', startedAt: '2027-02-10T16:10:00Z', status: 'missed', leftOnBoard: ['a', 'b'] }] })
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Theo Hunt and 1 more are still marked on Bus 2' }))
    expect(screen.getByText('Ana Cruz')).toBeInTheDocument()
  })

  it('leaves checks out where the server has none', async () => {
    api.apiGet.mockRejectedValue(new Error('404'))
    open()
    expect(await screen.findByText('1 bus is on the road.')).toBeInTheDocument()
    expect(screen.queryByText('Needs you now')).not.toBeInTheDocument()
  })

  it.each(['failed', 'loading'])('says nothing about who is out while the live trips are %s', async (state) => {
    reads.live = state
    api.apiGet.mockResolvedValue({ items: [] })
    open()
    expect(screen.queryByText('No bus is on the road.')).not.toBeInTheDocument()
    expect(screen.queryByText('No trip now')).not.toBeInTheDocument()
    expect(screen.queryByText('No changes from families so far')).not.toBeInTheDocument()
    expect(!!screen.queryByText("Couldn't check where the buses are.")).toBe(state === 'failed')
  })

  it('puts a driver’s call for help first', async () => {
    reads.help = { at: '2027-02-10T16:20:00Z' }
    open()
    expect(await screen.findByRole('heading', { name: 'Bus 1’s driver asked for help.' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Needs you now' })).getByText('Asked at 4:20 PM. Call the driver.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'All routes' })).getAllByRole('listitem')[0]).toHaveTextContent('Asked for help')
  })

  it('is not for teachers', () => {
    open('Teacher')
    expect(screen.getByText("Trips aren't yours to open")).toBeInTheDocument()
  })
})
