/**
 * Exams on a phone (#717 B4): on its side, E1 groups the term's exams into
 * Needs you, Coming up and Done with no table (upright, the year is listed by
 * stage: PhoneExams.test, board A3); E2 shows the steps, the end-date warning,
 * marks by grade and one action; E3 publishes from a sheet with the checks.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError, type AxiosResponse } from 'axios'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { bucketsApi, day, exam, examReads, examsApi, userAs } from './exams-fixtures'
import { setLandscapePhone } from '../../../../../../test-utils/phone'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const params = vi.hoisted(() => ({ current: {} as Record<string, string> }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(() => 'id'), dismiss: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search.current, useParams: () => params.current }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch, apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamsModule } from '../index'
import { ExamDetailModule } from '../$examId'

const realMatchMedia = window.matchMedia
function setPhone() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function renderAs(ui: ReactNode) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs('Principal', 'TenantAdmin'), activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': [] } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<>{ui}</>, { wrapper })
}

beforeEach(() => {
  vi.clearAllMocks()
  setPhone()
  search.current = {}
  params.current = {}
  apiGet.mockReset()
  apiGet.mockImplementation(
    examsApi((url) => {
      if (url.endsWith('/enrollments/summary')) return { totalEnrolled: 3, byGradeLevel: { '9': 2, '10': 1 } }
      return undefined
    }),
  )
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

describe('Exams on a phone (E1), upright or on its side', () => {
  it('on its side, groups the term by stage, with no table', async () => {
    setLandscapePhone()
    renderAs(<ExamsModule />)
    const marks = await screen.findByRole('region', { name: 'Entering marks' })
    expect(await within(marks).findByText(/Mid-term Exam/)).toBeInTheDocument()
    expect(within(marks).getByText('Marks close today')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Coming up' })).getByText(/Send-up Exam/)).toBeInTheDocument()
    expect(within(marks).getByRole('link', { name: /Mid-term Exam/ })).toHaveAttribute('href', '/academics/exams/mid')
    expect(screen.queryByRole('region', { name: /Needs you/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('says when an exam ended, not "close today", when its marks are still open after the end date', async () => {
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? { items: [exam({ examId: 'mid', examName: 'Mid-term Exam', status: 'in_progress', startDate: day(-10), endDate: day(-3) })], hasMore: false } : undefined)))
    renderAs(<ExamsModule />)
    const marks = await screen.findByRole('region', { name: 'Entering marks' })
    expect(await within(marks).findByText(/^Ended .+, marks still open$/)).toBeInTheDocument()
    expect(within(marks).queryByText('Marks close today')).not.toBeInTheDocument()
  })

  it('reads the year once and no papers or result cards (S4-05)', async () => {
    apiGet.mockImplementation(examsApi(bucketsApi))
    renderAs(<ExamsModule />)
    expect(await screen.findByRole('region', { name: 'Ready to publish' })).toBeInTheDocument()
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })
})

describe('One exam on a phone (E2, E3)', () => {
  it('shows the steps, the end-date warning, marks by grade and one action', async () => {
    params.current = { examId: 'mid' }
    renderAs(<ExamDetailModule />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Mid-term Exam' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: /Exam steps, now In progress/ })).toBeInTheDocument()
    expect(await screen.findByText('Marks close today')).toBeInTheDocument()
    const grades = await screen.findByRole('region', { name: 'Marks by grade' })
    expect(within(grades).getAllByText('0 of 2 papers').length).toBeGreaterThan(0)
    const enter = screen.getByRole('button', { name: /^Enter .+ marks$/ })
    fireEvent.click(enter)
    const patch = (navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search({})
    expect(patch).toMatchObject({ tab: 'marks' })
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('publishes a closed exam from a sheet with its checks', async () => {
    params.current = { examId: 'unit' }
    renderAs(<ExamDetailModule />)
    fireEvent.click(await screen.findByRole('button', { name: 'Publish results' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('button', { name: 'Not yet' })).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: /^Publish \d+ results?$/ })).toBeInTheDocument()
  })

  it('asks "Publish anyway?" in a sheet when cards have no remark or conduct (EXM-2)', async () => {
    params.current = { examId: 'unit' }
    apiGet.mockImplementation(
      examsApi((url) => (url === '/academics/result-cards' ? { items: [{ cardId: 'k1', enrollmentId: 'e1', status: 'draft', courseScores: [], classTeacherRemark: null, conduct: 'Good' }], hasMore: false } : undefined)),
    )
    renderAs(<ExamDetailModule />)
    fireEvent.click(await screen.findByRole('button', { name: 'Publish results' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.click(within(sheet).getByRole('button', { name: /^Publish \d+ results?$/ }))
    const ask = await screen.findByRole('dialog', { name: '1 result card has no remark or conduct. Publish anyway?' })
    expect(within(ask).getByRole('button', { name: 'Publish anyway' })).toBeInTheDocument()
    expect(within(ask).getByRole('button', { name: 'Go back' })).toBeInTheDocument()
  })

  it('asks about missing marks, and publishes with the acknowledgement', async () => {
    params.current = { examId: 'unit' }
    const card = { cardId: 'k1', enrollmentId: 'e1', status: 'draft', courseScores: [], classTeacherRemark: 'Steady work.', conduct: 'Good' }
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/result-cards' ? { items: [card], hasMore: false } : url === '/academics/result-cards/k1' ? card : undefined)))
    let tries = 0
    apiPatch.mockImplementation(async (url: string) => {
      if (url.includes('/status') && ++tries === 1) throw new AxiosError('Conflict', 'ERR', undefined, undefined, { status: 409, data: { statusCode: 409, code: 'EXAM_MARKS_MISSING', message: 'x', marksLeft: 3 } } as AxiosResponse)
      return { status: 'published' }
    })
    renderAs(<ExamDetailModule />)
    fireEvent.click(await screen.findByRole('button', { name: 'Publish results' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Publish \d+ results?$/ }))
    const ask = await screen.findByRole('dialog', { name: 'Some marks are still missing' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Publish exam anyway' }))
    await waitFor(() => expect(tries).toBe(2))
    expect(apiPatch.mock.calls.filter(([url]) => String(url).includes('/status')).at(-1)?.[1]).toEqual({ targetStatus: 'published', acknowledgeMissingMarks: true })
  })
})
