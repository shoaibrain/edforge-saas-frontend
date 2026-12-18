/**
 * Plan an exam (AC-13) over MSW, on the review school's scenarios
 * (`academics-exams-new:<state>`): the year before the Second terminal exam
 * was made, with the second term's 31 course offerings.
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

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const navigate = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(() => 'id'), warning: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({}), useBlocker: () => ({ status: 'idle' }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => true }))
const schoolContext = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }))
vi.mock('@edforge/config/school-context-channel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), getSchoolContext: () => schoolContext, onSchoolChange: () => () => undefined, navigateApp: vi.fn() }))

import { ExamCreatePage } from '../new'

type Persona = 'admin' | 'principal' | 'vice' | 'teacher'
const LEAD = ['exams:view', 'exams:create', 'exams:edit', 'exams:manage', 'courses:view', 'calendar:view']
const ROLE: Record<Persona, [string, string, string[]]> = {
  admin: ['Principal', 'TenantAdmin', []],
  principal: ['Principal', 'TenantUser', LEAD],
  vice: ['VicePrincipal', 'TenantUser', LEAD],
  teacher: ['Teacher', 'TenantUser', ['exams:view', 'exam-scores:enter']],
}

function renderAs(persona: Persona = 'admin') {
  const [role, globalRole, permissions] = ROLE[persona]
  const user = { id: 'user-1', globalRole, tenantId: 'tenant-review', assignments: { [SCHOOL]: role } } as unknown as UserIdentity
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: { [SCHOOL]: permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamCreatePage />, { wrapper })
}

function scenario(state: string, own: HttpHandler[] = []) {
  server.use(
    ...own,
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, name: 'Scoggins Middle School', enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-exams-new:${state}`),
  )
}

const realMatchMedia = window.matchMedia
function setWidth(width: number) {
  window.matchMedia = ((query: string) => ({
    matches: query === '(min-width: 1024px)' ? width >= 1024 : query.startsWith('(max-width: 767px)') ? width < 768 : query === '(pointer: fine)' ? width >= 1024 : false,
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
  navigate.mockReset()
  toast.success.mockClear()
  toast.error.mockClear()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
  cleanup()
  server.resetHandlers()
})

const addPapers = async () => fireEvent.click(await screen.findByRole('button', { name: 'Add 31 papers from courses' }, { timeout: 5000 }))

describe('Plan an exam (AC-13)', () => {
  it.each(['admin', 'principal', 'vice'] as const)('suggests the next exam in the term for the %s, with every grade that has courses', async (persona) => {
    scenario('default')
    renderAs(persona)
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan an exam' })).toBeInTheDocument()
    expect(await screen.findByText('Second terminal exam · Second term', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('All 9 grades')).toBeInTheDocument()
    const grades = screen.getByRole('group', { name: 'Grades sitting the exam' })
    expect(within(grades).getAllByRole('button')).toHaveLength(9)
    expect(within(grades).getByRole('button', { name: 'Grade 9' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/board exam/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/how papers are sat/i)).not.toBeInTheDocument()
  })

  it('lays one subject per school day from 5 Poush, and names the closed days a moved subject skips', async () => {
    scenario('default')
    renderAs('admin')
    await addPapers()
    const day = (subject: string) => screen.getByRole('button', { name: `Day for ${subject}` })
    expect(['English', 'Nepali', 'Mathematics', 'Science', 'Social Studies'].map((s) => day(s).textContent)).toEqual([
      expect.stringContaining('5 Poush'),
      expect.stringContaining('6 Poush'),
      expect.stringContaining('7 Poush'),
      expect.stringContaining('8 Poush'),
      expect.stringContaining('9 Poush'),
    ])
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    fireEvent.click(day('Social Studies'))
    const options = await screen.findAllByRole('option')
    expect(options.some((o) => /10 Poush|11 Poush/.test(o.textContent ?? ''))).toBe(false)
    fireEvent.click(options.find((o) => /12 Poush/.test(o.textContent ?? ''))!)
    await waitFor(() => expect(day('Social Studies')).toHaveTextContent('12 Poush'))
    expect(day('English')).toHaveTextContent('5 Poush')
    expect(screen.getByRole('note')).toHaveTextContent(/10 Poush is Christmas Day.*11 Poush is a day off, so no papers fall on them\./)
  })

  it('schedules: one exam, 31 papers with their days, then the status', async () => {
    const exams: Array<Record<string, unknown>> = []
    const papers: Array<Record<string, unknown>> = []
    const statuses: string[] = []
    scenario('default', [
      http.post('*/academics/exams', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        exams.push(body)
        return HttpResponse.json({ ...body, examId: 'new-exam', status: 'draft', version: 1, createdAt: '2026-12-16T05:15:00Z', updatedAt: '2026-12-16T05:15:00Z' }, { status: 201 })
      }),
      http.post('*/academics/exams/:examId/courses', async ({ request, params }) => {
        const body = (await request.json()) as Record<string, unknown>
        papers.push(body)
        return HttpResponse.json({ ...body, examCourseId: `p${papers.length}`, examId: params.examId, version: 1 }, { status: 201 })
      }),
      http.patch('*/academics/exams/:examId/status', async ({ request }) => {
        statuses.push(((await request.json()) as { targetStatus: string }).targetStatus)
        return HttpResponse.json({ examId: 'new-exam', status: 'scheduled', version: 2 })
      }),
    ])
    renderAs('admin')
    await addPapers()
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule 31 papers' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', params: { examId: 'new-exam' } })), { timeout: 10_000 })
    expect(exams).toHaveLength(1)
    expect(exams[0]).toMatchObject({ examName: 'Second terminal exam', examType: 'terminal', startDate: '2026-12-20', endDate: '2026-12-24' })
    expect(papers).toHaveLength(31)
    expect(papers.every((p) => typeof p.sittingDate === 'string' && String(p.sittingDate) >= '2026-12-20' && String(p.sittingDate) <= '2026-12-24')).toBe(true)
    expect(statuses).toEqual(['scheduled'])
  })

  it('retries only the papers that failed, on the same exam', async () => {
    const created: string[] = []
    let failOnce = true
    let posts = 0
    scenario('default', [
      http.post('*/academics/exams', async ({ request }) => {
        created.push('exam')
        const body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...body, examId: 'new-exam', status: 'draft', version: 1 }, { status: 201 })
      }),
      http.post('*/academics/exams/:examId/courses', async ({ request }) => {
        posts += 1
        const body = (await request.json()) as Record<string, unknown>
        if (failOnce && posts === 3) {
          failOnce = false
          return HttpResponse.json({ statusCode: 500, message: 'Something went wrong' }, { status: 500 })
        }
        return HttpResponse.json({ ...body, examCourseId: `p${posts}`, examId: 'new-exam', version: 1 }, { status: 201 })
      }),
    ])
    renderAs('admin')
    await addPapers()
    fireEvent.click(await screen.findByRole('button', { name: 'Keep as draft' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("1 paper didn't save. Try again to add it."), { timeout: 10_000 })
    expect(navigate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep as draft' }))
    await waitFor(() => expect(navigate).toHaveBeenCalled(), { timeout: 10_000 })
    expect(created).toEqual(['exam'])
    expect(posts).toBe(32)
  })

  it('shows the loading skeleton', async () => {
    scenario('loading')
    renderAs('admin')
    expect(await screen.findByRole('status', { name: 'Opening the plan…' })).toBeInTheDocument()
  })

  it('says the plan could not be read, with Try again', async () => {
    scenario('error')
    renderAs('admin')
    expect(await screen.findByText("The calendar couldn't be read, so dates can't be checked", {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('refuses a teacher, and a school that answers 403', async () => {
    scenario('default')
    renderAs('teacher')
    expect(await screen.findByText("Exams are planned by the principal's office")).toBeInTheDocument()
    cleanup()
    scenario('no-access')
    renderAs('admin')
    expect(await screen.findByText("Exams are planned by the principal's office", {}, { timeout: 5000 })).toBeInTheDocument()
  })
  describe('when the year has no exam left to plan', () => {
    const finished = async () => {
      const { examDto } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as { examDto: (e: unknown) => Record<string, unknown> }
      const { REVIEW_EXAMS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as { REVIEW_EXAMS: readonly unknown[] }
      const { gradingPeriods } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as { gradingPeriods: () => { termId: string }[] }
      const terms = gradingPeriods()
      const steps = terms.flatMap((t, i) => [
        ['unit_test', 'Unit test'],
        ...(i === terms.length - 1 ? [['pre_board', 'Pre-board exam'], ['final', 'Final exam']] : [['terminal', 'Terminal exam']]),
      ].map(([examType, label]) => ({ termId: t.termId, examType, label })))
      const rows = steps.map((st, i) => ({
        ...examDto(REVIEW_EXAMS[0]),
        examId: `00000009-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`,
        examName: `${st.label} ${i + 1}`,
        examType: st.examType,
        termId: st.termId,
        startDate: `2026-0${(i % 9) + 1}-10`,
        endDate: `2026-0${(i % 9) + 1}-12`,
        status: 'published',
      }))
      return http.get('*/academics/exams', ({ request }) => {
        const url = new URL(request.url)
        return HttpResponse.json({ items: rows, hasMore: false, total: rows.length, limit: Number(url.searchParams.get('limit') ?? 100) })
      })
    }

    it('says nothing is next and leaves the type and the term for the user to choose', async () => {
      scenario('default', [await finished()])
      renderAs('admin')
      expect(await screen.findByText("No exam is left in this year's pattern. Choose the type and term for this one.", {}, { timeout: 5000 })).toBeInTheDocument()
      for (const group of ['Kind of exam', 'Term']) {
        for (const b of within(screen.getByRole('group', { name: group })).getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false')
      }
      expect(screen.getByText("Choose the exam's type and term first.")).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Add \d+ papers/ })).not.toBeInTheDocument()
    })

    it('starts the papers today or later in a term still running, never on a past day', async () => {
      scenario('default', [await finished()])
      renderAs('admin')
      await screen.findByText("No exam is left in this year's pattern. Choose the type and term for this one.", {}, { timeout: 5000 })
      fireEvent.click(within(screen.getByRole('group', { name: 'Kind of exam' })).getByRole('button', { name: 'Terminal exam' }))
      fireEvent.click(within(screen.getByRole('group', { name: 'Term' })).getByRole('button', { name: 'Second term' }))
      fireEvent.click(await screen.findByRole('button', { name: /^Add \d+ papers/ }, { timeout: 5000 }))
      const days = screen.getAllByRole('button', { name: /^Day for / }).map((b) => b.textContent ?? '')
      expect(days.length).toBeGreaterThan(0)
      expect(days[0]).toContain('Poush')
      expect(days.join(' ')).not.toMatch(/Bhadra|Ashwin|Kartik|Mangsir/)
    })

    it('puts no paper on a day in a term that has already ended', async () => {
      scenario('default', [await finished()])
      renderAs('admin')
      await screen.findByText("No exam is left in this year's pattern. Choose the type and term for this one.", {}, { timeout: 5000 })
      fireEvent.click(within(screen.getByRole('group', { name: 'Kind of exam' })).getByRole('button', { name: 'Unit test' }))
      fireEvent.click(within(screen.getByRole('group', { name: 'Term' })).getByRole('button', { name: 'First term' }))
      fireEvent.click(await screen.findByRole('button', { name: /^Add \d+ papers/ }, { timeout: 5000 }))
      expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent('The papers run past the end of First term.')
      expect(screen.queryAllByRole('button', { name: /^Day for / }).every((b) => !/Ashadh|Shrawan|Bhadra/.test(b.textContent ?? ''))).toBe(true)
    })
  })
})
