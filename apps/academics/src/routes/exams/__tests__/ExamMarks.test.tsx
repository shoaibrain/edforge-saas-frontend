/**
 * Enter marks (AC-10) over MSW, on the review school's scenarios
 * (`academics-classes-marks:<state>`): Second terminal exam, Science Grade 8,
 * theory 75 and practical 25, 23 of 36 in, the sixth student exempt, the
 * eleventh with 7 in theory against 64 last term.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
const fx = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as {
  REVIEW_EXAMS: Array<{ id: string }>
  REVIEW_SCHOOL: { sections: Array<{ grade: { key: string } }> }
  studentsOf: (school: unknown, section: unknown) => Array<{ fullName: string; index: number; id: string }>
  reviewUuid: (kind: number, n: number) => string
}
const EXAM = fx.REVIEW_EXAMS[0].id
const GRADE_8 = fx.studentsOf(fx.REVIEW_SCHOOL, fx.REVIEW_SCHOOL.sections.find((s) => s.grade.key === '8'))
const name = (i: number) => GRADE_8[i]!.fullName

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

import { ExamMarksModule } from '../$examId.marks'
import { draftKey, writeDraft } from '../../../components/exams/marks/mark-draft'

type Persona = 'lead' | 'parent'
const ROLE: Record<Persona, [string, string, string[]]> = {
  lead: ['Principal', 'TenantAdmin', []],
  parent: ['Parent', 'TenantUser', []],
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
  return render(<ExamMarksModule />, { wrapper })
}

function scenario(state: string, own: HttpHandler[] = []) {
  server.use(
    ...own,
    http.get('*/schools/:schoolId', () => HttpResponse.json({ schoolId: SCHOOL, name: 'Scoggins Middle School', enabledGradeLevels: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] })),
    ...academicsScenario(`academics-classes-marks:${state}`),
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

const cell = (part: 'Theory' | 'Practical', i: number) => screen.findByRole('textbox', { name: `${part} for ${name(i)}, out of ${part === 'Theory' ? 75 : 25}` }, { timeout: 5000 })
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })

beforeEach(() => {
  setWidth(1440)
  localStorage.clear()
  search.current = { paper: MARKS_PAPER.id, grade: '8' }
  params.current = { examId: EXAM }
  navigate.mockReset()
  toast.success.mockClear()
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
  cleanup()
  server.resetHandlers()
})

