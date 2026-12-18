/// <reference types="@testing-library/jest-dom" />
/**
 * The Academics overview (AC-15) over the review school: the road to the
 * second terminal exam, Attendance today as the Register, Also waiting, and
 * the first set-up steps of a school with no classes.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SetupServerApi } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as {
  academicsScenario: (name: string) => Parameters<SetupServerApi['use']>
}
const { setPhone, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; resetViewport: () => void }

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const who = vi.hoisted(() => ({ role: 'Principal', lead: true, flags: true, deny: new Set<string>() }))
const navigate = vi.hoisted(() => vi.fn())
const navigateApp = vi.hoisted(() => vi.fn())

vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  const allowed = (resource: string) => !who.deny.has(resource)
  const check = ({ action, resource }: { action: string; resource: string }) => allowed(resource) && (who.lead || action === 'view')
  return {
    usePermission: (_a: string, resource: string) => allowed(resource),
    usePermissionCheck: () => check,
    useResourcePermissions: (resource: string) => ({ create: who.lead && allowed(resource), edit: who.lead, view: allowed(resource) }),
    useIsSchoolLead: () => who.lead,
    useAcadFlag: () => who.flags,
    ABACContext: createContext({
      get user() {
        return { globalRole: 'User', tenantId: 'tenant-review', assignments: { [SCHOOL]: who.role }, schoolRoles: { [SCHOOL]: [who.role] } }
      },
      isFullAccess: false,
    }),
  }
})
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
const context = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => context,
  onSchoolChange: () => () => undefined,
  navigateApp,
}))

import { OverviewToday } from '../OverviewToday'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <OverviewToday />
    </QueryClientProvider>,
  )
}
const scenario = (state: string) => server.use(...academicsScenario(`academics-overview-overview:${state}`))
const asked: string[] = []
const log = ({ request }: { request: Request }) => void asked.push(`${request.method} ${new URL(request.url).pathname}`)

describe('Academics overview (AC-15) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T04:35:00.000Z'))
    Object.assign(who, { role: 'Principal', lead: true, flags: true, deny: new Set() })
    navigate.mockReset()
    navigateApp.mockReset()
    asked.length = 0
    server.events.on('request:start', log)
  })
  afterEach(() => {
    server.events.removeListener('request:start', log)
    cleanup()
    resetViewport()
    vi.useRealTimers()
  })

  it('default: the road to the second terminal exam, with the marks still owed pinned to today', async () => {
    scenario('default')
    renderPage()
    const card = await screen.findByRole('region', { name: 'Road to the second terminal exam' })
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('4 days to the second terminal exam.1 thing stands in the way.')
    const strip = within(card).getByRole('img')
    await waitFor(() => expect(strip.getAttribute('aria-label')).toMatch(/School is closed on 15 Poush.* for Tamu Lhosar/))
    expect(strip.getAttribute('aria-label')).toMatch(/The exam runs .*5 Poush.* to .*12 Poush/)
    expect(card.querySelector('[data-now]')).toHaveTextContent('1')
    expect(card.querySelector('[data-day="2026-12-19"]')).toHaveAttribute('data-off')
    expect(card.querySelector('[data-band="exam"]')).toHaveTextContent('Second terminal exam')
    expect(card.querySelector('[data-band="closed"]')).toHaveTextContent('Tamu Lhosar')
    const blocker = within(within(card).getByRole('list', { name: 'What stands in the way' })).getByRole('listitem')
    expect(blocker).toHaveTextContent('Unit test 2: 3 papers still need marks')
    expect(blocker).toHaveTextContent('19 of 22 papers marked · Grades 1 to 5')
    expect(blocker).toHaveTextContent('Today')
    fireEvent.click(within(blocker).getByRole('button', { name: 'See the 3 papers' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', search: { tab: 'marks', marks: 'todo' } }))
    expect(screen.getByRole('heading', { level: 1, name: 'Academics' })).toBeInTheDocument()
    expect(screen.getByText(/Wednesday, 1 Poush 2083/)).toBeInTheDocument()
  })

  it('default: Attendance today names the two classes still waiting, and Remind reaches their teacher', async () => {
    scenario('default')
    server.use(http.post('/api/messages/staff', () => HttpResponse.json({ sendId: 's1' }, { status: 201 })))
    renderPage()
    const section = await waitFor(() => {
      const el = document.querySelector('[data-attendance-today]')
      if (!el) throw new Error('no register yet')
      return el as HTMLElement
    })
    expect(section).toHaveTextContent('16 of 18 classes marked. 4 B (Nabin Rai) and 7 B (Sita Gurung) are still waiting.')
    expect(section).toHaveTextContent(/As of/)
    const board = within(section).getByRole('list', { name: 'Attendance today' })
    const grade4 = board.querySelector('[data-register-row="4"]') as HTMLElement
    expect(grade4).toHaveAttribute('data-waiting')
    expect(grade4).toHaveTextContent('Not yet')
    expect(board.querySelectorAll('[data-waiting]')).toHaveLength(2)
    fireEvent.click(within(grade4).getByRole('button', { name: 'Remind Nabin Rai about 4 B' }))
    await waitFor(() => expect(within(grade4).getByText('Reminded')).toBeInTheDocument())
    expect(asked).toContain('POST /api/messages/staff')
  })

  it('default: results ready to publish wait under the register', async () => {
    scenario('default')
    renderPage()
    const also = await waitFor(() => {
      const el = document.querySelector('[data-also-waiting]')
      if (!el) throw new Error('not yet')
      return el as HTMLElement
    })
    expect(within(also).getByRole('heading', { name: 'Also waiting' })).toBeInTheDocument()
    expect(also).toHaveTextContent('Unit test 2 results are ready to publish')
    expect(also).toHaveTextContent('Grades 6 to 8')
    fireEvent.click(within(also).getByRole('button', { name: 'Check and publish' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', search: { tab: 'cards' } }))
  })

  it('reads each source once, never one read per class or per paper', async () => {
    scenario('default')
    renderPage()
    await screen.findByRole('region', { name: /Road to/ })
    await waitFor(() => expect(document.querySelector('[data-also-waiting]')).not.toBeNull())
    expect(asked.filter((a) => a.includes('/scores')).length).toBe(0)
    expect(asked.filter((a) => /\/sections\/[^/]+$/.test(a)).length).toBe(0)
    expect(asked.filter((a) => a.endsWith('/attendance/school-calendar')).length).toBe(1)
  })

  it('empty: a new school sees its first set-up step', async () => {
    scenario('empty')
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Add your classes' })).toBeInTheDocument()
    expect(screen.getByText(/0 of 3 done/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add classes' }))
    expect(navigateApp).toHaveBeenCalledWith('/academics/setup/classes')
    fireEvent.click(screen.getByRole('link', { name: 'See all steps' }))
    expect(navigateApp).toHaveBeenCalledWith('/academics/setup')
    expect(screen.queryByRole('region', { name: /Road to/ })).not.toBeInTheDocument()
  })

  it('big: the larger review school still draws every grade on the board', async () => {
    scenario('big')
    renderPage()
    const board = await screen.findByRole('list', { name: 'Attendance today' })
    expect(board.querySelectorAll('[data-register-row]')).toHaveLength(13)
    expect(board.querySelectorAll('[data-waiting]')).toHaveLength(2)
  })

  it('loading: the page waits on its reads and draws no figure', async () => {
    scenario('loading')
    renderPage()
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull())
    expect(screen.queryByRole('region', { name: /Road to/ })).not.toBeInTheDocument()
  })

  it('error: says the overview could not load and offers Try again', async () => {
    scenario('error')
    renderPage()
    expect(await screen.findByText("Today's Academics couldn't load")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('offline: a read that cannot reach the server shows the error card, not made-up figures', async () => {
    scenario('offline')
    renderPage()
    expect(await screen.findByText("Today's Academics couldn't load")).toBeInTheDocument()
    expect(document.querySelector('[data-attendance-today]')).toBeNull()
  })

  it('no-access: a role without exams or attendance sees neither the road nor the register', async () => {
    scenario('no-access')
    Object.assign(who, { role: 'Staff', lead: false, deny: new Set(['exams', 'attendance', 'scheduling']) })
    renderPage()
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
    expect(screen.queryByRole('region', { name: /Road to/ })).not.toBeInTheDocument()
    expect(document.querySelector('[data-attendance-today]')).toBeNull()
    expect(asked.some((a) => a.includes('/exams'))).toBe(false)
  })

  it('teacher: the road without the school-wide register or Remind', async () => {
    scenario('default')
    Object.assign(who, { role: 'Teacher', lead: false })
    renderPage()
    expect(await screen.findByRole('region', { name: /Road to/ })).toBeInTheDocument()
    expect(document.querySelector('[data-attendance-today]')).toBeNull()
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('on a phone, the register is a table of grades and sections', async () => {
    setPhone()
    scenario('default')
    renderPage()
    const table = await screen.findByRole('table', { name: 'Attendance today' })
    const heads = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim())
    expect(heads).toEqual(['Grade', 'Section A', 'Section B'])
    const card = screen.getByRole('region', { name: /Road to/ })
    expect(card.querySelectorAll('[data-day]')).toHaveLength(12)
    expect(card.querySelector('[data-band="closed"]')).toBeNull()
  })

  it('on a phone, the road and the register land in one frame: nothing pops in above what is drawn (UAT F3)', async () => {
    setPhone()
    let release = () => undefined as void
    const held = new Promise<void>((r) => (release = r))
    // Falls through to the scenario's answer once released.
    server.use(http.get('*/attendance/overview', async () => void (await held)), ...academicsScenario('academics-overview-overview:default'))
    renderPage()
    await waitFor(() => expect(asked.some((a) => a.endsWith('/attendance/overview'))).toBe(true))
    await new Promise((r) => setTimeout(r, 100))
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByRole('region', { name: /Road to/ })).not.toBeInTheDocument()
    expect(document.querySelector('[data-attendance-today]')).toBeNull()
    release()
    const road = await screen.findByRole('region', { name: /Road to/ })
    expect(road).toBeInTheDocument()
    expect(document.querySelector('[data-attendance-today]')).not.toBeNull()
  })
})
