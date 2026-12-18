/**
 * The exam page (AC-12) over MSW, on the review school's scenarios
 * (`academics-exams-exam:<state>`): the lifecycle card, the facts line, the
 * routine as day columns (a day strip on a phone), the next step on an exam
 * with no papers, and the loading, error and offline states.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { SECOND_TERMINAL } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { SECOND_TERMINAL: { id: string } }

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const params = vi.hoisted(() => ({ current: {} as Record<string, string> }))
const navigate = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(() => 'id'), warning: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.current, useParams: () => params.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
const schoolContext = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => schoolContext, onSchoolChange: () => () => undefined, navigateApp: vi.fn() }))

import { ExamDetailModule } from '../$examId'

type Persona = 'lead' | 'teacher'
const ROLE: Record<Persona, [string, string, string[]]> = {
  lead: ['Principal', 'TenantAdmin', []],
  teacher: ['Teacher', 'TenantUser', ['exams:view', 'exam-scores:enter']],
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
  return render(<ExamDetailModule />, { wrapper })
}

function scenario(state: string, own: HttpHandler[] = []) {
  server.use(
    ...own,
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, name: 'Scoggins Middle School', enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-exams-exam:${state}`),
  )
}

const facts = () => screen.getByText((_, el) => el?.tagName === 'P' && /^\d+ papers? · /.test(el.textContent ?? ''))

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
  params.current = { examId: SECOND_TERMINAL.id }
  navigate.mockReset()
  toast.success.mockClear()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
  cleanup()
  server.resetHandlers()
})

describe('Exam page (AC-12)', () => {
  it('shows the lifecycle, the facts and the routine as day columns', async () => {
    scenario('default')
    renderAs('lead')
    expect(await screen.findByRole('heading', { level: 1, name: 'Second terminal exam' })).toBeInTheDocument()
    expect(screen.getByText('Grades 1 to 9', { exact: false })).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'Stage' })
    expect(within(steps).getByText('Scheduled').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText('Each paper opens for marks once it is sat')).toBeInTheDocument()
    const sunday = await screen.findByRole('region', { name: 'Sunday, 5 Poush · 20 December' })
    expect(within(sunday).getByText('English · Grade 6')).toBeInTheDocument()
    expect(within(sunday).getAllByRole('listitem')).toHaveLength(9)
    expect(screen.getByRole('region', { name: 'Thursday, 9 Poush · 24 December' })).toBeInTheDocument()
    expect(screen.getAllByRole('region').filter((r) => r.hasAttribute('data-routine-day'))).toHaveLength(5)
    expect(facts()).toHaveTextContent('31 papers · 9 classes · 5 to 12 Poush')
    expect(within(sunday).getAllByText('7:00 AM').length).toBeGreaterThan(0)
    expect(within(sunday).getAllByText('Full marks 100').length).toBe(9)
    expect(screen.getByRole('button', { name: 'Print routine' })).toBeInTheDocument()
    expect(screen.queryByText(/setter/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Hall/)).not.toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('on a phone is a day strip: choosing a day shows its papers', async () => {
    setWidth(390)
    scenario('default')
    renderAs('lead')
    const strip = await screen.findByRole('group', { name: 'Exam days' })
    const days = within(strip).getAllByRole('button')
    expect(days).toHaveLength(5)
    expect(days[0]).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('English · Grade 6')).toBeInTheDocument()
    fireEvent.click(within(strip).getByRole('button', { name: 'Tuesday, 7 Poush · 22 December' }))
    expect(screen.getByText('Mathematics · Grade 7')).toBeInTheDocument()
    expect(screen.queryByText('English · Grade 6')).not.toBeInTheDocument()
  })

  it('gives a teacher the routine with no next step to schedule and no papers to change', async () => {
    scenario('default')
    renderAs('teacher')
    await screen.findByRole('region', { name: 'Sunday, 5 Poush · 20 December' })
    expect(screen.queryByText('Each paper opens for marks once it is sat')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Start the exam|Schedule/ })).not.toBeInTheDocument()
  })

  it('a new exam with no papers offers to add one for every course, then reads the papers again', async () => {
    const posted: string[] = []
    let added = false
    scenario('empty', [
      http.post('*/academics/exams/:examId/courses', async ({ request }) => {
        posted.push(((await request.json()) as { courseId: string }).courseId)
        added = true
        return HttpResponse.json({ examCourseId: `ec-${posted.length}` }, { status: 201 })
      }),
    ])
    renderAs('lead')
    expect(await screen.findByRole('heading', { name: 'Add the papers' })).toBeInTheDocument()
    expect(facts()).toHaveTextContent('0 papers · 9 classes · 5 to 12 Poush')
    const add = await screen.findByRole('button', { name: 'Add 42 papers from courses' })
    expect(screen.getByRole('button', { name: 'Add one paper' })).toBeInTheDocument()
    let reads = 0
    server.use(http.get('*/academics/exams/:examId/courses', () => {
      reads += 1
      return HttpResponse.json({ items: [], hasMore: false })
    }))
    fireEvent.click(add)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('42 papers added'))
    expect(added).toBe(true)
    expect(new Set(posted).size).toBe(42)
    await waitFor(() => expect(reads).toBeGreaterThan(0))
  })

  it('tells a teacher the papers are still being added on an exam with none', async () => {
    scenario('empty')
    renderAs('teacher')
    expect(await screen.findByText("The exam coordinator is still adding the papers. Yours show here once they're in.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /papers from courses/ })).not.toBeInTheDocument()
  })

  it('shows the loading state while the exam is read', async () => {
    scenario('loading')
    renderAs('lead')
    expect(await screen.findByText('Loading the exam…')).toBeInTheDocument()
  })

  it.each(['error', 'offline'])('says the exam could not be opened when the read fails (%s)', async (state) => {
    scenario(state)
    renderAs('lead')
    expect(await screen.findByText('Exam Not Found')).toBeInTheDocument()
  })
})
