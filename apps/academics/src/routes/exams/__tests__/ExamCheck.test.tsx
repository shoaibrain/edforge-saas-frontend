/**
 * Check marks (AC-10) over MSW, on the review school's scenarios
 * (`academics-exams-check-marks:<state>`): Second terminal exam in progress,
 * every paper by class from the enrolments and saved marks.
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
const { academicsScenario, MARKS_PAPER } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as {
  academicsScenario: (name: string) => HttpHandler[]
  MARKS_PAPER: { id: string }
}
const { REVIEW_EXAMS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { REVIEW_EXAMS: Array<{ id: string }> }
const EXAM = REVIEW_EXAMS[0].id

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
const flags = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => flags.on }))
const schoolContext = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => schoolContext, onSchoolChange: () => () => undefined, navigateApp: vi.fn() }))

import { ExamCheckModule } from '../$examId.check'

type Persona = 'lead' | 'parent' | 'teacher'
const ROLE: Record<Persona, [string, string, string[]]> = {
  lead: ['Principal', 'TenantAdmin', []],
  parent: ['Parent', 'TenantUser', []],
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
  return render(<ExamCheckModule />, { wrapper })
}

function scenario(state: string, own: HttpHandler[] = []) {
  server.use(
    ...own,
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, name: 'Scoggins Middle School', enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-exams-check-marks:${state}`),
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
  localStorage.clear()
  search.current = {}
  flags.on = true
  params.current = { examId: EXAM }
  navigate.mockReset()
  toast.success.mockClear()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  cleanup()
  server.resetHandlers()
})

describe('Check marks (AC-10)', () => {
  it('reads every paper by class: in, being marked, not started, with a lead sentence', async () => {
    scenario('default')
    renderAs('lead')
    expect(await screen.findByRole('heading', { level: 1, name: 'Check marks' })).toBeInTheDocument()
    const grid = await screen.findByRole('table', { name: 'Papers by class' }, { timeout: 5000 })
    expect(within(grid).getByRole('columnheader', { name: 'Class' })).toBeInTheDocument()
    expect(await within(grid).findByRole('button', { name: /^Science and technology, Grade 8: 23 of 36$/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(within(grid).getAllByText('Not started').length).toBeGreaterThan(0)
    expect(screen.getByText(/papers are in\. \d+ being marked and \d+ not started\./)).toBeInTheDocument()
  })

  it("a cell opens that class's mark ledger", async () => {
    scenario('default')
    renderAs('lead')
    fireEvent.click(await screen.findByRole('button', { name: /^Science and technology, Grade 8: 23 of 36$/ }, { timeout: 8000 }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId/marks', search: expect.objectContaining({ paper: MARKS_PAPER.id, grade: '8' }) }))
  })

  it('reminds the markers of classes with no marks, once, where the inbox flag is on', async () => {
    const bodies: Array<Record<string, unknown>> = []
    scenario('empty', [
      http.post('*/academics/approvals/nudges', async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json({ items: [] })
      }),
    ])
    renderAs('lead')
    const remind = await screen.findByRole('button', { name: /^Remind the markers of \d+ classes$/ }, { timeout: 8000 })
    fireEvent.click(remind)
    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ reason: 'marks_not_entered', examId: EXAM, sectionIds: expect.any(Array) })
    expect(await screen.findByRole('button', { name: 'Reminded today' })).toBeDisabled()
  })

  it('hides the reminder while the inbox flag is off', async () => {
    flags.on = false
    scenario('empty')
    renderAs('lead')
    await screen.findByRole('table', { name: 'Papers by class' }, { timeout: 8000 })
    expect(screen.queryByRole('button', { name: /^Remind/ })).not.toBeInTheDocument()
  })

  it('phone: one row per class with the next paper to look at', async () => {
    setWidth(390)
    scenario('default')
    renderAs('lead')
    expect(await screen.findByText(/^Science and technology · 23 of 36$/, undefined, { timeout: 8000 })).toBeInTheDocument()
  })

  it('a teacher is pointed back to entering marks', async () => {
    scenario('default')
    renderAs('teacher')
    expect((await screen.findAllByText("Checking marks is for the exam's coordinators")).length).toBeGreaterThan(0)
  })

  it('error: the exam could not be read, with a retry', async () => {
    scenario('error')
    renderAs('lead')
    expect(await screen.findByRole('button', { name: /Try again/ }, { timeout: 5000 })).toBeInTheDocument()
  })
})
