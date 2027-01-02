/** The drawn School year settings page: its rows open today’s planner and editors. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { setDesktop } from '../../../../../../../test-utils/phone'
import { calendarDates2083, ledger2083, PERIODS, YEARS } from './fixtures'

const perms = vi.hoisted(() => ({ edit: true, calendar: false, grades: true, enrollment: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const auth = vi.hoisted(() => ({ admin: false }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) =>
    resource === 'scheduling' && action === 'edit'
      ? perms.edit
      : resource === 'calendar' || resource === 'grades' || resource === 'enrollment'
        ? perms[resource]
        : true
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: auth.admin ? 'TenantAdmin' : 'StandardUser' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const api = vi.hoisted(() => ({ apiGet: vi.fn() }))
vi.mock('@/lib/api', () => api)
const svc = vi.hoisted(() => ({
  getAcademicYears: vi.fn(),
  getGradingPeriods: vi.fn(),
  getSchoolConfiguration: vi.fn(),
  updateSchoolConfiguration: vi.fn(),
  updateAcademicYear: vi.fn(),
  createGradingPeriod: vi.fn(),
  updateGradingPeriod: vi.fn(),
  deleteGradingPeriod: vi.fn(),
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))
const cal = vi.hoisted(() => ({ getCalendarDates: vi.fn(), listCalendarBlocks: vi.fn() }))
vi.mock('@/services/calendar.service', () => cal)

import SchoolYearRoute from '../route'

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SchoolYearRoute />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  nav.search = {}
  perms.edit = true
  perms.calendar = true
  setDesktop({ width: 1440, height: 900 })
  svc.getAcademicYears.mockResolvedValue(YEARS)
  svc.getGradingPeriods.mockResolvedValue(PERIODS)
  svc.getSchoolConfiguration.mockResolvedValue({ schoolDays: [0, 1, 2, 3, 4, 5] })
  cal.listCalendarBlocks.mockResolvedValue([])
  cal.getCalendarDates.mockResolvedValue(calendarDates2083())
  api.apiGet.mockResolvedValue(ledger2083())
})

describe('school year settings page', () => {
  it('lists the terms, and a term opens its editor without leaving for the planner for good', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(PERIODS[0]!.name) }))
    expect(nav.navigate).toHaveBeenCalledWith({ to: '/academics/setup/year', search: { year: undefined, term: PERIODS[0]!.id } })
    expect(screen.getByRole('link', { name: 'Open Calendar' })).toBeInTheDocument()
  })

  it('opens the planner for everything else', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /terms$/ }))
    expect(nav.navigate).toHaveBeenCalledWith({ to: '/academics/setup/year', search: { year: undefined, manage: true } })
  })

  it('reads only without the calendar right', async () => {
    perms.calendar = false
    renderPage()
    expect(await screen.findByText('An organization admin changes these.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See the whole year' })).toBeInTheDocument()
  })

  it('offers the first year when there is none', async () => {
    svc.getAcademicYears.mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Start school year' }))
    expect(nav.navigate).toHaveBeenCalledWith({ to: '/academics/setup/year', search: { year: undefined, view: 'start' } })
  })
})

describe('the term sheet', () => {
  const term = () => PERIODS[0]!

  beforeEach(() => {
    nav.search = { term: term().id }
  })

  it('keeps the term and says so when the server refuses to delete it', async () => {
    svc.deleteGradingPeriod.mockRejectedValue({ response: { status: 409, data: { code: 'GRADING_PERIOD_IN_USE', meta: { verified: true } } } })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this term' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete term' }))
    expect(await screen.findByText(`${term().name} can’t be deleted.`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this term' })).toBeNull()
  })

  it('does not claim a save failed when the server faulted, and offers to try again', async () => {
    svc.updateGradingPeriod.mockRejectedValue({ response: { status: 500, data: {} } })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Check the terms before trying again.', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('Nothing was changed.', { exact: false })).toBeNull()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('does not add a term with no name or days', async () => {
    nav.search = { term: 'new' }
    renderPage()
    const add = await screen.findByRole('button', { name: 'Add term' })
    expect(add).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(add)
    expect(svc.createGradingPeriod).not.toHaveBeenCalled()
  })
})
