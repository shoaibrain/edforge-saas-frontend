/**
 * Close the year from the year planner (HQ decision 1 on #976, after S5-10
 * removed the old planner): the current year's header opens the existing
 * promote-students and close-year flow for a role that can promote
 * (`grades:edit`) or close enrollments (`enrollment:edit`). The flow reads
 * the school's grades only once it opens, so the page adds no read.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

vi.mock('@edforge/abac', () => ({
  usePermission: (_action: string, resource: string) => perms[resource] ?? true,
}))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => nav.search, useNavigate: () => vi.fn() }))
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
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('Close the year on the planner header', () => {
  it('opens the promote and close flow on the current year, reading the grades only once it opens', async () => {
    servePlanner()
    const schoolReads = serveSchool()
    renderPage()
    const button = await screen.findByRole('button', { name: 'Close the year' })
    expect(schoolReads).toEqual([])
    fireEvent.click(button)
    const dialog = await screen.findByRole('dialog', { name: 'Close 2083' })
    await waitFor(() => expect(schoolReads).toEqual(['school']))
    expect(within(dialog).getAllByRole('tab').length).toBeGreaterThan(0)
  })

  it('is not offered on a year that is not the current one', async () => {
    servePlanner()
    nav.search = { year: NEXT_YEAR_ID }
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'School year 2084' })
    expect(screen.queryByRole('button', { name: 'Close the year' })).not.toBeInTheDocument()
  })

  it('is not offered to a role that can neither promote nor close enrollments', async () => {
    servePlanner()
    Object.assign(perms, { grades: false, enrollment: false })
    renderPage()
    await screen.findByRole('heading', { level: 1, name: 'School year 2083' })
    expect(screen.queryByRole('button', { name: 'Close the year' })).not.toBeInTheDocument()
  })

  it('is offered on either permission, and does not need calendar:edit', async () => {
    servePlanner()
    serveSchool()
    Object.assign(perms, { calendar: false, grades: true, enrollment: false })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Close the year' }))
    expect(await screen.findByRole('dialog', { name: 'Close 2083' })).toBeInTheDocument()
  })

  it('sends no write until a step is applied inside the flow', async () => {
    const api = servePlanner()
    serveSchool()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Close the year' }))
    await screen.findByRole('dialog', { name: 'Close 2083' })
    expect(api.writes).toEqual([])
  })
})

describe('Close the year on a phone', () => {
  it('sits with the year status rows and opens the same flow', async () => {
    setPhone()
    servePlanner()
    serveSchool()
    renderPage()
    const status = await screen.findByLabelText('Year status')
    fireEvent.click(within(status).getByRole('button', { name: 'Close the year' }))
    expect(await screen.findByRole('dialog', { name: 'Close 2083' })).toBeInTheDocument()
  })
})
