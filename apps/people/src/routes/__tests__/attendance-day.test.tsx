/**
 * People › Attendance in the v2 frame: the day's roll by faces
 * (screen people-attendance-staff-attendance-day). Everyone is in unless the
 * leader says otherwise; a Save sends the whole day over what the server
 * holds, offline it waits on the device, and a saved day has no save bar.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { discardSave, queuedSaves } from '@edforge/api-client/save-queue'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'

const SCHOOL = 'school-ridge'
const TODAY = '2027-02-10'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const lead = vi.hoisted(() => ({ is: true }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useRouter: () => ({ buildLocation: (to: { to: string }) => ({ publicHref: to.to }) }),
}))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeature: () => true }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true, useIsSchoolLead: () => lead.is, usePermission: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolSettings: () => ({ timezone: 'UTC' }),
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))

import AttendancePage from '../attendance'

const person = (id: string, first: string, last: string, userId?: string) => ({
  staffId: id, staffUniqueId: id, firstName: first, lastSurname: last, email: `${id}@example.org`, userId,
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01',
})
const STAFF = [person('s1', 'Ada', 'Cole', 'u1'), person('s2', 'Ben', 'Ortiz'), person('s3', 'Cora', 'Page'), person('s4', 'Dev', 'Shah')]
const LEAVE = [{ leaveId: 'l1', staffId: 's4', schoolId: SCHOOL, status: 'approved', leaveType: 'sick', startDate: TODAY, endDate: '2027-02-12', totalDays: 3, durationType: 'full_day' }]

type Entry = { staffId: string; status: string; checkIn?: string }
let day: { entries: Entry[]; version: number } | null
let calendarDays: Array<Record<string, unknown>>
let attendanceOn: boolean
const puts = () => api.apiPut.mock.calls as Array<[string, { entries: Entry[]; expectedVersion?: number }]>
const stored = (entries: Entry[], version: number) => ({ schoolId: SCHOOL, date: TODAY, entries, markedBy: 'u1', markedByName: 'ada@example.org', markedAt: `${TODAY}T09:42:00Z`, version })

function online(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value })
  act(() => {
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
}

function renderUi() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><AttendancePage /></QueryClientProvider>)
}

const face = (name: string) => within(screen.getByRole('list', { name: 'Staff attendance' })).getByRole('button', { name: new RegExp(`^${name}`) })
const saveButton = () => screen.getByRole('button', { name: 'Save attendance' })
const noSaveButton = () => expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument()

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  for (const save of [...queuedSaves()]) discardSave(save.id)
  window.localStorage.clear()
  setDesktop({ width: 1280 })
  route.search = {}
  lead.is = true
  day = null
  calendarDays = []
  attendanceOn = true
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: STAFF, hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [1, 2, 3, 4, 5], features: { staffAttendance: attendanceOn } }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: true, days: day ? [stored(day.entries, day.version)] : [] }
    if (url === `/schools/${SCHOOL}/leave`) return { items: LEAVE, truncated: false }
    if (url === `/schools/${SCHOOL}/calendar-dates`) return { items: calendarDays }
    return { items: [] }
  })
  api.apiPut.mockImplementation(async (_url: string, body: { entries: Entry[] }) => {
    day = { entries: body.entries, version: (day?.version ?? 0) + 1 }
    return stored(day.entries, day.version)
  })
})

afterEach(() => {
  online(true)
  resetViewport()
})

describe('Staff attendance by faces', () => {
  it('starts everyone in, keeps approved leave off the roll in one line, and saves in one tap', async () => {
    renderUi()
    expect(await screen.findByText(`Wednesday, ${TODAY} · 4 staff`)).toBeInTheDocument()
    expect(screen.getByText('3 in · 0 absent · 0 late')).toBeInTheDocument()
    expect(screen.getByText('Everyone is in')).toBeInTheDocument()
    expect(screen.getByText('On leave, so not counted today: Dev Shah until Friday')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Staff attendance' })).getAllByRole('button')).toHaveLength(3)
    // The screen has no Faces or List switch and no hint line.
    expect(screen.queryByText('Everyone starts here. Tap whoever is missing.')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'List' })).not.toBeInTheDocument()
    await userEvent.click(saveButton())
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0]).toEqual([
      `/schools/${SCHOOL}/staff-attendance/${TODAY}`,
      {
        expectedVersion: 0,
        entries: [{ staffId: 's1', status: 'present' }, { staffId: 's2', status: 'present' }, { staffId: 's3', status: 'present' }, { staffId: 's4', status: 'on_leave' }],
      },
    ])
    expect(await screen.findByText('Saved. 3 in, 1 on leave.')).toBeInTheDocument()
    // A first save has nothing to go back to, and the saved day has no save bar.
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    await waitFor(noSaveButton)
    expect(screen.getByText('Saved at 9:42 AM by Ada Cole')).toBeInTheDocument()
  })

  it('a tap puts a face in Not here, and Came in records Late with the time', async () => {
    renderUi()
    await screen.findByText('3 in · 0 absent · 0 late')
    await userEvent.click(face('Ben'))
    expect(await screen.findByText('2 in · 1 absent · 0 late')).toBeInTheDocument()
    expect(screen.getByText('Everyone else is in')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Came in' }))
    expect(await screen.findByText('2 in · 0 absent · 1 late')).toBeInTheDocument()
    expect(screen.getByText(/^Late · came \d{1,2}:\d{2} [AP]M$/)).toBeInTheDocument()
    await userEvent.click(saveButton())
    await waitFor(() => expect(puts()).toHaveLength(1))
    const ben = puts()[0][1].entries.find((e) => e.staffId === 's2')!
    expect(ben.status).toBe('late')
    expect(ben.checkIn).toMatch(/^\d{2}:\d{2}$/)
  })

  it('a saved day has no save bar until a mark changes, and the save can be undone', async () => {
    day = { entries: [{ staffId: 's1', status: 'present', checkIn: '08:10' }, { staffId: 's2', status: 'late', checkIn: '09:20' }, { staffId: 's3', status: 'present' }, { staffId: 's4', status: 'on_leave' }], version: 3 }
    renderUi()
    expect(await screen.findByText('Saved at 9:42 AM by Ada Cole')).toBeInTheDocument()
    expect(screen.getByText('Late · came 9:20 AM')).toBeInTheDocument()
    noSaveButton()
    await userEvent.click(face('Cora'))
    expect(await screen.findByRole('button', { name: 'Save attendance' })).toBeInTheDocument()
    // Tapping back leaves nothing to save.
    await userEvent.click(face('Cora'))
    await waitFor(noSaveButton)
    await userEvent.click(face('Cora'))
    await userEvent.click(saveButton())
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0][1].expectedVersion).toBe(3)
    expect(puts()[0][1].entries).toEqual([
      { staffId: 's1', status: 'present', checkIn: '08:10' },
      { staffId: 's2', status: 'late', checkIn: '09:20' },
      { staffId: 's3', status: 'absent' },
      { staffId: 's4', status: 'on_leave' },
    ])
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts()[1][1]).toEqual({ expectedVersion: 4, entries: [{ staffId: 's1', status: 'present', checkIn: '08:10' }, { staffId: 's2', status: 'late', checkIn: '09:20' }, { staffId: 's3', status: 'present' }, { staffId: 's4', status: 'on_leave' }] })
  })

  it('keeps a mark someone else saved for a person this leader did not touch', async () => {
    renderUi()
    await screen.findByText('3 in · 0 absent · 0 late')
    await userEvent.click(face('Ben'))
    // Meanwhile another leader marks Ada late.
    day = { entries: [{ staffId: 's1', status: 'late', checkIn: '09:05' }], version: 1 }
    await userEvent.click(saveButton())
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0][1].expectedVersion).toBe(1)
    expect(puts()[0][1].entries.slice(0, 2)).toEqual([{ staffId: 's1', status: 'late', checkIn: '09:05' }, { staffId: 's2', status: 'absent' }])
  })

  it('a Mark in from the staff list alone is not a saved day', async () => {
    day = { entries: [{ staffId: 's1', status: 'present', checkIn: '08:30' }], version: 1 }
    renderUi()
    expect(await screen.findByRole('button', { name: 'Save attendance' })).toBeInTheDocument()
    expect(screen.getByText(`Wednesday, ${TODAY} · 4 staff`)).toBeInTheDocument()
  })

  it('offline, keeps the day on this device and sends it when the connection is back', async () => {
    renderUi()
    await screen.findByText('3 in · 0 absent · 0 late')
    online(false)
    expect(screen.getByText('Saves on this phone · sends when online')).toBeInTheDocument()
    await userEvent.click(face('Ben'))
    await userEvent.click(saveButton())
    expect(puts()).toHaveLength(0)
    expect(queuedSaves()).toHaveLength(1)
    await waitFor(noSaveButton)
    online(true)
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0][1].entries.find((e) => e.staffId === 's2')).toEqual({ staffId: 's2', status: 'absent' })
  })

  it('a refused save says so beside the button, keeps the marks, and tries again', async () => {
    api.apiPut.mockRejectedValueOnce(Object.assign(new Error('boom'), { status: 500 }))
    renderUi()
    await screen.findByText('3 in · 0 absent · 0 late')
    await userEvent.click(face('Ben'))
    await userEvent.click(saveButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save attendance. Your marks are kept.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts()[1][1].entries.find((e) => e.staffId === 's2')).toEqual({ staffId: 's2', status: 'absent' })
  })

  it('a day that has passed is read without Came in', async () => {
    route.search = { date: '2027-02-09' }
    renderUi()
    await screen.findByText('Tuesday, 2027-02-09 · 4 staff')
    // The leave starts today, so the day before has all four on the roll.
    await userEvent.click(face('Ben'))
    await screen.findByText('3 in · 1 absent · 0 late')
    expect(screen.queryByRole('button', { name: 'Came in' })).not.toBeInTheDocument()
  })

  it('a closed day says there is nothing to take and names the next school day', async () => {
    calendarDays = [{ date: TODAY, isHoliday: true }]
    renderUi()
    expect(await screen.findByText('No school today')).toBeInTheDocument()
    expect(screen.getByText(`Wednesday, ${TODAY} is a closed day, so there is no attendance to take. The next school day is Thursday, 2027-02-11.`)).toBeInTheDocument()
    noSaveButton()
  })

  const DAY_READS = [
    ['the day’s saved marks', `/schools/${SCHOOL}/staff-attendance`],
    ['the approved leave', `/schools/${SCHOOL}/leave`],
  ]

  it.each(DAY_READS)('offers no save while %s is still being read', async (_, slow) => {
    const ok = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation((url: string, params?: unknown) => (url === slow ? new Promise(() => {}) : ok(url, params)))
    renderUi()
    await waitFor(() => expect(api.apiGet.mock.calls.map(([u]) => u)).toEqual(expect.arrayContaining(['/staff', `/schools/${SCHOOL}/leave`, `/schools/${SCHOOL}/staff-attendance`])))
    await act(() => new Promise((done) => setTimeout(done, 50)))
    expect(screen.getByText('Loading staff attendance…')).toBeInTheDocument()
    noSaveButton()
  })

  it.each(DAY_READS)('offers no save when %s cannot be read, and draws the day after Try again', async (_, failing) => {
    const ok = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, params?: unknown) => {
      if (url === failing) throw Object.assign(new Error('down'), { status: 500 })
      return ok(url, params)
    })
    renderUi()
    expect(await screen.findByText("Couldn't load today’s attendance")).toBeInTheDocument()
    noSaveButton()
    api.apiGet.mockImplementation(ok)
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }))
    expect(await screen.findByText('3 in · 0 absent · 0 late')).toBeInTheDocument()
    expect(saveButton()).toBeInTheDocument()
    expect(api.apiPut).not.toHaveBeenCalled()
  })

  it('says it is off where the school has not turned it on', async () => {
    attendanceOn = false
    renderUi()
    expect(await screen.findByText('Staff attendance is off')).toBeInTheDocument()
    noSaveButton()
  })

  it('is only for the school’s leaders, who alone read the staff leave', async () => {
    lead.is = false
    renderUi()
    expect(screen.getByText(/kept by the school's admins, principal and vice principal/)).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('on a phone, the task carries Cancel, and unsaved marks are asked about', async () => {
    setPhone()
    renderUi()
    await screen.findByText('3 in · 0 absent · 0 late')
    await userEvent.click(face('Ben'))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument()
  })
})

describe('Staff attendance this month', () => {
  const month = () => {
    day = { entries: [{ staffId: 's1', status: 'present' }, { staffId: 's2', status: 'absent' }, { staffId: 's3', status: 'late' }], version: 1 }
    route.search = { view: 'month' }
    return renderUi()
  }

  it('is one tap from the day', async () => {
    renderUi()
    await userEvent.click(await screen.findByRole('button', { name: 'This month' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/attendance', search: { view: 'month' } })
  })

  // The design check opens the month by this link on a phone (map.json).
  it('on a phone, it is a link under the date', async () => {
    setPhone()
    renderUi()
    await userEvent.click(await screen.findByRole('link', { name: 'This month' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/attendance', search: { view: 'month' } })
  })

  it('lists each person, the most absent first, with the school days counted', async () => {
    month()
    const table = await screen.findByRole('grid', {}, { timeout: 5000 }).catch(() => screen.findByRole('table'))
    const names = within(table).getAllByText(/^(Ada Cole|Ben Ortiz|Cora Page|Dev Shah)$/).map((el) => el.textContent)
    expect(names[0]).toBe('Ben Ortiz')
    expect(screen.getByText(/· \d+ school days?$/)).toBeInTheDocument()
    expect(within(table).getByText('1 absent')).toBeInTheDocument()
  })

  it('writes the month to a file for pay', async () => {
    const made: Blob[] = []
    const create = vi.fn((b: Blob) => (made.push(b), 'blob:x'))
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    month()
    await userEvent.click(await screen.findByRole('button', { name: 'Export for pay' }))
    const text = await made[0]!.text()
    expect(text).toContain('Name,Staff number,Days in,Days late,Days absent,Days on leave,School days')
    expect(text).toMatch(/Ben Ortiz,s2,0,0,1,0,\d+/)
    click.mockRestore()
  })

  it('says nothing is marked yet and offers today', async () => {
    route.search = { view: 'month' }
    renderUi()
    expect(await screen.findByText('Nothing marked yet this month')).toBeInTheDocument()
    // The head keeps both buttons, as drawn.
    expect(screen.getByRole('button', { name: 'Export for pay' })).toBeEnabled()
    await userEvent.click(screen.getAllByRole('button', { name: 'Mark today' }).at(-1)!)
    expect(route.navigate).toHaveBeenCalledWith({ to: '/attendance', search: {} })
  })

  it('is only for the school’s leaders', () => {
    lead.is = false
    month()
    expect(screen.getByText(/kept by the school's admins, principal and vice principal/)).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('writes no file for pay while the month could not be read', async () => {
    api.apiGet.mockRejectedValue(new Error('offline'))
    month()
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument()
    const file = vi.spyOn(URL, 'createObjectURL')
    await userEvent.click(screen.getByRole('button', { name: 'Export for pay' }))
    expect(file).not.toHaveBeenCalled()
  })
})
