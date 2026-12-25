/** Trips today: a finished trip no one checked stands out first, with who may still be on board. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const SCHOOL = 'school-hill'
const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
const reads = vi.hoisted(() => ({ routes: {} as Record<string, unknown> }))
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: api.apiGet }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRoutes: () => reads.routes,
  useBuses: () => ({ data: { items: [{ vehicleId: 'v1', label: 'Bus 1' }, { vehicleId: 'v2', label: 'Bus 2' }] } }),
  useLiveTrips: () => ({ data: { items: [{ routeId: 'r1', tripId: 't9', direction: 'from_school', startedAt: '2027-02-10T16:10:00Z', stale: false }] } }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p> }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready' }) }))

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
  reads.routes = { state: 'ready', data: { items: [route('r1', 'Ridgeton', 'v1'), route('r2', 'Mill Creek', 'v2')] }, refetch: vi.fn() }
  api.apiGet.mockReset().mockResolvedValue({
    items: [{ tripId: 't1', routeId: 'r2', direction: 'to_school', startedAt: '2027-02-10T07:45:00Z', endedAt: '2027-02-10T08:56:00Z', status: 'missed', leftOnBoard: ['a'] }],
  })
})

describe('Trips today', () => {
  it('puts the unchecked bus first and says a child is still marked on', async () => {
    open()
    expect(await screen.findByText("Bus 2 · Mill Creek wasn't checked after the morning trip")).toBeInTheDocument()
    expect(screen.getByText('1 child is still marked on board')).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'All routes' })).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Bus 2 · Mill Creek')
    expect(rows[0]).toHaveTextContent('Not checked')
    expect(rows[1]).toHaveTextContent('On the road')
  })

  it('leaves checks out where the server has none', async () => {
    api.apiGet.mockRejectedValue(new Error('404'))
    open()
    expect(await screen.findByText('1 bus is on the road.')).toBeInTheDocument()
    expect(screen.queryByText('Needs you now')).not.toBeInTheDocument()
  })

  it('is not for teachers', () => {
    open('Teacher')
    expect(screen.getByText("Trips aren't yours to open")).toBeInTheDocument()
  })
})
