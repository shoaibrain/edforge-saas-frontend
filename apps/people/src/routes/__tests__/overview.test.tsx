import type * as AbacModule from '@edforge/abac'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import ResidenceOverview from '../residence/overview'

const state = vi.hoisted(() => ({ personas: ['warden'] as string[], admin: false, staffId: 'st-head', version: 1, gone: [] as string[] }))
const ready = <T,>(data: T) => ({ state: 'ready', data, refetch: vi.fn() })

vi.mock('@edforge/abac', async (actual) => ({
  ...(await actual<typeof AbacModule>()),
  useIsTenantAdmin: () => state.admin,
  usePersonas: () => state.personas,
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useOwnAccount: () => ready({ staffId: state.staffId }),
  useResidences: () => ready([{ residenceId: 'r1', name: 'Girls’ residence', isActive: true, wardenStaffIds: ['st-head'] }]),
  useNightAttendance: () => ready({ version: state.version, residents: [{ studentId: 's1', roomId: 'a', bed: '1', ...(state.version > 0 && { mark: 'present' }) }] }),
  useResidenceRooms: () => ready({ rooms: [{ roomId: 'a', name: 'G-1', capacity: 2, beds: [{ bed: '1', studentId: 's1' }, { bed: '2' }] }] }),
  useResidencies: () => ready([]),
  useStaffList: () => ({ rows: [{ staffId: 'st-head', firstName: 'Diane', lastSurname: 'Sherman' }] }),
  useStudentList: () => ({ state: 'ready', rows: [], hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  usePasses: () => ready([{ leaveId: 'p1', residenceId: 'r1', studentId: 's9', studentName: 'Summer Porter', status: 'out', destination: 'Home', expectedOut: '2027-02-10T10:00:00Z', expectedReturn: '2027-02-11T17:00:00Z' }]),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => (to: { href: string }) => state.gone.push(to.href) }))
vi.mock('../residence/useHeadTakes', () => ({ useHeadTakes: () => false }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolSettings: () => ({ timezone: 'UTC' }), useSchoolToday: () => '2027-02-10' }))

describe('Residence overview', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['warden'], admin: false, staffId: 'st-head', version: 1, gone: [] })
  })

  it('says everyone is accounted for once night attendance is saved', () => {
    render(<ResidenceOverview />)
    expect(screen.getByRole('heading', { name: 'Every student is accounted for tonight.' })).toBeInTheDocument()
    expect(screen.getByText(/Diane Sherman · 1 in/)).toBeInTheDocument()
  })

  it('names the residence heads without saying who is on duty, and draws nothing no read answers', () => {
    render(<ResidenceOverview />)
    expect(screen.getByRole('heading', { name: 'Residence heads' })).toBeInTheDocument()
    expect(screen.queryByText(/on duty|parents asked/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/health room/)).not.toBeInTheDocument()
    expect(screen.queryByText('Homework club')).not.toBeInTheDocument()
    expect(screen.queryByText(/incident|Duty for the week|Now 8:10|after-school/)).not.toBeInTheDocument()
  })

  it('opens night attendance from a residence still to take, for its head', () => {
    state.version = 0
    render(<ResidenceOverview />)
    expect(screen.getByRole('heading', { name: /still to take: Girls’ residence/ })).toBeInTheDocument()
    fireEvent.click(screen.getAllByText('Girls’ residence')[0]!)
    expect(state.gone).toEqual(['/people/residence/night-attendance?residence=r1'])
  })

  it('offers a residence head who is nothing else no Give a bed', () => {
    render(<ResidenceOverview />)
    expect(screen.queryByRole('button', { name: 'Give a bed' })).not.toBeInTheDocument()
  })

  it('lets the principal read, with no job and no attendance to open', () => {
    Object.assign(state, { personas: ['principal'], staffId: 'st-other', version: 0 })
    render(<ResidenceOverview />)
    expect(screen.queryByRole('button', { name: 'Give a bed' })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByText('Girls’ residence')[0]!)
    expect(state.gone).toEqual(['/people/residence/rooms?residence=r1'])
  })

  it.each(['teacher', 'parent', 'student', 'nurse', 'accountant'])('gives a %s nothing about where students are', (persona) => {
    Object.assign(state, { personas: [persona], staffId: 'st-other' })
    render(<ResidenceOverview />)
    expect(screen.queryByText('Girls’ residence')).not.toBeInTheDocument()
    expect(screen.queryByText(/Summer Porter/)).not.toBeInTheDocument()
  })
})
