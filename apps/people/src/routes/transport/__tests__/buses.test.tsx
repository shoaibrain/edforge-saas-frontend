/** Buses: the list, one bus as a card, adding and retiring by the office; leaders only read. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { AsPersona } from '../../../__tests__/as-persona'

const m = vi.hoisted(() => ({ search: {} as { bus?: string }, navigate: vi.fn(), create: vi.fn(), update: vi.fn(), live: 'ready', papers: 'ready', add: vi.fn() }))
const PAPERS = vi.hoisted(() => ({
  refetch: () => {},
  items: [
    { documentId: 'd1', documentType: 'vehicle_registration', expiresOn: '2028-08-31', status: 'ready', uploadedAt: '2026-01-01' },
    { documentId: 'd2', documentType: 'vehicle_inspection', expiresOn: '2027-02-16', status: 'ready', uploadedAt: '2026-02-01' },
  ],
}))
vi.mock('../../../components/care-transport/GoHome', () => ({ GoHome: () => <p>went to /home</p> }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => '2027-02-10',
  useSchoolDate: () => ({ format: (d: string) => d }),
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useStaffList: () => ({ rows: [] }),
  useBuses: () => ({ state: 'ready', data: { items: [{ vehicleId: 'v2', label: 'Bus 2', registrationNumber: 'SBX 4417', seats: 32, isActive: true, version: 3 }] }, refetch: vi.fn() }),
  useRoutes: () => ({ data: { items: [{ routeId: 'r2', name: 'Mill Creek', vehicleId: 'v2', isActive: true, stops: [] }] } }),
  useLiveTrips: () => ({ state: m.live, data: m.live === 'ready' ? { items: [] } : undefined }),
  useCreateBus: () => ({ mutateAsync: m.create, isError: false, isPending: false }),
  useUpdateBus: () => ({ mutateAsync: m.update, isError: false, isPending: false }),
  useSchoolDocuments: () => ({ state: m.papers, data: m.papers === 'ready' ? PAPERS : undefined, refetch: PAPERS.refetch }),
  useAddSchoolDocument: () => ({ mutateAsync: m.add, isError: false, isPending: false }),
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
  m.papers = 'ready'
  m.add.mockReset().mockResolvedValue({})
  m.navigate.mockReset()
  m.create.mockReset().mockResolvedValue({})
  m.update.mockReset().mockResolvedValue({})
})

describe('Buses', () => {
  it('says which paper runs out and opens the bus', async () => {
    open()
    expect(screen.getByRole('heading', { name: 'Bus 2’s state inspection runs out in 6 days.' })).toBeInTheDocument()
    expect(screen.getByText('32 seats · Mill Creek route')).toBeInTheDocument()
    expect(screen.getByText('6 days, 2027-02-16')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Insurance/ })).toHaveTextContent('Add a photo')
    await userEvent.click(screen.getByRole('button', { name: 'Open Bus 2' }))
    expect(m.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { bus: 'v2' } }))
  })

  it('sends the trail for one bus, and takes it back on the way out', () => {
    const sent: unknown[] = []
    const hear = (e: Event) => sent.push((e as CustomEvent).detail)
    window.addEventListener('edforge:trail', hear)
    m.search = { bus: 'v2' }
    open().unmount()
    window.removeEventListener('edforge:trail', hear)
    expect(sent).toEqual([{ path: '/people/transport/buses', items: [{ label: 'Buses', path: '/people/transport/buses' }, { label: 'Bus 2' }] }, {}])
  })

  it('draws no papers for a school without them', () => {
    m.papers = 'off'
    open()
    expect(screen.queryByText('Insurance')).toBeNull()
    expect(screen.queryByText('All in date')).toBeNull()
  })

  it('adds a paper with its end date', async () => {
    open()
    await userEvent.click(screen.getByRole('button', { name: /Insurance/ }))
    const file = new File(['x'], 'insurance.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Photo or file of the paper'), file)
    await userEvent.type(screen.getByLabelText('Good until'), '2027-05-21')
    await userEvent.click(screen.getByRole('button', { name: 'Add the paper' }))
    expect(m.add).toHaveBeenCalledWith({ file, details: { documentType: 'vehicle_insurance', expiresOn: '2027-05-21' } })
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
    expect(screen.getAllByText('Can’t tell right now whether this bus is out')).toHaveLength(2)
  })

  it('retires a bus only after asking', async () => {
    m.search = { bus: 'v2' }
    open()
    await userEvent.click(screen.getByRole('button', { name: 'More for Bus 2' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Retire bus' }))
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