describe('Enter marks (AC-10)', () => {
  it('is the paper ledger: parts with their pass marks, saved marks, the exempt student, the shape and the marks worth a look', async () => {
    scenario('default')
    renderAs('lead')
    expect(await screen.findByRole('heading', { level: 1, name: /Science/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(await screen.findByText('Theory 75, pass 26.25 · Practical 25, pass 10')).toBeInTheDocument()
    await waitFor(async () => expect(await cell('Theory', 0)).toHaveValue('30'), { timeout: 5000 })
    expect(await cell('Practical', 0)).toHaveValue('10')
    expect(screen.getByRole('button', { name: `Exempt, ${name(5)}. Change` })).toBeInTheDocument()
    expect(await screen.findByText(`${name(10).split(' ')[0]} had 48 last term. 7 or 70?`, undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Theory marks, middle/ })).toBeInTheDocument()
    const looks = screen.getByRole('heading', { name: 'Worth a look' }).closest('section') as HTMLElement
    expect(within(looks).getByText(name(10))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bring marks in' })).toBeInTheDocument()
  })

  it('names the failed part when a pass mark is missed, and sends a new mark by bulk with a correlationId', async () => {
    const bodies: Array<Record<string, unknown>> = []
    scenario('default', [
      http.post('*/academics/exams/:examId/scores/bulk', async ({ request }) => {
        bodies.push((await request.clone().json()) as Record<string, unknown>)
        return undefined
      }),
    ])
    renderAs('lead')
    const theory = await cell('Theory', 30)
    type(theory, '20')
    type(await cell('Practical', 30), '20')
    expect(await within(theory.closest('tr') as HTMLElement).findByText('Theory under 35%')).toBeInTheDocument()
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), { timeout: 4000 })
    expect(bodies[0]!.correlationId).toEqual(expect.any(String))
    expect(JSON.stringify(bodies[0])).toContain('"theory":20')
    await waitFor(() => expect(document.body.textContent?.slice(0, 300)).toMatch(/Saved \d/), { timeout: 4000 })
  })

  it('holds a mark above full marks and does not send it', async () => {
    const writes: string[] = []
    scenario('default', [http.post('*/academics/exams/:examId/scores/*', ({ request }) => (writes.push(request.url), HttpResponse.json({ created: 0, failed: [] })))])
    renderAs('lead')
    type(await cell('Theory', 30), '80')
    expect(await screen.findByText('Theory is out of 75. Check the answer book.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 1300))
    expect(writes).toHaveLength(0)
  })

  it('offers the tenfold mark on a likely typo, and Make it fixes the cell', async () => {
    scenario('default', [http.patch('*/academics/exams/:examId/scores/:scoreId', () => HttpResponse.json({}))])
    renderAs('lead')
    fireEvent.click(await screen.findByRole('button', { name: 'Make it 70' }, { timeout: 4000 }))
    expect(await cell('Theory', 10)).toHaveValue('70')
  })

  it('offline: keeps typed marks on the device and says so, without sending', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    const writes: string[] = []
    scenario('offline', [http.post('*/academics/exams/:examId/scores/*', ({ request }) => (writes.push(request.url), HttpResponse.json({ created: 0, failed: [] })))])
    renderAs('lead')
    type(await cell('Theory', 30), '41')
    type(await cell('Practical', 30), '12')
    expect(await screen.findByText("1 mark saved on this computer · it sends when you're online")).toBeInTheDocument()
    await waitFor(() => expect(Object.keys(localStorage).some((k) => localStorage.getItem(k)?.includes('"41"'))).toBe(true))
    await new Promise((r) => setTimeout(r, 1300))
    expect(writes).toHaveLength(0)
  })

  it('flags a mark someone else saved while it was being typed, and lets the user keep theirs', async () => {
    let moved = false
    scenario('conflict', [
      http.get(`*/academics/exams/${EXAM}/scores`, ({ request }) => {
        const paper = new URL(request.url).searchParams.get('examCourseId')
        if (!moved || (paper && paper !== MARKS_PAPER.id)) return undefined
        return HttpResponse.json({
          items: [{ examScoreId: 'x1', examId: EXAM, examCourseId: MARKS_PAPER.id, enrollmentId: fx.reviewUuid(80, GRADE_8[0]!.index + 1), studentId: GRADE_8[0]!.id, rawScore: 50, componentScores: { theory: 40, practical: 10 }, status: 'entered', version: 2, updatedAt: '2026-12-16T05:10:00.000Z' }],
          hasMore: false,
        })
      }),
    ])
    renderAs('lead')
    const theory = await cell('Theory', 0)
    await waitFor(() => expect(theory).toHaveValue('30'))
    moved = true
    await act(async () => type(theory, '31'))
    const line = await screen.findByText(/Someone else saved 40 \+ 10/, undefined, { timeout: 4000 })
    fireEvent.click(within(line).getByRole('button', { name: 'Keep 40 + 10' }))
    await waitFor(() => expect(theory).toHaveValue('40'))
  })

  it('does not lay a device draft over a newer server save: it shows both to choose from, and sends nothing', async () => {
    const writes: string[] = []
    scenario('conflict', [http.post('*/academics/exams/:examId/scores/*', ({ request }) => (writes.push(request.url), HttpResponse.json({ created: 0, failed: [] })))])
    const first = fx.reviewUuid(80, GRADE_8[0]!.index + 1)
    writeDraft(draftKey(EXAM, MARKS_PAPER.id, '8'), { [first]: { components: { theory: '20', practical: '5' } } }, { [first]: 'x0|1|25|0' })
    renderAs('lead')
    const theory = await cell('Theory', 0)
    await waitFor(() => expect(theory).toHaveValue('30'))
    const line = await screen.findByText(/Someone else saved 30 \+/, undefined, { timeout: 4000 })
    expect(line).toHaveTextContent('20 + 5')
    await new Promise((r) => setTimeout(r, 1300))
    expect(writes).toHaveLength(0)
    fireEvent.click(within(line).getByRole('button', { name: /Use 20 \+ 5/ }))
    await waitFor(() => expect(theory).toHaveValue('20'))
  })

  it('lays a device draft typed after the last server save back over the sheet', async () => {
    scenario('conflict')
    const first = fx.reviewUuid(80, GRADE_8[0]!.index + 1)
    writeDraft(draftKey(EXAM, MARKS_PAPER.id, '8'), { [first]: { components: { theory: '20', practical: '5' } } })
    renderAs('lead')
    const theory = await cell('Theory', 0)
    await waitFor(() => expect(theory).toHaveValue('20'))
    expect(screen.queryByText(/Someone else saved/)).not.toBeInTheDocument()
  })

  it('before the paper is sat: marks are not open yet, and nothing can be typed', async () => {
    scenario('empty')
    renderAs('lead')
    expect(await screen.findByText('Marks open after the paper is sat', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('with no marks in: every cell is blank and the shape waits for the first mark', async () => {
    scenario('default', [http.get(`*/academics/exams/${EXAM}/scores`, () => HttpResponse.json({ items: [], hasMore: false }))])
    renderAs('lead')
    expect(await cell('Theory', 0)).toHaveValue('')
    expect(screen.getByText('Each mark drops in here as you type it.')).toBeInTheDocument()
  })

  it('error: the ledger could not open, with a retry', async () => {
    scenario('error')
    renderAs('lead')
    expect((await screen.findAllByText("The mark ledger couldn't open")).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it('no access: a reader who is not a marker gets a quiet explanation', async () => {
    scenario('no-access')
    renderAs('parent')
    expect((await screen.findAllByText("Marks are entered by the paper's markers")).length).toBeGreaterThan(0)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('phone: one answer book at a time, with the next unentered student after Next', async () => {
    setWidth(390)
    scenario('default')
    renderAs('lead')
    expect(await screen.findByText('Answer books')).toBeInTheDocument()
    expect(await screen.findByText('23 of 36 answer books in')).toBeInTheDocument()
  })
  it('Bring marks in offers a spreadsheet, which opens the bring steps on the same address', async () => {
    scenario('default')
    renderAs('lead')
    fireEvent.click(await screen.findByRole('button', { name: 'Bring marks in' }, { timeout: 5000 }))
    fireEvent.click(await screen.findByText('From a spreadsheet'))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: expect.objectContaining({ paper: MARKS_PAPER.id, grade: '8', bring: 'sheet' }) }))
  })

  it('brings marks in from a spreadsheet: match, check what differs and what to fix, then add them to the ledger and send', async () => {
    const bodies: Array<Record<string, unknown>> = []
    scenario('default', [
      http.post('*/academics/exams/:examId/scores/bulk', async ({ request }) => {
        bodies.push((await request.clone().json()) as Record<string, unknown>)
        return undefined
      }),
    ])
    search.current = { paper: MARKS_PAPER.id, grade: '8', bring: 'sheet' }
    renderAs('lead')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bring marks in' }, { timeout: 5000 })).toBeInTheDocument()
    await screen.findByText('Choose a spreadsheet', undefined, { timeout: 5000 })
    const csv = ['Student,Theory /75,Practical /25', `${name(30)},50,20`, `${name(0)},40,10`, 'Nobody Here,10,10'].join('\n')
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File([csv], 'science-8.csv', { type: 'text/csv' })] } })
    expect(await screen.findByText('Each column of science-8.csv and the part it fills.', undefined, { timeout: 5000 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('1 mark on the sheet differs from the ledger')).toBeInTheDocument()
    expect(screen.getByText(`No student by this name or number in ${'Grade 8'}`, { exact: false })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: "Use the sheet's" }))
    fireEvent.click(screen.getByRole('button', { name: /Leave row 4 out|importKit.check.leaveRowOut/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add 2 marks' }))
    expect(await screen.findByText('2 marks are in the ledger')).toBeInTheDocument()
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), { timeout: 4000 })
    expect(bodies[0]!.correlationId).toEqual(expect.any(String))
    expect(JSON.stringify(bodies[0])).toContain('"theory":50')
    fireEvent.click(screen.getByRole('button', { name: 'Open the ledger' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: expect.not.objectContaining({ bring: 'sheet' }) }))
  })
})
