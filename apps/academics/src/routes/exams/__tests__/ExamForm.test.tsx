/**
 * Create and edit exam (E3): grade chips are the school's codes as stored
 * (custom codes kept); a course taught in only some exam grades is their
 * paper (B23, #1743); a draft saves without papers but can't be scheduled; saving
 * posts the exam, then its papers; a failed paper lands on the edit page with
 * the reason; an edit stops when someone else changed the exam; a Scheduled
 * exam's type and grades are locked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { examsApi, userAs, exam as makeExam, day } from './exams-fixtures'

const navigate = vi.hoisted(() => vi.fn())
const params = vi.hoisted(() => ({ current: {} as Record<string, string> }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => ({}),
  useParams: () => params.current,
  useBlocker: () => ({ status: 'idle' }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
const apiPost = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost, apiPatch, apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamEditPage } from '../$examId.edit'

function renderPage(node: ReactNode) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs('Principal', 'TenantAdmin'), activeSchoolId: 'school-1', permissionsBySchool: {} }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<>{node}</>, { wrapper })
}

beforeEach(() => {
  navigate.mockReset()
  apiGet.mockReset()
  apiPost.mockReset()
  apiPatch.mockReset()
  apiGet.mockImplementation(examsApi())
  params.current = {}
})

describe('Edit exam', () => {
  it('locks type and grades on a Scheduled exam and stops when the version moved', async () => {
    params.current = { examId: 'send' }
    let reads = 0
    apiGet.mockImplementation(
      examsApi((url) => {
        if (url === '/academics/exams/send') {
          reads++
          return makeExam({ examId: 'send', examName: 'Send-up Exam', examType: 'send_up', status: 'scheduled', startDate: day(4), endDate: day(8), gradeLevels: ['10'], version: reads > 1 ? 2 : 1 })
        }
        if (url === '/academics/exams/send/scores') return { items: [], hasMore: false }
        return undefined
      }),
    )
    renderPage(<ExamEditPage />)
    expect(await screen.findByText(/This exam is scheduled/)).toBeInTheDocument()
    expect(screen.getByText(/Fixed after Draft: it decides/)).toBeInTheDocument()
    expect(screen.getByText(/Fixed after Draft: the mark sheet/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Exam name/), { target: { value: 'Send-up Exam 2083' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/Someone else changed this exam/)).toBeInTheDocument()
    expect(apiPatch).not.toHaveBeenCalled()
  })
})

describe('Edit exam: moving the dates and a paper day together (#1743)', () => {
  it('clears the stranded day, moves the exam, then sets the new day with its times', async () => {
    params.current = { examId: 'dr' }
    apiGet.mockImplementation(
      examsApi((url) => {
        if (url === '/academics/exams/dr') return makeExam({ examId: 'dr', examName: 'Third Terminal', status: 'draft', startDate: day(4), endDate: day(8), gradeLevels: ['9', '10'], version: 1 })
        if (url.startsWith('/academics/exams/dr/courses')) return { items: [{ examCourseId: 'p1', examId: 'dr', courseId: 'c-math', courseName: 'Mathematics', maxMarks: 100, passingMarks: 35, creditHours: 5, sittingDate: day(5), startTime: '06:00', endTime: '09:00', version: 1 }], hasMore: false }
        if (url === '/academics/exams/dr/scores') return { items: [], hasMore: false }
        return undefined
      }),
    )
    apiPatch.mockImplementation(async (_url: string, body: Record<string, unknown>) => ({ ...body, version: 2 }))
    renderPage(<ExamEditPage />)
    const dayPick = await screen.findByLabelText('Mathematics exam day')
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: day(10) } })
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: day(12) } })
    fireEvent.change(dayPick, { target: { value: day(11) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(3))
    expect(apiPatch.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ['/academics/exams/dr/courses/p1', { sittingDate: null, startTime: null, endTime: null }],
      [expect.stringMatching(/^\/academics\/exams\/dr/), expect.objectContaining({ startDate: day(10), endDate: day(12) })],
      ['/academics/exams/dr/courses/p1', { sittingDate: day(11), startTime: '06:00', endTime: '09:00' }],
    ])
  })
})

describe('Exam dates (CAL-9)', () => {
  afterEach(() => resetSchoolContext())

  it('uses the BS date picker for a Bikram Sambat school, with the AD date under it', async () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' })
    params.current = { examId: 'send' }
    renderPage(<ExamEditPage />)
    const first = await screen.findByLabelText('First day')
    expect(first.tagName).toBe('BUTTON')
    expect(first).toHaveAttribute('aria-haspopup', 'dialog')
    expect(screen.getByLabelText('Last day').tagName).toBe('BUTTON')
    expect(document.querySelector('input[type="date"]')).toBeNull()
  })

  it('keeps the AD date field for a Gregorian school', async () => {
    params.current = { examId: 'send' }
    renderPage(<ExamEditPage />)
    expect(await screen.findByLabelText('First day')).toHaveAttribute('type', 'date')
  })
})
