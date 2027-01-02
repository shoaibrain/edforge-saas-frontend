/**
 * Gate times (screen pending-devices-punches): who tapped in when, read only.
 * Staff are drawn late only where the day's attendance record says so, and a
 * staff tap never marks attendance.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop } from '../../../../../test-utils/phone'

const SCHOOL = 'school-ridge'
const TODAY = '2027-02-10'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const lead = vi.hoisted(() => ({ is: true }))
const devices = vi.hoisted(() => ({ on: true }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/api-client/features', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useFeature: () => true,
  useFeatureSwitches: () => ({ isOn: () => devices.on, status: 'ready' }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true, useIsSchoolLead: () => lead.is, usePermission: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v }),
}))

import AttendancePage from '../attendance'

const person = (id: string, first: string, last: string) => ({
  staffId: id, staffUniqueId: id, firstName: first, lastSurname: last, email: `${id}@example.org`,
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01',
})
const STAFF = [person('s1', 'Ada', 'Cole'), person('s2', 'Ben', 'Ortiz'), person('s3', 'Cora', 'Page')]
const LEAVE = [{ leaveId: 'l1', staffId: 's3', schoolId: SCHOOL, status: 'approved', leaveType: 'sick', startDate: TODAY, endDate: TODAY, totalDays: 1, durationType: 'full_day' }]
let punches: Array<{ personId: string; firstIn?: string; lastOut?: string }>
let marks: Array<{ staffId: string; status: string; checkIn?: string }>
let startTime: string

function renderUi() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><AttendancePage /></QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1280 })
  route.search = { view: 'gate' }
  lead.is = true
  devices.on = true
  punches = [{ personId: 's2', firstIn: '09:20' }, { personId: 's1', firstIn: '08:02', lastOut: '10:20' }]
  marks = []
  startTime = '09:00'
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/academics/devices/punches') return { items: punches }
    if (url === '/staff') return { items: STAFF, hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [1, 2, 3, 4, 5], startTime, features: { staffAttendance: true } }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: true, days: marks.length ? [{ schoolId: SCHOOL, date: TODAY, entries: marks, markedBy: 'u', markedAt: '', version: 1 }] : [] }
    if (url === `/schools/${SCHOOL}/leave`) return { items: LEAVE, truncated: false }
    return { items: [] }
  })
})

afterEach(() => resetViewport())

describe('Gate times', () => {
  it('lists first in and last out in time order, names who did not tap and why, and writes nothing', async () => {
    renderUi()
    expect(await screen.findByText('2 of 3 staff tapped in this morning.')).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'Tapped in · 2' })).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/Ada Cole.*8:02 AM.*10:20 AM/), expect.stringMatching(/Ben Ortiz.*9:20 AM.*No out yet/)])
    expect(within(screen.getByRole('region', { name: 'No tap · 1' })).getByRole('listitem')).toHaveTextContent('Cora PageOn leave · sick')
    // A tap after the school's start makes nobody on the staff late: only the attendance record does.
    expect(document.querySelector('[data-late]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Mark staff attendance' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/attendance', search: {} })
    expect(api.apiPut).not.toHaveBeenCalled()
  })

  it('draws late whoever the attendance record says, against the school day start', async () => {
    marks = [{ staffId: 's2', status: 'late', checkIn: '09:20' }]
    renderUi()
    expect(await screen.findByText('2 of 3 staff tapped in this morning. Ben Ortiz came at 9:20 AM, after the 9:00 start.')).toBeInTheDocument()
    expect(document.querySelector('[data-late]')).not.toBeNull()
    expect(screen.getByText('Staff start 9:00 AM')).toBeInTheDocument()
    expect(screen.getByText('After the start time')).toBeInTheDocument()
  })

  it('does not say a tap was after a start it came before', async () => {
    marks = [{ staffId: 's2', status: 'late', checkIn: '09:20' }]
    startTime = '09:30'
    renderUi()
    expect(await screen.findByText('2 of 3 staff tapped in this morning.')).toBeInTheDocument()
    expect(document.querySelector('[data-late]')).not.toBeNull()
    expect(screen.getByText('Marked late')).toBeInTheDocument()
    expect(screen.queryByText('After the start time')).not.toBeInTheDocument()
  })

  it('says no reader has sent a tap, not that everyone is missing', async () => {
    punches = []
    renderUi()
    expect(await screen.findByText('No gate reader has sent a tap yet')).toBeInTheDocument()
    expect(screen.queryByText('No tap today')).not.toBeInTheDocument()
  })

  it('says who cannot see them when the server refuses, not that the connection failed', async () => {
    const served = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string) => {
      if (url === '/academics/devices/punches') throw Object.assign(new Error('Request failed with status code 403'), { isAxiosError: true, response: { status: 403, data: { code: 'FORBIDDEN' } } })
      return served(url)
    })
    renderUi()
    expect(await screen.findByText(/can.t see these gate times/i)).toBeInTheDocument()
    expect(screen.queryByText(/check your connection/i)).not.toBeInTheDocument()
  })

  it('asks for nothing when the school does not use gate readers', async () => {
    devices.on = false
    renderUi()
    expect(await screen.findByText('This school doesn’t use gate readers')).toBeInTheDocument()
    expect(api.apiGet.mock.calls.map(([url]) => url)).not.toContain('/academics/devices/punches')
  })

  it('is for school leads only', () => {
    lead.is = false
    renderUi()
    expect(screen.getByText('Gate times are for school leaders')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalledWith('/academics/devices/punches', expect.anything())
  })
})
