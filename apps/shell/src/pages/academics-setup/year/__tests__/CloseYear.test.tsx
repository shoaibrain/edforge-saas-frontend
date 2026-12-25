/**
 * Close the year from the year page (HQ decision 1 on #976; SET-B2): the ⋯
 * menu's Close year… asks for the year typed (tier 3), then opens the existing
 * promote-students and close-year flow, for a role that can promote
 * (`grades:edit`) or close enrollments (`enrollment:edit`). The flow reads
 * the school's grades only once it opens, so the page adds no read.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { server } from '../../../../../../../test-utils/mocks/server'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { NEXT_YEAR_ID, SCHOOL, TODAY, YEAR_ID } from './fixtures'
import { servePlanner } from './planner-server'

const perms = vi.hoisted(() => ({ calendar: true, grades: true, enrollment: true }) as Record<string, boolean>)
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))

vi.mock('@edforge/abac', () => {
  const allowed = (_action: string, resource: string) => perms[resource] ?? true
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'Principal' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  qc.setQueryData(currentAcademicYearKey(SCHOOL), { yearId: YEAR_ID })
  render(
    <QueryClientProvider client={qc}>
      <SchoolYearPlannerPage />
    </QueryClientProvider>,
  )
}

/** The school record the flow reads for its grades, logged so a test can see when it is read. */
function serveSchool() {
  const reads: string[] = []
  server.use(
    http.get(`*/schools/${SCHOOL}`, () => {
      reads.push('school')
      return HttpResponse.json({ schoolId: SCHOOL, enabledGradeLevels: ['5', '6'] })
    }),
  )
  return reads
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  Object.assign(perms, { calendar: true, grades: true, enrollment: true })
  nav.search = {}
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

/** Opens the ⋯ menu's Close year…, and returns the tier-3 confirm. */
async function askToClose() {
  fireEvent.click(await screen.findByRole('button', { name: 'More for 2083' }))
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Close year…' }))
  return screen.findByRole('alertdialog', { name: 'Close 2083?' })
}

async function closeYear() {
  const confirm = await askToClose()
  fireEvent.change(within(confirm).getByRole('textbox'), { target: { value: '2083' } })
  fireEvent.click(within(confirm).getByRole('button', { name: 'Close 2083' }))
  return screen.findByRole('dialog', { name: 'Close 2083' })
}

describe('Close year… in the ⋯ menu', () => {
  it('asks for 2083 typed (tier 3), then opens the promote and close flow, reading the grades only once it opens', async () => {
    servePlanner()
    const schoolReads = serveSchool()
    renderPage()
    const confirm = await askToClose()
    const go = within(confirm).getByRole('button', { name: 'Close 2083' })
    expect(go).toBeDisabled()
    const typed = within(confirm).getByRole('textbox')
    fireEvent.change(typed, { target: { value: '208' } })
    expect(go).toBeDisabled()
    fireEvent.change(typed, { target: { value: '2083' } })
    expect(go).toBeEnabled()
    expect(schoolReads).toEqual([])
    fireEvent.click(go)
    const dialog = await screen.findByRole('dialog', { name: 'Close 2083' })
    await waitFor(() => expect(schoolReads).toEqual(['school']))
    expect(within(dialog).getAllByRole('tab').length).toBeGreaterThan(0)
  })

  it('opens nothing when the confirm is cancelled', async () => {
    const api = servePlanner()
    const schoolReads = serveSchool()
    renderPage()
    const confirm = await askToClose()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog', { name: 'Close 2083' })).not.toBeInTheDocument()
    expect(schoolReads).toEqual([])
    expect(api.writes).toEqual([])
  })

  it('is not offered on a year that is not the current one', async () => {
    servePlanner()
    nav.search = { year: NEXT_YEAR_ID }
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'School year 2084' })
    const more = screen.queryByRole('button', { name: 'More for 2084' })
    if (more) fireEvent.click(more)
    expect(screen.queryByRole('menuitem', { name: 'Close year…' })).not.toBeInTheDocument()
  })

  it('is not offered to a role that can neither promote nor close enrollments', async () => {
    servePlanner()
    Object.assign(perms, { grades: false, enrollment: false })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'More for 2083' }))
    expect(screen.getByRole('menuitem', { name: 'Edit year' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Close year…' })).not.toBeInTheDocument()
  })

  it('is offered on either permission, and does not need calendar:edit', async () => {
    servePlanner()
    serveSchool()
    Object.assign(perms, { calendar: false, grades: true, enrollment: false })
    renderPage()
    expect(await closeYear()).toBeInTheDocument()
  })

  it('sends no write until a step is applied inside the flow', async () => {
    const api = servePlanner()
    serveSchool()
    renderPage()
    await closeYear()
    expect(api.writes).toEqual([])
  })
})

describe('Close year… on a phone', () => {
  it('sits in the ⋯ sheet and opens the same confirm and flow', async () => {
    setPhone()
    servePlanner()
    serveSchool()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    const sheet = await screen.findByRole('dialog', { name: 'School year' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close year…' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Close 2083?' })
    fireEvent.change(within(confirm).getByRole('textbox'), { target: { value: '2083' } })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Close 2083' }))
    expect(await screen.findByRole('dialog', { name: 'Close 2083' })).toBeInTheDocument()
  })
})
