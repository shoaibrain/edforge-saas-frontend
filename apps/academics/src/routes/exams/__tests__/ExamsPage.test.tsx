/**
 * Exams list (E2): TenantAdmin sees the band, the term strip and Create;
 * a Principal is refused until B1 and no list call is made; the quick look
 * opens from `?sel`; read-only roles get no selection.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { bucketsApi, day, exam, examReads, examsApi, userAs, EXAMS, BUCKET_EXAMS_UNCOUNTED } from './exams-fixtures'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const navigate = vi.hoisted(() => vi.fn())
const flags = vi.hoisted(() => ({ current: {} as Record<string, boolean> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.current, useParams: () => ({}) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: (f: string) => !!flags.current[f] }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamsModule } from '../index'

function renderAs(user: ReturnType<typeof userAs>, permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamsModule />, { wrapper })
}

beforeEach(() => {
  search.current = {}
  flags.current = {}
  apiGet.mockReset()
  apiGet.mockImplementation(examsApi())
})

describe('Exams list (wave 4)', () => {
  it('shows TenantAdmin the band, every exam across pages, and Create', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByText('Final Exam')).toBeInTheDocument()
    for (const e of EXAMS) expect(screen.getAllByText(e.examName as string).length).toBeGreaterThan(0)
    expect(screen.getByRole('radiogroup', { name: /Terms/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Create exam/ })).toHaveAttribute('href', '/academics/exams/new')
    expect(screen.getByRole('checkbox', { name: /Select all exams/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ends today/ })).toBeInTheDocument()
  })

  it('does not say "ends today" for an exam whose end date has passed with marks open', async () => {
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? { items: [exam({ examId: 'mid', examName: 'Mid-term Exam', status: 'in_progress', startDate: day(-10), endDate: day(-3) })], hasMore: false } : undefined)))
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('button', { name: /still open after its end date/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ends today/ })).not.toBeInTheDocument()
    // Nowhere on the page as a bare "ends today" (#976 QA P1-7); the colour key above the list is gone (design pass 2).
    expect(screen.queryByText('ends today')).not.toBeInTheDocument()
    // …but one line still says what the red date means while a late exam is on screen.
    expect(screen.getByText('Red').closest('span')).toHaveTextContent('Red means late: the last day has passed and marks are still open.')
  })

  it('leaves out the red-date line when nothing is late', async () => {
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? { items: [exam({ examId: 'fin', examName: 'Final Exam', status: 'draft', startDate: day(30), endDate: day(40) })], hasMore: false } : undefined)))
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByText('Final Exam')).toBeInTheDocument()
    expect(screen.queryByText(/means late/)).not.toBeInTheDocument()
  })

  it('refuses a Principal before B1 and never calls the list', async () => {
    renderAs(userAs('Principal'), ['students:view'])
    expect(await screen.findByText(/not turned on for your role/)).toBeInTheDocument()
    expect(apiGet.mock.calls.some(([url]) => url === '/academics/exams')).toBe(false)
  })

  it('shows the refusal when the server answers 403', async () => {
    const { refused } = await import('./exams-fixtures')
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? refused() : undefined)))
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByText(/not turned on for your role/)).toBeInTheDocument()
  })

  it('opens the quick look from ?sel with the exam papers', async () => {
    search.current = { sel: 'mid' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    const panel = await screen.findByRole('complementary', { name: /quick look/i })
    expect(within(panel).getByText('Mid-term Exam')).toBeInTheDocument()
    expect(await within(panel).findByText('Mathematics')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Enter marks' })).toBeInTheDocument()
  })

  it('makes each row a real link to its quick look; a click opens it and the open row links back out (S6-05)', async () => {
    window.history.replaceState(null, '', '/academics/exams?term=all')
    renderAs(userAs('Principal', 'TenantAdmin'))
    const link = await screen.findByRole('link', { name: /^Mid-term Exam, / })
    expect(link).toHaveAttribute('href', '/academics/exams?term=all&sel=mid')
    const row = link.closest('tr')!
    expect(row).not.toHaveAttribute('tabindex')
    expect(row).not.toHaveAttribute('role')
    fireEvent.click(link)
    const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toEqual({ sel: 'mid' })
    window.history.replaceState(null, '', '/')
  })

  it('links the open row back to the list without ?sel', async () => {
    window.history.replaceState(null, '', '/academics/exams?sel=mid')
    search.current = { sel: 'mid' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByRole('complementary', { name: /quick look/i })
    expect(screen.getByRole('link', { name: /^Mid-term Exam, / })).toHaveAttribute('href', '/academics/exams')
    window.history.replaceState(null, '', '/')
  })

  it('gives a read-only role no selection and "Open exam" in the quick look', async () => {
    search.current = { sel: 'mid' }
    renderAs(userAs('Teacher'), ['exams:view'])
    const panel = await screen.findByRole('complementary', { name: /quick look/i })
    expect(within(panel).getByRole('button', { name: 'Open exam' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Select all exams/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Create exam')).not.toBeInTheDocument()
  })

  it('reads the year once: no papers and no result cards, the draft-card counts come on the list (#976 QA P1-1)', async () => {
    apiGet.mockImplementation(examsApi(bucketsApi))
    search.current = { term: 'all' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    // The band counts exams and names their cards apart (L-23); the draft with no papers is flagged from papersTotal.
    expect(await screen.findByRole('button', { name: /^2\s*exams ready to publish · 5 result cards$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^1\s*draft with no subjects$/ })).toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  it('leaves the card count out when an older server lists no counts, and never reads cards per exam', async () => {
    apiGet.mockImplementation(examsApi((url, params) => bucketsApi(url, params, BUCKET_EXAMS_UNCOUNTED)))
    search.current = { term: 'all' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('button', { name: /^2\s*exams ready to publish$/ })).toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  it('lists the exams by stage: ready to publish, entering marks, coming up, then published (S8-07)', async () => {
    search.current = { term: 'all' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('Final Exam')
    const names = screen.getAllByRole('link', { name: /, / }).filter((a) => a.closest('tr[data-exam-row]')).map((a) => a.textContent)
    expect(names).toEqual(['Unit Test 2', 'Mid-term Exam', 'Send-up Exam', 'Final Exam'])
    // Under 25 rows the stage group rows are dropped (the list board).
    expect(screen.queryByRole('rowheader', { name: /Ready to publish/ })).not.toBeInTheDocument()
  })

  it('beside the quick look keeps Exam and Status, and the selection bar floats over the list (S8-07)', async () => {
    search.current = { term: 'all', sel: 'mid' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByRole('complementary', { name: /quick look/i })
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads).toEqual(['', 'Exam', 'Status'])
    fireEvent.click(screen.getByRole('checkbox', { name: /Unit Test 2/ }))
    expect(screen.getByRole('toolbar', { name: /exams/i })).toHaveTextContent(/1/)
  })

  it('says the search found nothing instead of an empty table (S8-07)', async () => {
    search.current = { term: 'all', q: 'zzz' }
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByText(/zzz/)).toBeInTheDocument()
    expect(document.querySelector('[data-list-state="filtered"]')).not.toBeNull()
  })

  it('allows horizontal scroll on the table wrapper and min-w-0 on the page container so 768px does not clip (#1128)', async () => {
    const { container } = renderAs(userAs('Principal', 'TenantAdmin'))
    const table = await screen.findByRole('table')
    const scrollWrapper = table.closest('.overflow-x-auto')
    expect(scrollWrapper).not.toBeNull()
    expect(scrollWrapper?.className).not.toContain('overflow-hidden')
    expect(container.firstElementChild?.className).toContain('min-w-0')
  })
})
