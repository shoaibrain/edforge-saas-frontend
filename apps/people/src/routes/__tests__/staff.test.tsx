/**
 * People › Staff (design 2.0.1): one DataTable whose sheet follows who is
 * looking. Leaders (Principal, VicePrincipal, TenantAdmin) see Today and Last
 * seen, the day's presets, ticks and the Today card; only whoever gives
 * logins (TenantAdmin) gets Can't sign in, Give one and Give logins. A
 * colleague sees the directory only: never today, leave, mobile or a clock
 * time (D-19); presence reaches them as a green ring and a plain Active word
 * (R-64). Nobody gets a count of who is online (PC-6).
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'

const SCHOOL = '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b'
const TODAY = '2026-11-27'
const NOW = Date.parse('2026-11-27T04:00:00Z')

const apiGet = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const roles = vi.hoisted(() => ({ admin: true, lead: true, adds: true, decides: true }))
const presence = vi.hoisted(() => ({ enabled: [] as boolean[], data: {} as Record<string, { userId: string; lastSeenAt?: string }> }))

vi.mock('../../lib/api', () => ({ apiGet, apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search.value,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/people${o.to}` }) }),
}))
vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    ABACContext: createContext(null),
    useAcadFlag: () => false,
    useIsTenantAdmin: () => roles.admin,
    useIsSchoolLead: () => roles.lead,
    usePermission: (action: string) => (action === 'view' ? true : action === 'manage' ? roles.decides : roles.adds),
  }
})
vi.mock('../../hooks/usePresenceSummary', () => ({
  usePresenceSummary: (enabled = true) => {
    presence.enabled.push(enabled)
    return enabled ? { data: presence.data, isSuccess: true, dataUpdatedAt: NOW } : { data: undefined, isSuccess: false, dataUpdatedAt: 0 }
  },
}))
vi.mock('../../components/staff', () => ({ GiveLoginDialog: ({ staff }: { staff: { firstName: string } }) => <div role="dialog">give-login {staff.firstName}</div> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))

import StaffPage from '../staff'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id,
  staffUniqueId: id.toUpperCase(),
  firstName: id,
  lastSurname: 'Rai',
  email: `${id}@school.example`,
  phone: '98610 20118',
  birthDate: '1990-01-01',
  role: 'teacher',
  title: 'Mathematics',
  employmentStatus: 'active',
  employmentType: 'full_time',
  accessStatus: 'active',
  userId: `user-${id}`,
  primarySchoolId: SCHOOL,
  hireDate: '2019-04-01',
  departmentId: 'd-sci',
  departmentName: 'Science',
  ...over,
})

const staff = [
  person('sita'),
  person('ramesh', { departmentId: 'd-arts', departmentName: 'Arts' }),
  person('prakash', { accessStatus: 'none', userId: undefined }),
  person('gita', { role: 'counselor', title: undefined }),
]

let attendanceOn = false
let attendanceDay: unknown

function renderPage(ui: ReactNode = <StaffPage />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const calls = (url: string) => apiGet.mock.calls.filter(([u]) => u === url)
const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent?.trim()).filter(Boolean)
const row = (name: RegExp) => screen.getAllByRole('row').find((r) => name.test(r.textContent ?? ''))!

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setDesktop()
  search.value = {}
  Object.assign(roles, { admin: true, lead: true, adds: true, decides: true })
  presence.enabled = []
  presence.data = {
    'user-sita': { userId: 'user-sita', lastSeenAt: new Date(NOW - 30_000).toISOString() },
    'user-ramesh': { userId: 'user-ramesh', lastSeenAt: new Date(NOW - 12 * 60_000).toISOString() },
  }
  attendanceOn = false
  attendanceDay = undefined
  navigate.mockReset()
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: staff, hasMore: false }
    if (url === `/schools/${SCHOOL}/leave`) {
      return { items: [{ leaveId: 'l1', staffId: 'ramesh', staffName: 'ramesh Rai', leaveType: 'sick', startDate: '2026-11-26', endDate: '2026-11-27', durationType: 'full_day', totalDays: 2, status: 'approved' }], truncated: false }
    }
    if (url === `/schools/${SCHOOL}/academic-years/current`) return { yearId: 'y1', startDate: '2026-04-14', endDate: '2027-04-13' }
    if (url === '/academics/sections') return { items: [{ sectionId: 'x', sectionIdentifier: '9 A', primaryTeacherId: 'sita' }, { sectionId: 'y', sectionIdentifier: '10 B', primaryTeacherId: 'sita' }], hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: attendanceOn } }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: attendanceOn, days: attendanceDay ? [attendanceDay] : [] }
    if (url.startsWith('/staff/') && url.endsWith('/leave')) return { items: [{ leaveId: 'l1', staffId: 'sita', leaveType: 'sick', startDate: '2026-11-02', endDate: '2026-11-03', durationType: 'full_day', totalDays: 2, status: 'approved' }] }
    throw new Error(`unexpected ${url}`)
  })
})

afterEach(() => {
  cleanup()
  resetViewport()
})

describe('People › Staff directory', () => {
  it('says the staff list could not load, with one Try again that reads it again', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === '/staff') throw new Error('offline')
      return base(url, ...rest)
    })
    renderPage()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('heading', { name: "Couldn't load the staff list" })).toBeTruthy()
    const before = calls('/staff').length
    fireEvent.click(within(alert).getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(calls('/staff').length).toBeGreaterThan(before))
  })

  it('heads the page with the count and one filled Add staff for whoever adds staff', async () => {
    renderPage()
    expect(await screen.findByText('4 people')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Add staff/ }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Import/ })).toBeNull()
  })

  describe('a leader', () => {
    it('reads Person · Classes · Today · Last seen, never Work email', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      expect(heads()).toEqual(['Person', 'Classes', 'Today', 'Last seen'])
      await waitFor(() => expect(within(row(/sita Rai/)).getByText('9 A, 10 B')).toBeTruthy())
      expect(within(row(/gita Rai/)).getByText('None')).toBeTruthy()
    })

    it('says when each person was last seen, with no count of who is on EdForge (PC-6)', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      expect(within(row(/sita Rai/)).getByText('On now')).toBeTruthy()
      expect(within(row(/ramesh Rai/)).getByText('12 min ago')).toBeTruthy()
      expect(within(row(/prakash Rai/)).getByText('No login yet')).toBeTruthy()
      expect(within(row(/gita Rai/)).getByText("Hasn't opened EdForge yet")).toBeTruthy()
      expect(screen.queryByText(/on EdForge/)).toBeNull()
    })

    it('without staff attendance, Today is working or the leave, as the roster says', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      expect(within(row(/sita Rai/)).getByText('In')).toBeTruthy()
      expect(within(row(/ramesh Rai/)).getByText('Away')).toBeTruthy()
    })

    it('with staff attendance, Today is the saved word: In, Late with the time, Not marked', async () => {
      attendanceOn = true
      attendanceDay = { date: TODAY, entries: [{ staffId: 'sita', status: 'present' }, { staffId: 'gita', status: 'late', checkIn: '10:25' }] }
      renderPage()
      await screen.findByText('sita Rai')
      await waitFor(() => expect(within(row(/sita Rai/)).getByText('In')).toBeTruthy())
      expect(within(row(/gita Rai/)).getByText('Late, 10:25 AM')).toBeTruthy()
      expect(within(row(/prakash Rai/)).getByText('Not marked')).toBeTruthy()
      expect(within(row(/ramesh Rai/)).getByText('Away')).toBeTruthy()
      expect(screen.getByRole('button', { name: /^Not marked/ })).toBeTruthy()
    })

    it('an admin gets All · In today · Away and Can’t sign in, counting only their own states', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      expect(screen.getByRole('button', { name: /^All\s*4$/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: /^In today\s*3$/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: /^Away\s*1$/ })).toBeTruthy()
      expect(screen.getByRole('button', { name: /^Can't sign in\s*1$/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /^Not marked/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /^Away\s*1$/ }))
      expect(navigate.mock.calls.at(-1)![0].search({})).toMatchObject({ show: 'leave' })
    })

    it('a principal gets the presets without Can’t sign in, and no Give one or Give logins', async () => {
      roles.admin = false
      renderPage()
      await screen.findByText('sita Rai')
      expect(screen.getByRole('button', { name: /^In today/ })).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Can't sign in/ })).toBeNull()
      expect(within(row(/prakash Rai/)).getByText('No login yet')).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Give prakash Rai a login/ })).toBeNull()
      fireEvent.click(within(row(/prakash Rai/)).getByRole('checkbox'))
      expect(screen.queryByRole('button', { name: 'Give logins' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Message' })).toBeTruthy()
    })

    it('an admin gets Give one beside No login yet, and Give logins for the ticked', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      fireEvent.click(within(row(/prakash Rai/)).getByRole('button', { name: 'Give prakash Rai a login' }))
      expect(screen.getByRole('dialog').textContent).toContain('prakash')
      fireEvent.click(within(row(/sita Rai/)).getByRole('checkbox'))
      expect((screen.getByRole('button', { name: 'Give logins' }) as HTMLButtonElement).disabled).toBe(true)
      fireEvent.click(within(row(/prakash Rai/)).getByRole('checkbox'))
      expect((screen.getByRole('button', { name: 'Give logins' }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('opens the quick look with today, last seen, leave taken and the masked mobile', async () => {
      search.value = { sel: 'sita' }
      renderPage()
      const look = await screen.findByRole('complementary', { name: 'Staff quick look' })
      expect(await within(look).findByText('9 A, 10 B')).toBeTruthy()
      expect(within(look).getByText('sita@school.example')).toBeTruthy()
      expect(within(look).getByText('Today')).toBeTruthy()
      expect(within(look).getByText('Last seen')).toBeTruthy()
      expect(within(look).getByText('Leave this year')).toBeTruthy()
      expect(await within(look).findByText(/2 days taken/)).toBeTruthy()
      expect(within(look).queryByText(/left|allowance/i)).toBeNull()
      expect(within(look).getByText('986•• ••• 118')).toBeTruthy()
      expect(within(look).getByRole('button', { name: 'Record leave' })).toBeTruthy()
      fireEvent.click(within(look).getByRole('button', { name: 'Record leave' }))
      expect(navigate).toHaveBeenLastCalledWith({ to: '/leave', search: { rec: true, who: 'sita' } })
    })

    it('a vice principal, who does not decide leave, gets no Record leave', async () => {
      Object.assign(roles, { admin: false, adds: false, decides: false })
      search.value = { sel: 'sita' }
      renderPage()
      const look = await screen.findByRole('complementary', { name: 'Staff quick look' })
      expect(within(look).queryByRole('button', { name: 'Record leave' })).toBeNull()
      expect(screen.queryByRole('button', { name: /Add staff/ })).toBeNull()
    })
  })

  describe('a colleague', () => {
    beforeEach(() => {
      Object.assign(roles, { admin: false, lead: false, adds: false, decides: false })
    })

    it('reads Person · Classes · Active · Work email, a plain word, never a time, no card and no online count', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      expect(heads()).toEqual(['Person', 'Classes', 'Active', 'Work email'])
      expect(screen.getByText('sita@school.example')).toBeTruthy()
      expect(screen.getAllByText('On now').length).toBeGreaterThan(0)
      expect(screen.getByText('Earlier today')).toBeTruthy()
      expect(screen.queryByRole('region', { name: 'Who is here today' })).toBeNull()
      expect(screen.queryByText(/on EdForge|colleagues? on/)).toBeNull()
      expect(screen.queryByText(/min ago|since|Last seen/)).toBeNull()
      expect(screen.queryByText('No login yet')).toBeNull()
      expect(screen.queryByText('In')).toBeNull()
      expect(screen.queryByRole('checkbox')).toBeNull()
      expect(screen.queryByRole('button', { name: /^In today/ })).toBeNull()
      expect(calls(`/schools/${SCHOOL}/leave`)).toHaveLength(0)
      expect(calls(`/schools/${SCHOOL}/staff-attendance`)).toHaveLength(0)
    })

    it('leaves the Active word empty for someone the presence read left out', async () => {
      presence.data = {}
      renderPage()
      await screen.findByText('sita Rai')
      expect(screen.queryByText('On now')).toBeNull()
      expect(screen.queryByText('Earlier today')).toBeNull()
    })

    it('sees Active but no leave, mobile or last seen in the quick look, and reads no one’s leave', async () => {
      search.value = { sel: 'sita' }
      renderPage()
      const look = await screen.findByRole('complementary', { name: 'Staff quick look' })
      expect(await within(look).findByText('9 A, 10 B')).toBeTruthy()
      expect(within(look).getByText('Work email')).toBeTruthy()
      expect(within(look).getByText('Here since')).toBeTruthy()
      expect(within(look).getByText('Active')).toBeTruthy()
      for (const term of ['Today', 'Last seen', 'Leave this year', 'Mobile']) expect(within(look).queryByText(term)).toBeNull()
      expect(within(look).queryByText(/986/)).toBeNull()
      expect(within(look).queryByRole('button', { name: 'Record leave' })).toBeNull()
      expect(apiGet.mock.calls.some(([u]) => String(u).endsWith('/leave') && String(u).startsWith('/staff/'))).toBe(false)
    })
  })

  it('an empty school is one card: no Today card, no presets, no table', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, p?: unknown) => (url === '/staff' ? { items: [], hasMore: false } : base(url, p)))
    renderPage()
    expect(await screen.findByText('No staff added yet')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Who is here today' })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/^All/)).toBeNull()
  })

  it('offers a Department pill from the departments on file and narrows to one', async () => {
    renderPage()
    await screen.findByText('sita Rai')
    expect(screen.getByRole('button', { name: 'Department: All' })).toBeTruthy()
    cleanup()
    search.value = { dept: 'd-arts' }
    renderPage()
    await waitFor(() => expect(row(/ramesh Rai/)).toBeTruthy())
    expect(screen.queryByText('sita Rai')).toBeNull()
  })

  it('hides the Department pill when no one has a department', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, p?: unknown) => (url === '/staff' ? { items: staff.map((s) => ({ ...s, departmentId: undefined, departmentName: undefined })), hasMore: false } : base(url, p)))
    renderPage()
    await screen.findByText('sita Rai')
    expect(screen.queryByRole('button', { name: /^Department/ })).toBeNull()
  })

  it('finds people by name, job or class, and says when no one matches', async () => {
    search.value = { q: '10 B' }
    renderPage()
    await screen.findByText('sita Rai')
    expect(screen.getAllByRole('row').some((r) => /ramesh Rai/.test(r.textContent ?? ''))).toBe(false)
    cleanup()
    search.value = { q: 'counselor' }
    renderPage()
    await screen.findByText('gita Rai')
    expect(screen.queryByText('sita Rai')).toBeNull()
    cleanup()
    search.value = { q: 'Hostel' }
    renderPage()
    expect(await screen.findByText(/No staff match “Hostel”/)).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'clear the search' }))
    expect(navigate.mock.calls.at(-1)![0].search({ q: 'Hostel' }).q).toBeUndefined()
  })

  it('says no staff are added yet, with Add staff for whoever adds', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, p?: unknown) => (url === '/staff' ? { items: [], hasMore: false } : base(url, p)))
    renderPage()
    expect(await screen.findByText('No staff added yet')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Add staff/ }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Import/ })).toBeNull()
  })

  it('says nothing about who is in when the leave read fails and no attendance is kept', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, p?: unknown) => {
      if (url === `/schools/${SCHOOL}/leave`) throw new Error('blocked')
      return base(url, p)
    })
    renderPage()
    await screen.findByText('Leave could not be read, so who is on leave is not known.')
    expect(screen.queryByText(/are in today/)).toBeNull()
    expect(screen.queryByRole('region', { name: 'Who is here today' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^In today/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Away/ })).toBeNull()
    expect(heads()).not.toContain('Today')
  })

  describe('on a phone', () => {
    beforeEach(() => setPhone())

    it('a leader’s row: name, job and classes with last seen, Today trailing; a tap pushes the profile', async () => {
      renderPage()
      await screen.findByText('sita Rai')
      await waitFor(() => expect(screen.getByText('sita Rai').closest('a')!.textContent).toContain('Teacher · Mathematics · 9 A, 10 B'))
      const sita = screen.getByText('sita Rai').closest('a')!
      expect(sita.textContent).toContain('On now')
      expect(sita.textContent).toContain('In')
      expect(screen.queryByRole('table')).toBeNull()
      expect(sita).toHaveAttribute('href', '/people/staff/sita')
      fireEvent.click(sita)
      expect(navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId', params: { staffId: 'sita' }, search: {} })
    })

    it('a colleague’s row: name, job, classes and a plain Active word', async () => {
      Object.assign(roles, { admin: false, lead: false, adds: false, decides: false })
      renderPage()
      await screen.findByText('sita Rai')
      await waitFor(() => expect(screen.getByText('sita Rai').closest('a')!.textContent).toContain('Teacher · Mathematics · 9 A, 10 B'))
      const sita = screen.getByText('sita Rai').closest('a')!
      expect(sita.textContent).toContain('On now')
      expect(sita.textContent).not.toContain('In ')
      expect(sita.textContent).not.toMatch(/ago|since/)
    })
  })
})
