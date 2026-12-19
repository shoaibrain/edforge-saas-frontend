/**
 * The Exams list (AC-11) over MSW, on the review school's scenarios
 * (`academics-exams-list:<state>`): one table led by the start date, presets by
 * stage, the next exam for leads, the earlier years, and the three personas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { getPageActions } from '@edforge/config/phone-chrome'

// The workspace MSW server and the review-school scenarios, loaded by a
// non-literal path so the academics typecheck does not pull in test-utils.
const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const YEAR = { yearId: '00000002-0000-4000-8000-000000000001', schoolId: SCHOOL, name: '2083', status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }
const EARLIER = [
  { ...YEAR, yearId: 'year-2082', name: '2082', status: 'closed', isCurrent: false, startDate: '2025-04-14', endDate: '2026-04-13' },
  { ...YEAR, yearId: 'year-2081', name: '2081', status: 'closed', isCurrent: false, startDate: '2024-04-13', endDate: '2025-04-13' },
]

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const navigate = vi.hoisted(() => vi.fn())
const toApp = vi.hoisted(() => vi.fn())
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.current, useParams: () => ({}) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
const schoolContext = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => schoolContext,
  onSchoolChange: () => () => undefined,
  navigateApp: toApp,
}))
const yearLabel = vi.hoisted(() => (y?: { name?: string } | null) => y?.name ?? '')
vi.mock('../../../hooks/useYearLabel', () => ({ useYearLabel: () => yearLabel }))

import { ExamsModule } from '../index'

type Persona = 'lead' | 'teacher' | 'reader'
const ROLE: Record<Persona, [string, string, string[]]> = {
  lead: ['Principal', 'TenantAdmin', []],
  teacher: ['Teacher', 'TenantUser', ['exams:view', 'exam-scores:enter']],
  reader: ['Counselor', 'TenantUser', ['exams:view']],
}

function renderAs(persona: Persona = 'lead') {
  const [role, globalRole, permissions] = ROLE[persona]
  const user = { id: 'user-1', globalRole, tenantId: 'tenant-review', assignments: { [SCHOOL]: role } } as unknown as UserIdentity
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: { [SCHOOL]: permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamsModule />, { wrapper })
}

function scenario(state: string, years: readonly unknown[] = [YEAR]) {
  server.use(
    http.get('*/schools/:schoolId/academic-years', () => HttpResponse.json({ items: years, hasMore: false })),
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-exams-list:${state}`),
  )
}

const examRows = () => screen.getAllByRole('row').filter((r) => r.hasAttribute('data-row-id'))
const names = () => examRows().map((r) => within(r).getAllByText(/exam|test/i)[0].textContent)

const realMatchMedia = window.matchMedia
function setWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: query === '(min-width: 1024px)' ? width >= 1024 : query.startsWith('(max-width: 767px)') ? width < 768 : false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

beforeEach(() => {
  setWidth(1440)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T05:15:00Z'))
  search.current = {}
  navigate.mockReset()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
  cleanup()
  server.resetHandlers()
})

describe('Exams list (AC-11)', () => {
  it('lists the year by stage, each row led by its start date in Bikram Sambat', async () => {
    scenario('default')
    renderAs('lead')
    expect(await screen.findByText('Academic year 2083 · 6 exams')).toBeInTheDocument()
    await screen.findAllByRole('row')
    expect(names()).toEqual(['Second terminal exam', 'Unit test 2', 'Unit test 2', 'First terminal exam', 'Unit test 1', 'Third terminal exam'])
    const first = examRows()[0]
    expect(within(first).getByText('5')).toBeInTheDocument()
    expect(within(first).getByText('Poush')).toBeInTheDocument()
    expect(within(first).getByText(/^Grades 1 to 9 · \d+ papers?$/)).toBeInTheDocument()
    expect(within(examRows()[2]).getByText('19 of 22 papers marked')).toBeInTheDocument()
    expect(within(examRows()[1]).getByText('Ready to publish')).toBeInTheDocument()
  })

  it('counts each stage on its preset and narrows the list to one', async () => {
    scenario('default')
    renderAs('lead')
    const published = await screen.findByRole('button', { name: /^Published\s*2$/ })
    expect(screen.getByRole('button', { name: /^All\s*6$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Marking\s*1$/ })).toBeInTheDocument()
    fireEvent.click(published)
    const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toMatchObject({ stage: 'published' })
  })

  it('shows only the published exams under the Published preset', async () => {
    search.current = { stage: 'published' }
    scenario('default')
    renderAs('lead')
    await screen.findByText('First terminal exam')
    expect(names()).toEqual(['First terminal exam', 'Unit test 1'])
  })

  it('offers the Cards view as Access does: the toggle keeps it in the address, and cards draw the exams', async () => {
    scenario('default')
    const { unmount } = renderAs('lead')
    await screen.findAllByRole('row')
    const views = screen.getByRole('radiogroup')
    const [list, cards] = within(views).getAllByRole('radio')
    expect(list).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(cards)
    const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toMatchObject({ view: 'cards' })
    unmount()
    search.current = { view: 'cards' }
    renderAs('lead')
    expect(await screen.findByText('Second terminal exam')).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup')).getAllByRole('radio')[1]).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('columnheader', { name: 'Papers' })).not.toBeInTheDocument()
    expect(screen.getAllByText('Published').length).toBeGreaterThan(0)
  })

  it('puts the next exam above the table for a lead, with Plan an exam', async () => {
    scenario('default')
    renderAs('lead')
    const next = await screen.findByRole('region', { name: /Second terminal exam starts in 4 days/ })
    expect(within(next).getByText('Next exam')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan an exam' })).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Date', 'Exam', 'Stage'])
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('on a phone, hands Plan an exam to the top bar as its one filled button (FS-7)', async () => {
    setWidth(390)
    scenario('default')
    renderAs('lead')
    await screen.findByText('Academic year 2083 · 6 exams')
    const actions = getPageActions()?.actions ?? []
    expect(actions).toEqual([expect.objectContaining({ label: 'Plan an exam', short: 'Plan exam', kind: 'filled' })])
    expect(screen.queryByRole('button', { name: /^Plan (an )?exam$/ })).not.toBeInTheDocument()
    actions[0].onPress()
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/new' }))
  })

  it('gives a teacher the marks they owe, Enter marks and the Needs my marks preset, and no planning', async () => {
    scenario('default')
    renderAs('teacher')
    await screen.findByText('Academic year 2083 · 6 exams')
    expect(await screen.findByRole('button', { name: /Needs my marks/ })).toBeInTheDocument()
    const marking = examRows()[2]
    expect(within(marking).getByText('3 marks left')).toBeInTheDocument()
    fireEvent.click(within(marking).getByRole('button', { name: 'Enter marks' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', search: { tab: 'marks' } }))
    expect(screen.queryByRole('button', { name: 'Plan an exam' })).not.toBeInTheDocument()
    expect(screen.queryByText('Next exam')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('gives a reader the stage and results, with no selection and no action', async () => {
    scenario('default')
    renderAs('reader')
    await screen.findByText('Academic year 2083 · 6 exams')
    await screen.findAllByRole('row')
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Date', 'Exam', 'Stage'])
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Plan an exam' })).not.toBeInTheDocument()
  })

  it('opens the quick look from ?sel with the next action', async () => {
    scenario('default')
    renderAs('lead')
    await screen.findAllByRole('row')
    const ready = examRows()[1].getAttribute('data-row-id')!
    cleanup()
    search.current = { sel: ready }
    scenario('default')
    renderAs('lead')
    const panel = await screen.findByRole('complementary')
    expect(within(panel).getByText('Unit test 2')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Publish results' })).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: /Open exam/ })).toBeInTheDocument()
  })

  it('says the year has no exams yet and offers to plan one', async () => {
    scenario('empty')
    renderAs('lead')
    expect(await screen.findByText('No exams this year yet')).toBeInTheDocument()
    expect(screen.getByText('Academic year 2083')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Plan an exam' })).toHaveLength(1)
    expect(screen.getByText('Dates')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument()
  })

  it('shows skeletons while the year loads, with no counts', async () => {
    scenario('loading')
    renderAs('lead')
    expect(await screen.findByText('Academic year 2083')).toBeInTheDocument()
    expect(document.querySelector('[data-list-state="loading"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /^All\s*\d/ })).not.toBeInTheDocument()
  })

  it('offers to try again when the list fails', async () => {
    scenario('error')
    renderAs('lead')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('says it is offline when the network is gone', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    scenario('offline')
    renderAs('lead')
    expect(await screen.findByText("You're offline. Showing what was loaded last.")).toBeInTheDocument()
    online.mockRestore()
  })

  it('refuses when the server answers 403, and goes back to Today', async () => {
    scenario('no-access')
    renderAs('lead')
    expect(await screen.findByText('Exams are run by teaching staff')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Back to Today/ }))
    expect(toApp).toHaveBeenCalledWith('/home')
  })

  it('refuses a role without exams and never reads the list', async () => {
    const asked: string[] = []
    const log = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname)
    server.events.on('request:start', log)
    scenario('default')
    const user = { id: 'user-1', globalRole: 'TenantUser', tenantId: 'tenant-review', assignments: { [SCHOOL]: 'Counselor' } } as unknown as UserIdentity
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: { [SCHOOL]: [] } }}>
          <ExamsModule />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Exams are run by teaching staff')).toBeInTheDocument()
    server.events.removeListener('request:start', log)
    expect(asked.filter((p) => p.endsWith('/academics/exams'))).toEqual([])
  })

  it('reads no exam pattern, terms, enrolment counts or grading policy: the list shows none of them (request budget)', async () => {
    const asked: string[] = []
    const log = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname)
    server.events.on('request:start', log)
    scenario('default')
    renderAs('lead')
    await screen.findByText('Academic year 2083 · 6 exams')
    server.events.removeListener('request:start', log)
    expect(asked.filter((p) => /exam-pattern|grading-periods|grading-policies|enrollments\/summary/.test(p))).toEqual([])
  })

  it('lists the earlier years below the big year, each opening its own exams', async () => {
    scenario('big', [YEAR, ...EARLIER])
    server.use(
      http.get('*/academics/exams', ({ request }) => {
        const year = new URL(request.url).searchParams.get('academicYearId')
        if (year === 'year-2082' || year === 'year-2081') {
          const n = year === 'year-2082' ? 21 : 19
          return HttpResponse.json({ items: Array.from({ length: n }, (_, i) => ({ examId: `${year}-${i}`, examName: `Old exam ${i}`, status: 'published', startDate: '2025-06-01', endDate: '2025-06-02', schoolId: SCHOOL, academicYearId: year, examType: 'unit_test', gradeLevels: ['1'], version: 1, createdAt: '', updatedAt: '' })), hasMore: false })
        }
        return undefined
      }),
    )
    renderAs('lead')
    expect(await screen.findByText('Academic year 2083 · 17 exams')).toBeInTheDocument()
    const earlier = await screen.findByRole('region', { name: 'Earlier years' })
    expect(await within(earlier).findByText('21 exams · all published')).toBeInTheDocument()
    expect(within(earlier).getByText('19 exams · all published')).toBeInTheDocument()
    fireEvent.click(within(earlier).getByRole('button', { name: /Academic year 2082/ }))
    const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toMatchObject({ year: 'year-2082' })
  })

  it('shows an earlier year when the address names it, with no planning and no next exam', async () => {
    search.current = { year: 'year-2082' }
    scenario('default', [YEAR, ...EARLIER])
    server.use(
      http.get('*/academics/exams', ({ request }) =>
        new URL(request.url).searchParams.get('academicYearId') === 'year-2082'
          ? HttpResponse.json({ items: [{ examId: 'old-1', examName: 'Old terminal exam', status: 'published', startDate: '2025-10-19', endDate: '2025-10-26', schoolId: SCHOOL, academicYearId: 'year-2082', examType: 'terminal', gradeLevels: ['1'], version: 1, createdAt: '', updatedAt: '' }], hasMore: false })
          : undefined,
      ),
    )
    renderAs('lead')
    expect(await screen.findByText('Academic year 2082 · 1 exam')).toBeInTheDocument()
    expect(await screen.findByText('Old terminal exam')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Plan an exam' })).not.toBeInTheDocument()
    expect(screen.queryByText('Next exam')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Earlier years' })).not.toBeInTheDocument()
  })
})
