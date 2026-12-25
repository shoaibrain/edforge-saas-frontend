/**
 * Each People route reads only what it shows (S4-02, #866, L-8). The roster
 * used to read the staff, the school's leave, its classrooms and its user
 * accounts on every People screen; now each screen names the reads it
 * renders. One request log per route (GET via apiGet, a TenantAdmin who
 * leads the school), for the roster family: the staff list, the school's
 * leave, the user accounts, the classrooms and the people audit. The school
 * configuration and the current year are the shell's shared reads (S4-01)
 * and are left out of the log.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'

const SCHOOL = 'school-hill'
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, params: {} as Record<string, string> }))
// These cover the pages the school sees where the v2 frame is off.
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeature: () => false }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => route.search,
  useParams: () => route.params,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/people${o.to}` }) }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
const who = vi.hoisted(() => ({ admin: true }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useIsTenantAdmin: () => who.admin, useIsSchoolLead: () => true, usePermission: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/config/account-sheet', () => ({ openAccountSheet: vi.fn() }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import { Overview } from '../overview'
import StaffPage from '../staff'
import LeavePage from '../leave'
import AttendancePage from '../attendance'
import StaffNewPage from '../staff/new'
import StaffEditPage from '../staff/edit'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id, staffUniqueId: id.toUpperCase(), firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01',
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01',
  schoolAssignments: [{ schoolId: SCHOOL, role: 'teacher' }], userId: `user-${id}`, ...over,
})

/** The roster family of reads, by path: the log this ticket is about. */
const ROSTER_FAMILY = new Set(['/staff', `/schools/${SCHOOL}/leave`, '/users', '/academics/sections', '/audit/people'])
const WINDOW = `/schools/${SCHOOL}/leave?from=2026-10-27&to=2027-01-28`
const MONTH = `/schools/${SCHOOL}/leave?from=2026-11-01&to=2026-11-30`

/** What the page asked for, one line per GET, with the query values that tell two reads of a path apart. */
function log(): string[] {
  return api.apiGet.mock.calls
    .filter(([url]) => ROSTER_FAMILY.has(url as string))
    .map(([url, params]) => {
      const p = (params ?? {}) as Record<string, unknown>
      return url === `/schools/${SCHOOL}/leave` ? `${url}?from=${p.from}&to=${p.to}` : (url as string)
    })
    .sort()
}

let client: QueryClient
function renderAt(ui: ReactNode, search: Record<string, unknown> = {}, params: Record<string, string> = {}) {
  route.search = search
  route.params = params
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

/** Until nothing is in flight and no new GET has started for a few ticks (dependent reads, such as classrooms after the year, included). */
async function settle() {
  let seen = -1
  let quiet = 0
  for (let i = 0; i < 200 && quiet < 5; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10))
    })
    const now = api.apiGet.mock.calls.length
    quiet = client.isFetching() === 0 && now === seen ? quiet + 1 : 0
    seen = now
  }
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: [person('anita'), person('prakash', { accessStatus: 'none' })], hasMore: false }
    if (url === '/staff/anita') return person('anita')
    if (url === `/schools/${SCHOOL}/leave`) return { items: [], truncated: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: true } }
    if (url === `/schools/${SCHOOL}/academic-years/current`) return { yearId: 'y-2083', schoolId: SCHOOL, name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', isCurrent: true, status: 'active' }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: true, days: [] }
    if (url === '/staff/summary') return { total: 2 }
    return { items: [], hasMore: false }
  })
})

afterEach(() => {
  cleanup()
  resetViewport()
})

