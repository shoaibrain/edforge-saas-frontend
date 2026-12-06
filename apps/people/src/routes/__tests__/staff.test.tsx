/**
 * People › Staff: the roster, the school's leave and its classrooms are read
 * once; the band, the chips, the flags and the rows agree; the quick look
 * offers the one next step; staff who don't lead the school see the
 * directory only.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b'
const TODAY = '2026-11-27'

const apiGet = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const roles = vi.hoisted(() => ({ admin: true, lead: true }))

vi.mock('../../lib/api', () => ({ apiGet, apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.value }))
vi.mock('@edforge/i18n', () => ({
  i18n: { t: (key: string) => key },
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params && 'count' in params ? `${key}(${params.count})` : key),
    i18n: { language: 'en' },
  }),
}))
vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => roles.admin, useIsSchoolLead: () => roles.lead, usePermission: () => true }))
vi.mock('../../components/staff', () => ({ EmploymentStatusDialog: () => null, GiveLoginDialog: () => <div role="dialog">give-login</div> }))

import { currentAcademicYearKey, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import StaffPage from '../staff'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id,
  staffUniqueId: id.toUpperCase(),
  firstName: id,
  lastSurname: 'Rai',
  email: `${id}@school.np`,
  phone: '98510 00000',
  birthDate: '1990-01-01',
  role: 'teacher',
  employmentStatus: 'active',
  employmentType: 'full_time',
  accessStatus: 'active',
  primarySchoolId: SCHOOL,
  hireDate: '2020-04-01',
  ...over,
})

const staff = [
  person('sunita'),
  person('prakash', { accessStatus: 'none' }),
  person('kamala', { role: 'support_staff', employmentStatus: 'suspended', accessStatus: 'disabled' }),
  person('bibhuti', { role: 'principal', employmentStatus: 'terminated', accessStatus: 'active', terminationDate: '2026-10-23' }),
]

function renderPage(seed?: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  seed?.(client)
  return render(
    <QueryClientProvider client={client}>
      <StaffPage />
    </QueryClientProvider>,
  )
}

const calls = (url: string) => apiGet.mock.calls.filter(([u]) => u === url)

beforeEach(() => {
  search.value = {}
  roles.admin = true
  roles.lead = true
  navigate.mockReset()
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: staff, hasMore: false }
    if (url === `/schools/${SCHOOL}/leave`) {
      return { items: [{ leaveId: 'l1', staffId: 'sunita', staffName: 'sunita Rai', leaveType: 'sick', startDate: '2026-11-26', endDate: '2026-11-27', durationType: 'full_day', totalDays: 2, status: 'approved' }], truncated: false }
    }
    if (url === `/schools/${SCHOOL}/academic-years/current`) return { yearId: 'y1', startDate: '2026-04-14' }
    if (url === '/academics/sections') return { items: [{ sectionId: 'x', primaryTeacherId: 'sunita', meetings: [{ dayOfWeek: 1, classPeriodId: 'p' }] }], hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5] }
    throw new Error(`unexpected ${url}`)
  })
})

afterEach(cleanup)

describe('People › Staff', () => {
  it("reads the school's current year and configuration from the shell's entries, never again (S4-01)", async () => {
    renderPage((client) => {
      // What the shell context holds after boot.
      client.setQueryData(currentAcademicYearKey(SCHOOL), { yearId: 'y1', startDate: '2026-04-14' })
      client.setQueryData(schoolConfigurationKey(SCHOOL), { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5] })
    })
    expect(await screen.findByText('sunita Rai')).toBeTruthy()
    expect(calls(`/schools/${SCHOOL}/academic-years/current`)).toHaveLength(0)
    expect(calls(`/schools/${SCHOOL}/configuration`)).toHaveLength(0)
  })

  it('reads the whole roster and the school leave once, over a window around today', async () => {
    renderPage()
    expect(await screen.findByText('sunita Rai')).toBeTruthy()
    expect(calls('/staff')).toHaveLength(1)
    expect(calls('/staff')[0][1]).toEqual({ schoolId: SCHOOL, limit: 100 })
    expect(calls(`/schools/${SCHOOL}/leave`)[0][1]).toEqual({ from: '2026-10-27', to: '2027-01-28' })
  })

  it('makes the band, chips and flags agree with the rows', async () => {
    renderPage()
    const band = await screen.findByRole('region', { name: 'staffList.band.label' })
    expect(await screen.findByRole('button', { name: /chips\.staff 3/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /chips\.leave 1/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /chips\.left 1/ })).toBeTruthy()
    expect(within(band).getByRole('button', { name: /flags\.leftlogin\(1\)/ })).toBeTruthy()
    expect(within(band).getByRole('button', { name: /flags\.nologin\(1\)/ })).toBeTruthy()
  })

  it('puts a flag in the URL and lists only its people', async () => {
    search.value = { flag: 'nologin' }
    renderPage()
    expect(await screen.findByText('prakash Rai')).toBeTruthy()
    expect(screen.queryByText('sunita Rai')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /flags\.nologin\(1\)/ }))
    const patch = navigate.mock.calls.at(-1)![0].search({})
    expect(patch.flag).toBeUndefined()
  })

  it('?job=teacher (the old Teachers page, S2-06) lights the Role pill and lists only teachers', async () => {
    search.value = { job: 'teacher' }
    renderPage()
    expect(await screen.findByText('sunita Rai')).toBeTruthy()
    expect(screen.queryByText('kamala Rai')).toBeNull()
    const role = screen.getByRole('button', { name: /^staffList\.toolbar\.role: / })
    expect(role.getAttribute('aria-label')).not.toContain('anyRole')
    expect(role.className).not.toContain('text-[rgb(var(--text-tertiary))]')
    const login = screen.getByRole('button', { name: /^staffList\.toolbar\.login: / })
    expect(login.className).toContain('text-[rgb(var(--text-tertiary))]')
  })

  it('opens the quick look with the one next step', async () => {
    search.value = { sel: 'prakash' }
    renderPage()
    const look = await screen.findByRole('complementary', { name: 'staffLook.label' })
    fireEvent.click(within(look).getByRole('button', { name: 'staffLook.do.giveLogin' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('fills in a missing phone on the Edit staff page, not in a modal', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, params?: unknown) =>
      url === '/staff' ? { items: [...staff, person('nima', { role: 'support_staff', phone: undefined })], hasMore: false } : base(url, params),
    )
    search.value = { sel: 'nima' }
    renderPage()
    const look = await screen.findByRole('complementary', { name: 'staffLook.label' })
    fireEvent.click(within(look).getByRole('button', { name: 'staffLook.do.addPhone' }))
    expect(navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId/edit', params: { staffId: 'nima' }, search: {} })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows staff who do not lead the school the directory only', async () => {
    roles.admin = false
    roles.lead = false
    renderPage()
    expect(await screen.findByText('sunita Rai')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'staffList.band.label' })).toBeNull()
    expect(screen.queryByText('staffList.table.setUp')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('never asks for the school leave for staff who do not lead the school', async () => {
    roles.admin = false
    roles.lead = false
    renderPage()
    expect(await screen.findByText('sunita Rai')).toBeTruthy()
    expect(calls(`/schools/${SCHOOL}/leave`)).toHaveLength(0)
    expect(calls('/users')).toHaveLength(0)
    expect(screen.queryByText('staffList.leaveMissing')).toBeNull()
    expect(screen.queryByText('staffList.leaveUnknown')).toBeNull()
  })

  it('tells a leader when the school leave could not be read', async () => {
    const answer = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, params?: unknown) => {
      if (url === `/schools/${SCHOOL}/leave`) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return answer(url, params)
    })
    renderPage()
    expect(await screen.findByText('staffList.leaveMissing')).toBeTruthy()
  })
})
