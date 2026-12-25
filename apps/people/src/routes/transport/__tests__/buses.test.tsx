/** Buses: the list, one bus as a card, adding and retiring by the office; leaders only read. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const m = vi.hoisted(() => ({ search: {} as { bus?: string }, navigate: vi.fn(), create: vi.fn(), update: vi.fn(), live: 'ready' }))
vi.mock('@edforge/api-client/hooks', () => ({
  useBuses: () => ({ state: 'ready', data: { items: [{ vehicleId: 'v2', label: 'Bus 2', registrationNumber: 'SBX 4417', seats: 32, isActive: true, version: 3 }] }, refetch: vi.fn() }),
  useRoutes: () => ({ data: { items: [{ routeId: 'r2', name: 'Mill Creek', vehicleId: 'v2', isActive: true, stops: [] }] } }),
  useLiveTrips: () => ({ state: m.live, data: m.live === 'ready' ? { items: [] } : undefined }),
  useCreateBus: () => ({ mutateAsync: m.create, isError: false, isPending: false }),
  useUpdateBus: () => ({ mutateAsync: m.update, isError: false, isPending: false }),
}))
vi.mock('../../../hooks/useStaff', () => ({ useStaffDetail: () => ({ data: undefined }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-hill' }))
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  Navigate: () => null,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => m.navigate,
  useSearch: () => m.search,
}))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready' }) }))

import BusesRoute from '../buses'

const open = (persona: 'TenantAdmin' | 'Principal' | 'Teacher' = 'TenantAdmin') =>
  render(
    <AsPersona persona={persona} schoolId="school-hill">
      <BusesRoute />
    </AsPersona>,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  m.search = {}
  m.live = 'ready'
  m.navigate.mockReset()
  m.create.mockReset().mockResolvedValue({})
  m.update.mockReset().mockResolvedValue({})
})

describe('Buses', () => {
  it('lists each bus and opens its card', async () => {
    open()
    expect(screen.getByText('32 seats · Mill Creek')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Bus 2/ }))
    expect(m.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { bus: 'v2' } }))
  })

  it('adds a bus', async () => {
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Add a bus' }))
    await userEvent.type(screen.getByLabelText('Name, as painted on the bus'), 'Bus 4')
    await userEvent.type(screen.getByLabelText('Plate'), 'SBX 9')
    await userEvent.type(screen.getByLabelText('Seats'), '40')
    await userEvent.click(screen.getByRole('button', { name: 'Add bus' }))
    expect(m.create).toHaveBeenCalledWith({ label: 'Bus 4', registrationNumber: 'SBX 9', seats: 40 })
  })

  it('does not say a bus is in when the live read failed', () => {
    m.search = { bus: 'v2' }
    m.live = 'failed'
    open()
    expect(screen.getByText('Can’t tell right now whether this bus is out')).toBeInTheDocument()
  })

  it('retires a bus only after asking', async () => {
    m.search = { bus: 'v2' }
    open()
    await userEvent.click(screen.getByRole('button', { name: 'Retire bus' }))
    expect(m.update).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Retire Bus 2' }))
    expect(m.update).toHaveBeenCalledWith({ isActive: false, version: 3 })
  })

  it('gives leaders no jobs, and teachers nothing', () => {
    const view = open('Principal')
    expect(screen.queryByRole('button', { name: 'Add a bus' })).toBeNull()
    view.unmount()
    open('Teacher')
    expect(screen.getByText("Buses aren't yours to open")).toBeInTheDocument()
  })
})