describe('People reads per route, desktop (S4-02)', () => {
  beforeEach(() => setDesktop({ width: 1280, height: 800 }))

  it('/people: the overview shows staff, leave and logins, so it reads each once (no classrooms or audit, S10-03)', async () => {
    renderAt(<Overview />)
    await settle()
    expect(log()).toEqual([WINDOW, '/staff', '/users'].sort())
  })

  it('/people and /people/staff for a principal: no GET /users, which only an organization admin may read', async () => {
    who.admin = false
    try {
      renderAt(<Overview />)
      await settle()
      expect(log()).toEqual([WINDOW, '/staff'].sort())
      cleanup()
      renderAt(<StaffPage />)
      await settle()
      expect(log()).not.toContain('/users')
    } finally {
      who.admin = true
    }
  })

  it('/people/staff: the directory shows leave and classes, so it reads each once (no audit, no user accounts)', async () => {
    renderAt(<StaffPage />)
    await settle()
    expect(log()).toEqual(['/academics/sections', WINDOW, '/staff'].sort())
  })

  it('/people/leave: the board reads its leave window once and the classrooms to cover, never the user accounts', async () => {
    renderAt(<LeavePage />)
    await settle()
    expect(log()).toEqual(['/academics/sections', WINDOW, '/staff'].sort())
  })

  it('/people/attendance: the day list reads the staff and the leave window, no classrooms or accounts', async () => {
    renderAt(<AttendancePage />)
    await settle()
    expect(log()).toEqual([WINDOW, '/staff'].sort())
  })

  it('/people/attendance?mode=mark: the register reads the staff and the month\'s leave only, no leave window, classrooms or accounts', async () => {
    renderAt(<AttendancePage />, { mode: 'mark' })
    await settle()
    expect(log()).toEqual([MONTH, '/staff'].sort())
  })

  it('/people/staff/new: Add staff reads the staff alone', async () => {
    renderAt(<StaffNewPage />)
    await settle()
    expect(log()).toEqual(['/staff'])
  })

  it('/people/staff/new: Add staff and its Add-another switch sit in the shared sticky save bar (S13-17)', async () => {
    renderAt(<StaffNewPage />)
    const save = await screen.findByRole('button', { name: 'Add staff' })
    const bar = save.closest('[data-save-bar]') as HTMLElement
    expect(bar).not.toBeNull()
    expect(bar.className).toContain('ef-glass')
    expect(within(bar).getByRole('switch', { name: 'Add another after this' })).toBeInTheDocument()
  })

  it('/people/staff/:id/edit: the edit form reads the staff and the classrooms it shows, no leave or accounts', async () => {
    renderAt(<StaffEditPage />, {}, { staffId: 'anita' })
    expect(await screen.findByDisplayValue('anita')).toBeInTheDocument()
    await settle()
    expect(log()).toEqual(['/academics/sections', '/staff'].sort())
  })
})

describe('People reads per route, phone upright (S4-02)', () => {
  beforeEach(() => setPhone({ width: 375, height: 812 }))

  it('/people: the phone overview reads staff and leave, never the user accounts or classrooms', async () => {
    renderAt(<Overview />)
    await settle()
    expect(log()).toEqual([WINDOW, '/staff'].sort())
  })

  it('/people/staff: the phone list reads staff, leave and classrooms, never the user accounts', async () => {
    renderAt(<StaffPage />)
    await settle()
    expect(log()).toEqual(['/academics/sections', WINDOW, '/staff'].sort())
  })

  it('/people/leave: the phone board reads its leave window once and the classrooms, never the user accounts', async () => {
    renderAt(<LeavePage />)
    await settle()
    expect(log()).toEqual(['/academics/sections', WINDOW, '/staff'].sort())
  })

  it('/people/leave?rec: Record leave reads the staff and their classrooms only', async () => {
    renderAt(<LeavePage />, { rec: true })
    await settle()
    expect(log()).toEqual(['/academics/sections', '/staff'].sort())
  })

  it('/people/attendance: the day reads the staff and the leave window only', async () => {
    renderAt(<AttendancePage />)
    await settle()
    expect(log()).toEqual([WINDOW, '/staff'].sort())
  })

  it('/people/attendance?mode=mark: the register reads the staff and the month\'s leave only', async () => {
    renderAt(<AttendancePage />, { mode: 'mark' })
    await settle()
    expect(log()).toEqual([MONTH, '/staff'].sort())
  })
})
