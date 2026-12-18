/**
 * The result sheet (AC-13) over MSW, on the review school's scenarios
 * (`academics-exams-results:<state>`): Unit test 2, Grade 8, 36 cards with
 * Mathematics missing for the seventh student.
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
const { REVIEW_EXAMS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { REVIEW_EXAMS: Array<{ id: string }> }
const { examDto } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as { examDto: (e: unknown) => Record<string, unknown> }
const examOf = () => examDto(REVIEW_EXAMS[1])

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

import { ExamResultsModule } from '../$examId.results'

type Persona = 'lead' | 'teacher' | 'coordinator'
const ROLE: Record<Persona, [string, string, string[]]> = {
  lead: ['Principal', 'TenantAdmin', []],
  teacher: ['Teacher', 'TenantUser', ['exams:view', 'exam-scores:enter']],
  coordinator: ['ExamCoordinator', 'TenantUser', ['exams:view', 'exams:transition', 'result-cards:view']],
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
  return render(<ExamResultsModule />, { wrapper })
}

function scenario(state: string, own: HttpHandler[] = []) {
  server.use(
    ...own,
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, name: 'Scoggins Middle School', enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-exams-results:${state}`),
  )
}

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
  params.current = { examId: REVIEW_EXAMS[1].id }
  navigate.mockReset()
  toast.success.mockClear()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
  cleanup()
  server.resetHandlers()
})

describe('Result sheet (AC-13)', () => {
  it('is the S-5 ledger with the report card beside it and Publish to families', async () => {
    scenario('default')
    renderAs('lead')
    expect(await screen.findByRole('heading', { level: 1, name: 'Unit test 2 results' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Stage' })).getByText('Results').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && /^36 students · /.test(el.textContent ?? ''))).toHaveTextContent('36 students · 179 of 180 marks in · Mathematics missing for 1')
    const grid = screen.getByRole('grid')
    for (const head of ['Student', 'GPA', 'Grade', 'Lowest subject', 'Result']) expect(within(grid).getByRole('columnheader', { name: new RegExp(head) })).toBeInTheDocument()
    expect(within(grid).getByText('Mathematics missing')).toBeInTheDocument()
    expect(within(grid).getByText('Failed 1')).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'Report card, as families will see it' })
    expect(within(card).getByRole('table', { name: 'Subjects' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish to 36 families' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Print report cards' })).toBeInTheDocument()
    expect(screen.queryByText(/Take back/)).not.toBeInTheDocument()
  })

  it('asks before publishing, with the same count of families', async () => {
    const writes: string[] = []
    scenario('confirm', [
      http.post('*/academics/result-cards', ({ request }) => {
        writes.push(new URL(request.url).search)
        return HttpResponse.json({ published: 36, alreadyPublished: 0, failed: [] })
      }),
    ])
    renderAs('lead')
    fireEvent.click(await screen.findByRole('button', { name: 'Publish to 36 families' }))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('Publish Unit test 2 results?')).toBeInTheDocument()
    expect(within(sheet).getByText(/can't be taken back/)).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Publish to 36 families' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /Not now|Cancel|Not yet/ })).toBeInTheDocument()
  })

  it('runs exams but cannot approve result cards: the sheet, and no Publish to families', async () => {
    scenario('default')
    renderAs('coordinator')
    expect(await screen.findByRole('heading', { level: 1, name: 'Unit test 2 results' })).toBeInTheDocument()
    expect(await screen.findByRole('grid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Publish to/ })).not.toBeInTheDocument()
  })

  it('a preset keeps the students who failed a subject', async () => {
    search.current = { show: 'failed' }
    scenario('default')
    renderAs('lead')
    const grid = await screen.findByRole('grid')
    await waitFor(() => expect(within(grid).getAllByRole('row')).toHaveLength(2))
    expect(within(grid).getByText('Failed 1')).toBeInTheDocument()
  })

  it('published: a notice with no Take back and no Publish', async () => {
    scenario('published')
    renderAs('lead')
    expect(await screen.findByText('Published to 36 families.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Publish to/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Take back/)).not.toBeInTheDocument()
  })

  it('with no cards draws the ledger shape and No marks are in yet', async () => {
    scenario('empty')
    renderAs('lead')
    expect(await screen.findByText('No marks are in yet')).toBeInTheDocument()
  })

  it('a failed build offers Try again', async () => {
    scenario('default', [
      http.get(`*/academics/exams/${REVIEW_EXAMS[1].id}`, () => HttpResponse.json({ ...examOf(), resultGenerationStatus: 'failed' })),
    ])
    renderAs('lead')
    expect((await screen.findAllByText('Results could not be built.')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(toast.info).toHaveBeenCalledWith('Rebuilding results: waiting on EdForge', expect.anything())
  })

  it('a teacher, who cannot read result cards, is told where results open', async () => {
    scenario('no-access')
    renderAs('teacher')
    expect(await screen.findByText("Results open here once they're published")).toBeInTheDocument()
  })

  it('loading and error states', async () => {
    scenario('loading')
    renderAs('lead')
    expect(await screen.findByText('Loading the exam…')).toBeInTheDocument()
    cleanup()
    server.resetHandlers()
    scenario('error')
    renderAs('lead')
    expect(await screen.findByText('Exam Not Found')).toBeInTheDocument()
  })
})
