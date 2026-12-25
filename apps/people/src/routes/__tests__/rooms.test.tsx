import { render, screen } from '@testing-library/react'
import type * as AbacModule from '@edforge/abac'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import RoomsRoute from '../residence/rooms'

const state = vi.hoisted(() => ({
  personas: ['admin'] as string[],
  admin: true,
  staffId: 'st-head' as string,
  headTakes: false,
}))

const bed = (n: string, studentId?: string) => (studentId ? { bed: n, studentId, studentName: 'Katherine Miller', residencyId: `res-${n}` } : { bed: n })
const ready = <T,>(data: T) => ({ state: 'ready', data, refetch: vi.fn() })

vi.mock('@edforge/abac', async (actual) => ({
  ...(await actual<typeof AbacModule>()),
  useIsTenantAdmin: () => state.admin,
  usePersonas: () => state.personas,
  isSampleCapture: () => false,
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useOwnAccount: () => ready({ staffId: state.staffId }),
  useResidences: () => ready([{ residenceId: 'r1', name: 'Girls’ residence', isActive: true, wardenStaffIds: ['st-head'] }]),
  useResidenceRooms: () =>
    ready({ rooms: [{ roomId: 'g12', name: 'G-12', floor: '1', status: 'available', suits: { gender: 'female', gradeLevels: ['8', '9'] }, beds: [bed('1', 's1'), bed('2')] }] }),
  useResidencies: () => ready([]),
  useStudentList: () => ({ state: 'ready', rows: [], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  useStaffList: () => ({ state: 'ready', rows: [] }),
  useGiveBed: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('../residence/useHeadTakes', () => ({ useHeadTakes: () => state.headTakes }))
vi.mock('../residence/HostelFeeLine', () => ({ HostelFeeLine: () => null }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-10', useSchoolDate: () => ({ format: (d: string) => d }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))

describe('Rooms and beds: who sees what', () => {
  // The words are asserted, so they have to be the real ones.
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['admin'], admin: true, staffId: 'st-head', headTakes: false })
  })

  it('lets the organization admin give the free bed', () => {
    render(<RoomsRoute />)
    expect(screen.getAllByRole('button', { name: /give/i }).length).toBeGreaterThan(0)
    expect(screen.getByText('Katherine')).toBeInTheDocument()
  })

  // The server admits the administration only when a stay is started.
  it('offers a residence head who is nothing else no Give a bed', () => {
    Object.assign(state, { personas: ['teacher', 'warden'], admin: false })
    render(<RoomsRoute />)
    expect(screen.getByText('Katherine')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /give a bed/i })).not.toBeInTheDocument()
  })

  it('lets the residence head give beds once the school has that switched on', () => {
    Object.assign(state, { personas: ['teacher', 'warden'], admin: false, headTakes: true })
    render(<RoomsRoute />)
    expect(screen.getAllByRole('button', { name: /give/i }).length).toBeGreaterThan(0)
  })

  it('lets a principal who is also the residence head give beds', () => {
    Object.assign(state, { personas: ['principal', 'warden'], admin: false })
    render(<RoomsRoute />)
    expect(screen.getAllByRole('button', { name: /give/i }).length).toBeGreaterThan(0)
  })

  it('shows the principal the plan and no Give a bed', () => {
    Object.assign(state, { personas: ['principal'], admin: false, staffId: 'st-other' })
    render(<RoomsRoute />)
    expect(screen.getByText('Katherine')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /give/i })).not.toBeInTheDocument()
  })

  it.each(['teacher', 'parent', 'student', 'accountant', 'nurse'])('gives a %s nothing about who sleeps where', (persona) => {
    Object.assign(state, { personas: [persona], admin: false, staffId: 'st-other' })
    render(<RoomsRoute />)
    expect(screen.queryByText('Katherine')).not.toBeInTheDocument()
    expect(screen.queryByText('G-12')).not.toBeInTheDocument()
  })

  it('draws no common room the school has not told it about', () => {
    render(<RoomsRoute />)
    expect(screen.queryByText('Study room')).not.toBeInTheDocument()
    expect(screen.queryByText('Restroom')).not.toBeInTheDocument()
  })
})
