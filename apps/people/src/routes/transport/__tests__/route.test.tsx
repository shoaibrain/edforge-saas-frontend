/** A route: stops in each direction's own order, with who gets on or off, and the seats left. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const flags = vi.hoisted(() => ({ riders: 'ready', putError: null as unknown }))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRoute: () => ({
    state: 'ready',
    refetch: vi.fn(),
    data: {
      routeId: 'r2',
      name: 'Mill Creek',
      vehicleId: 'v2',
      stops: [
        { stopId: 'po', name: 'Post office', pickupTime: '07:45', dropTime: '17:05' },
        { stopId: 'plaza', name: 'Plaza', pickupTime: '08:12', dropTime: '16:32' },
      ],
    },
  }),
  useRouteRiders: () => (flags.riders === 'ready' ? { state: 'ready', data: { items: [{ studentId: 's1', pickupStopId: 'po', dropStopId: 'plaza' }] } } : { state: flags.riders, refetch: vi.fn() }),
  usePutOnRoute: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: !!flags.putError, error: flags.putError }),
  useTakeOffRoute: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useLiveTrips: () => ({ state: 'ready', data: { items: [] } }),
  useBuses: () => ({ data: { items: [{ vehicleId: 'v2', label: 'Bus 2', seats: 32 }] } }),
  useStudentList: () => ({ rows: [{ studentId: 's1', firstName: 'Dylan', lastName: 'Reed' }], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
}))
vi.mock('../../../hooks/useStaff', () => ({ useStaffDetail: () => ({ data: undefined }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Navigate: () => null,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useParams: () => ({ routeId: 'r2' }),
}))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready' }) }))

import RouteRoute from '../route'

const open = (persona: 'TenantAdmin' | 'Teacher' = 'TenantAdmin') =>
  render(
    <AsPersona persona={persona} schoolId="school-hill">
      <RouteRoute />
    </AsPersona>,
  )
const stops = () => [...document.querySelectorAll('ol > li b')].map((b) => b.textContent)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('A route', () => {
  it('lists each direction in its own order with who gets on or off', async () => {
    open()
    expect(stops()).toEqual(['Post office', 'Plaza'])
    expect(screen.getByText('1 gets on')).toBeInTheDocument()
    expect(screen.getByText('Dylan')).toBeInTheDocument()
    expect(screen.getByText('1 morning, 1 afternoon · 31 seats free')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Afternoon/ }))
    expect(stops()).toEqual(['Plaza', 'Post office'])
    expect(screen.getByText('1 gets off')).toBeInTheDocument()
  })

  it('counts no riders until they are read', () => {
    flags.riders = 'failed'
    open()
    expect(screen.getByRole('radio', { name: 'Morning' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Afternoon' })).toBeInTheDocument()
    flags.riders = 'ready'
  })

  it('lets the office change who rides, from the route', async () => {
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Who rides' }))
    expect(screen.getByRole('searchbox', { name: 'Find a student by name' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take Dylan Reed off this route' })).toBeInTheDocument()
  })

  it('says when the bus has no seat left, from the server’s refusal', async () => {
    flags.putError = Object.assign(new Error('Request failed with status code 409'), { isAxiosError: true, code: 'ERR_BAD_REQUEST', response: { status: 409, data: { code: 'TRANSPORT_ROUTE_FULL', message: 'full' } } })
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Who rides' }))
    expect(screen.getByText('The bus has no seat left')).toBeInTheDocument()
    flags.putError = null
  })

  it('is not a teacher’s to open', () => {
    open('Teacher')
    expect(screen.getByText("Routes aren't yours to open")).toBeInTheDocument()
  })
})
