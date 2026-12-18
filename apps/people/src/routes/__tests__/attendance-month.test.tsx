/**
 * People › Attendance › This month (P12): the month of every person as a strip
 * of school days on the shared DataTable, read from the range read of saved
 * days and the month's approved leave. Only leaders who keep staff attendance
 * see it; a school with it off is told so.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type * as Ui from '@edforge/ui'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'

const SCHOOL = 'school-hill'
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const roles = vi.hoisted(() => ({ lead: true, admin: true }))
const net = vi.hoisted(() => ({ online: true }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/people${o.to}` }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => roles.admin, useIsSchoolLead: () => roles.lead, usePermission: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<typeof Ui>()), useOnlineStatus: () => net.online }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))

import AttendancePage from '../attendance'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01',
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01', ...over,
})

const entry = (staffId: string, status: string, over: Record<string, unknown> = {}) => ({ staffId, status, ...over })
const saved = (date: string, entries: unknown[]) => ({ schoolId: SCHOOL, date, entries, markedBy: 'u1', markedAt: `${date}T03:00:00Z`, version: 1 })

let attendanceOn = true
let days: unknown[] = []

function renderUi() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><AttendancePage /></QueryClientProvider>)
}
const row = (name: RegExp) => screen.getAllByRole('row').find((r) => name.test(r.textContent ?? ''))!
const strip = (name: RegExp) => within(row(name)).getByRole('img')
const bars = (name: RegExp) => Array.from(strip(name).querySelectorAll('i'))
const bar = (name: RegExp, date: string) => bars(name).find((b) => b.getAttribute('title')?.startsWith(date))!

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setDesktop()
  vi.clearAllMocks()
  route.search = { mode: 'month' }
  roles.lead = true
  roles.admin = true
  net.online = true
  attendanceOn = true
  // Dipak: late on three days; Prakash: absent once; Manisha: on leave 9–10 (approved); Sunita: always in.
  days = [
    saved('2026-11-02', [entry('dipak', 'late', { checkIn: '09:20' }), entry('prakash', 'present'), entry('manisha', 'present'), entry('sunita', 'present')]),
    saved('2026-11-03', [entry('dipak', 'late', { checkIn: '09:35' }), entry('prakash', 'absent', { note: 'Phoned in unwell' }), entry('manisha', 'present'), entry('sunita', 'present')]),
    saved('2026-11-04', [entry('dipak', 'late', { checkIn: '09:10' }), entry('prakash', 'present'), entry('manisha', 'present'), entry('sunita', 'present')]),
  ]
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: [person('dipak'), person('prakash'), person('manisha'), person('sunita', { departmentId: 'd', departmentName: 'Arts' })], hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: attendanceOn } }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: attendanceOn, days }
    if (url === `/schools/${SCHOOL}/leave`) return { items: [{ leaveId: 'l1', staffId: 'manisha', staffName: 'manisha Rai', leaveType: 'personal', startDate: '2026-11-09', endDate: '2026-11-10', durationType: 'full_day', totalDays: 2, status: 'approved' }], truncated: false }
    if (url === '/academics/attendance/school-calendar') return { days: [{ date: '2026-11-11', isInstructionalDay: false, reason: 'holiday', name: 'Holiday' }] }
    return { items: [] }
  })
})

afterEach(() => {
  cleanup()
  resetViewport()
})

describe('People › Attendance › This month', () => {
  it('reads Person · the month · Late · Absent · Leave, one strip per person, worst first', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.trim()).filter(Boolean)).toEqual(['Person', 'November', 'Late', 'Absent', 'Leave'])
    const names = screen.getAllByRole('row').slice(1).map((r) => r.textContent ?? '')
    expect(names[0]).toMatch(/prakash Rai/)
    expect(names[1]).toMatch(/dipak Rai/)
    expect(bars(/sunita Rai/)).toHaveLength(30)
    expect(strip(/dipak Rai/)).toHaveAccessibleName('dipak Rai: 3 in, 3 late, 0 absent, 0 on leave')
  })

  it('marks late and absent days with their time and note, and only those carry the word in the row', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    expect(bar(/dipak Rai/, '2026-11-02')).toHaveAttribute('title', '2026-11-02: late, came at 9:20 AM')
    expect(bar(/prakash Rai/, '2026-11-03')).toHaveAttribute('title', '2026-11-03: absent, Phoned in unwell')
    expect(within(row(/dipak Rai/)).getByText('3 late')).toBeInTheDocument()
    expect(within(row(/prakash Rai/)).getByText('1 absent')).toBeInTheDocument()
    expect(within(row(/sunita Rai/)).queryByText(/late|absent/)).toBeNull()
  })

  it('marks the weekly day off and a holiday as closed, and a day nobody saved as not marked', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    expect(bar(/sunita Rai/, '2026-11-07')).toHaveAttribute('title', '2026-11-07: school closed')
    await vi.waitFor(() => expect(bar(/sunita Rai/, '2026-11-11')).toHaveAttribute('title', '2026-11-11: school closed'))
    expect(bar(/sunita Rai/, '2026-11-05')).toHaveAttribute('title', '2026-11-05: not marked')
  })

  it('marks approved leave days with their type, even on days no register was saved', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    expect(bar(/manisha Rai/, '2026-11-09')).toHaveAttribute('title', '2026-11-09: on Casual leave')
    expect(within(row(/manisha Rai/)).getByText('2')).toBeInTheDocument()
  })

  it('has the presets Late 3 or more and Absent, from the month', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    expect(screen.getByRole('button', { name: /^Everyone\s*4$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Late 3 or more\s*1$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Absent\s*1$/ })).toBeInTheDocument()
  })

  it('opens a quick look with each late day and its time, each absence with its note', async () => {
    renderUi()
    await screen.findByText('prakash Rai')
    fireEvent.click(row(/dipak Rai/))
    expect(route.navigate).toHaveBeenCalled()
    route.search = { mode: 'month', sel: 'dipak' }
    cleanup()
    renderUi()
    const look = await screen.findByRole('complementary')
    expect(await within(look).findByText('2026-11-02, 9:20 AM')).toBeInTheDocument()
    expect(within(look).getByText('2026-11-04, 9:10 AM')).toBeInTheDocument()
    expect(within(look).getByText('3 of 25 school days')).toBeInTheDocument()
  })

  it('says nothing was marked yet when no day is saved this month', async () => {
    days = []
    renderUi()
    expect(await screen.findByText('Nothing marked yet this month')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
  })

  it('says so when the month cannot be read, with Try again', async () => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/staff-attendance`) throw new Error('down')
      return base(url, ...rest)
    })
    renderUi()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the staff list")
  })

  it('draws the offline line when offline', async () => {
    net.online = false
    renderUi()
    await screen.findByText('prakash Rai')
    expect(screen.getByText(/As of .* · offline/)).toBeInTheDocument()
  })

  it('is for leaders only: anyone else is told they cannot open it, and nothing is read', async () => {
    roles.lead = false
    renderUi()
    expect(await screen.findByText("You can't open staff attendance")).toBeInTheDocument()
    expect(api.apiGet.mock.calls.some(([u]) => u === `/schools/${SCHOOL}/staff-attendance`)).toBe(false)
  })

  it('says staff attendance is off, and reads no attendance, when the school has it off', async () => {
    attendanceOn = false
    renderUi()
    expect(await screen.findByText('Staff attendance is off')).toBeInTheDocument()
    expect(api.apiGet.mock.calls.some(([u]) => u === `/schools/${SCHOOL}/staff-attendance`)).toBe(false)
  })

  it('on a phone reads "21 in · 4 late" and the worst mark, with no grid', async () => {
    setPhone()
    renderUi()
    await screen.findByText('prakash Rai')
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.getByText('2 in · 1 absent')).toBeInTheDocument()
    expect(screen.getByText('3 in · 3 late')).toBeInTheDocument()
    expect(screen.getAllByText('Absent')).toHaveLength(2) // the preset and the worst mark
    expect(screen.getByText('Often late')).toBeInTheDocument()
  })
})
