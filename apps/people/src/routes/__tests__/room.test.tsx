import type * as AbacModule from '@edforge/abac'
import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import RoomView from '../residence/room'

const state = vi.hoisted(() => ({ personas: ['admin'] as string[], admin: true, staffId: 'st-head' as string }))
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
    ready({ rooms: [{ roomId: 'g12', name: 'G-12', status: 'available', suits: { gender: 'female', gradeLevels: ['8', '9', '10'] }, beds: [{ bed: '1', studentId: 's1', studentName: 'Katherine Miller', residencyId: 'x' }, { bed: '2' }] }] }),
  useResidencies: () => ready([]),
  useStudentList: () => ({ state: 'ready', rows: [], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  useStaffList: () => ({ state: 'ready', rows: [] }),
  useNightAttendance: () => ready({ residents: [{ studentId: 's1', mark: 'present' }] }),
  usePasses: () => ready([]),
  useGiveBed: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('../residence/useHeadTakes', () => ({ useHeadTakes: () => false }))
vi.mock('../residence/HostelFeeLine', () => ({ HostelFeeLine: () => null }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-10', useSchoolSettings: () => undefined, useSchoolDate: () => ({ format: (d: string) => d }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

describe('A room: who sees what', () => {
  // The words are asserted, so they have to be the real ones.
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['admin'], admin: true, staffId: 'st-head' })
  })

  it('shows the admin the sleepers, last night and the free bed to give', () => {
    render(<RoomView residenceId="r1" roomId="g12" />)
    expect(screen.getByText('Katherine Miller')).toBeInTheDocument()
    expect(screen.getByText('1 student was in last night')).toBeInTheDocument()
    expect(screen.getByText('Bed 2 is free')).toBeInTheDocument()
  })

  it('shows the principal the room with no bed to give', () => {
    Object.assign(state, { personas: ['principal'], admin: false, staffId: 'st-other' })
    render(<RoomView residenceId="r1" roomId="g12" />)
    expect(screen.getByText('Katherine Miller')).toBeInTheDocument()
    expect(screen.queryByText('Bed 2 is free')).not.toBeInTheDocument()
    expect(screen.getByText('Free tonight')).toBeInTheDocument()
  })

  it.each(['vice-principal', 'teacher', 'parent', 'student', 'nurse'])('gives a %s nothing about who sleeps here', (persona) => {
    Object.assign(state, { personas: [persona], admin: false, staffId: 'st-other' })
    render(<RoomView residenceId="r1" roomId="g12" />)
    expect(screen.queryByText('Katherine Miller')).not.toBeInTheDocument()
  })

  it('says nothing the school has not told it', () => {
    render(<RoomView residenceId="r1" roomId="g12" />)
    expect(screen.queryByText('Repairs')).not.toBeInTheDocument()
    expect(screen.queryByText(/are waiting/)).not.toBeInTheDocument()
  })
})
