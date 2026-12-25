import type * as AbacModule from '@edforge/abac'
import type * as UiModule from '@edforge/ui'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import GiveBedView from '../residence/give'

const state = vi.hoisted(() => ({ personas: ['warden'] as string[], admin: false, staffId: 'st-head' as string, saved: [] as unknown[] }))
const ready = <T,>(data: T) => ({ state: 'ready', data, refetch: vi.fn() })
const students = [{ studentId: 's9', firstName: 'Scarlett', lastName: 'Lopez', currentGradeLevel: '9', gender: 'female' }]
const room = (roomId: string, name: string, grades: string[]) => ({ roomId, name, status: 'available', suits: { gender: 'female', gradeLevels: grades }, beds: [{ bed: '4' }] })

vi.mock('@edforge/abac', async (actual) => ({
  ...(await actual<typeof AbacModule>()),
  useIsTenantAdmin: () => state.admin,
  usePersonas: () => state.personas,
  isSampleCapture: () => false,
}))
vi.mock('@edforge/ui', async (actual) => ({ ...(await actual<typeof UiModule>()), useTaskFrame: () => false }))
vi.mock('@edforge/api-client/hooks', () => ({
  useOwnAccount: () => ready({ staffId: state.staffId }),
  useResidences: () => ready([{ residenceId: 'r1', name: 'Girls’ residence', isActive: true, wardenStaffIds: ['st-head'] }]),
  useResidenceRooms: () => ready({ rooms: [room('g22', 'G-22', ['11']), room('g12', 'G-12', ['8', '9'])] }),
  useStudentList: () => ({ state: 'ready', rows: students, hasMore: false, loadingMore: false, loadMore: vi.fn() }),
  useStaffList: () => ({ state: 'ready', rows: [] }),
  useGiveBed: () => ({ mutateAsync: (body: unknown) => Promise.resolve((state.saved.push(body), {})), isPending: false }),
}))
vi.mock('../residence/useHeadTakes', () => ({ useHeadTakes: () => false }))
vi.mock('../residence/HostelFeeLine', () => ({ HostelFeeLine: () => null }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-10' }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

describe('Give a bed', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(state, { personas: ['admin'], admin: true, staffId: 'st-head', saved: [] })
  })

  it('offers the room that suits the grade first and names the result on the button', async () => {
    render(<GiveBedView studentId="s9" />)
    fireEvent.click(screen.getByRole('button', { name: 'Give Scarlett bed 4 in G-12' }))
    await waitFor(() => expect(state.saved).toEqual([{ residenceId: 'r1', roomId: 'g12', bed: '4', studentId: 's9', startDate: '2027-02-10' }]))
  })

  it('claims no fee and no message the school has not been told about', () => {
    render(<GiveBedView studentId="s9" />)
    expect(screen.queryByText('Residence fee starts in Finance')).not.toBeInTheDocument()
    expect(screen.queryByText('The family is told')).not.toBeInTheDocument()
    expect(screen.getByText('Joins tonight’s attendance')).toBeInTheDocument()
  })

  it.each(['principal', 'vice-principal', 'teacher', 'parent', 'student'])('refuses a %s', (persona) => {
    Object.assign(state, { personas: [persona], staffId: 'st-other' })
    render(<GiveBedView studentId="s9" />)
    expect(screen.getByText('You cannot give beds')).toBeInTheDocument()
    expect(screen.queryByText(/Scarlett/)).not.toBeInTheDocument()
  })

  // The server takes a new stay from the administration only.
  it('refuses a residence head who is nothing else', () => {
    Object.assign(state, { personas: ['teacher', 'warden'], admin: false })
    render(<GiveBedView studentId="s9" />)
    expect(screen.queryByRole('button', { name: /give .* bed/i })).not.toBeInTheDocument()
  })
})
