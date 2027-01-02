/**
 * Create and edit exam (E3): grade chips are the school's codes as stored
 * (custom codes kept); a course taught in only some exam grades is their
 * paper (B23, #1743); a draft saves without papers but can't be scheduled; saving
 * posts the exam, then its papers; a failed paper lands on the edit page with
 * the reason; an edit stops when someone else changed the exam; a Scheduled
 * exam's type and grades are locked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

import { ExamCreatePage } from '../new'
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

/** The create form shows one step at a time: Next moves to the following step. */
const next = (times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }))
}
const saveDraft = () => fireEvent.click(screen.getAllByRole('button', { name: 'Save draft' })[0]!)

async function fillBasics() {
  await screen.findByLabelText(/^Exam name/)
  next()
  const secondary = await screen.findByRole('group', { name: 'Secondary' })
  fireEvent.click(within(secondary).getByRole('button', { name: /Grade 9/ }))
  fireEvent.click(within(secondary).getByRole('button', { name: /Grade 10/ }))
  fireEvent.change(await screen.findByLabelText(/^Exam name/), { target: { value: 'Second Terminal Exam' } })
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: day(10) } })
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: day(12) } })
  next(2)
}

describe('A read that failed', () => {
  it('draws no edit form without the saved papers: saving one would drop them', async () => {
    params.current = { examId: 'dr' }
    const answer = examsApi((url) => (url === '/academics/exams/dr' ? makeExam({ examId: 'dr', examName: 'Exam X', status: 'draft', gradeLevels: ['9'] }) : undefined))
    apiGet.mockImplementation((url: string, p?: Record<string, unknown>) => (url === '/academics/exams/dr/courses' ? Promise.reject({ response: { status: 500 } }) : answer(url, p)))
    renderPage(<ExamEditPage />)
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Exam name/)).not.toBeInTheDocument()
  })
})

describe('Create exam', () => {
  it('offers the school grade codes as stored, including custom ones', async () => {
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    next()
    expect(screen.getByRole('button', { name: 'KG-X' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nursery/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Grade 12/ })).not.toBeInTheDocument()
  })

  it('auto-fills name from term and grades, pre-adds eligible courses, and lets admin untick courses before saving', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url === '/academics/exams') return { ...body, examId: 'new-1', status: 'draft', version: 1 }
      return { examCourseId: 'p1', ...body }
    })
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    next()
    const secondary = await screen.findByRole('group', { name: 'Secondary' })
    fireEvent.click(within(secondary).getByRole('button', { name: /Grade 9/ }))
    fireEvent.click(within(secondary).getByRole('button', { name: /Grade 10/ }))
    // Name auto-fills from term + selected grades
    expect(screen.getByLabelText(/^Exam name/)).toHaveValue('Third Terminal Exam – Grades 9, 10')
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: day(10) } })
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: day(12) } })
    next(2)
    // All 3 eligible courses are pre-added & ticked
    expect(screen.getByLabelText('Include Mathematics')).toBeChecked()
    expect(screen.getByLabelText('Include Science')).toBeChecked()
    expect(screen.getByLabelText('Include Opt. Mathematics')).toBeChecked()
    expect(screen.getByText(/Sat by 10/)).toBeInTheDocument()
    expect(screen.getByLabelText('Mathematics full marks')).toHaveValue('100')
    expect(screen.getByLabelText('Mathematics pass marks')).toHaveValue('35')
    expect(screen.getByRole('button', { name: 'Open for marks' })).not.toBeDisabled()

    // Untick Science and Opt. Mathematics so only Mathematics is saved
    fireEvent.click(screen.getByLabelText('Include Science'))
    fireEvent.click(screen.getByLabelText('Include Opt. Mathematics'))
    saveDraft()
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost.mock.calls[0]![0]).toBe('/academics/exams')
    expect(apiPost.mock.calls[0]![1]).toMatchObject({ examName: 'Third Terminal Exam – Grades 9, 10', examType: 'terminal', gradeLevels: ['9', '10'], termId: 't3' })
    expect(apiPost.mock.calls[1]![0]).toBe('/academics/exams/new-1/courses')
    expect(apiPost.mock.calls[1]![1]).toMatchObject({ courseId: 'c-math', maxMarks: 100, passingMarks: 35, creditHours: 5 })
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', params: { examId: 'new-1' } })))
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('supports layout cards, search, and band mark presets', async () => {
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    next()
    fireEvent.click(screen.getByRole('radio', { name: /Whole school/ }))
    await waitFor(() => expect(screen.getByLabelText(/^Exam name/)).toHaveValue('Third Terminal Exam'))
    next(2)
    expect(screen.getByLabelText('Include Mathematics')).toBeChecked()

    // Search narrows the visible courses
    fireEvent.change(screen.getByLabelText('Search courses'), { target: { value: 'Science' } })
    expect(screen.getByLabelText('Include Science')).toBeInTheDocument()
    expect(screen.queryByLabelText('Include Mathematics')).not.toBeInTheDocument()

    // Clear search and apply 75+25 preset to Secondary band
    fireEvent.change(screen.getByLabelText('Search courses'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '75+25 TH+PR' }))
    expect(screen.getByLabelText('Mathematics theory full marks')).toHaveValue('75')
    expect(screen.getByLabelText('Mathematics practical full marks')).toHaveValue('25')
  })

  it('stores a split paper as Theory and Practical parts', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => (url === '/academics/exams' ? { ...body, examId: 'new-1' } : body))
    renderPage(<ExamCreatePage />)
    await fillBasics()
    fireEvent.click(screen.getByLabelText('Include Mathematics'))
    fireEvent.click(screen.getByLabelText('Include Opt. Mathematics'))
    fireEvent.click(screen.getByRole('switch', { name: /Split Science/ }))
    expect(screen.getByLabelText('Science theory full marks')).toHaveValue('75')
    saveDraft()
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost.mock.calls[1]![1]).toMatchObject({
      maxMarks: 100,
      passingMarks: 36,
      components: [{ code: 'TH', fullMarks: 75, passMarks: 27 }, { code: 'PR', fullMarks: 25, passMarks: 9 }],
    })
  })

  it('lands on the edit page with the reason when a paper fails', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url === '/academics/exams') return { ...body, examId: 'new-1' }
      throw new Error('PASSING_MARKS_EXCEEDS_MAX')
    })
    renderPage(<ExamCreatePage />)
    await fillBasics()
    fireEvent.click(screen.getByLabelText('Include Science'))
    fireEvent.click(screen.getByLabelText('Include Opt. Mathematics'))
    saveDraft()
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/exams/$examId/edit', params: { examId: 'new-1' } }))
  })

  it('keeps the typed marks of a paper that failed, for the edit page to save', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url === '/academics/exams') return { ...body, examId: 'dr' }
      throw new Error('PASSING_MARKS_EXCEEDS_MAX')
    })
    const view = renderPage(<ExamCreatePage />)
    await fillBasics()
    fireEvent.click(screen.getByLabelText('Include Science'))
    fireEvent.click(screen.getByLabelText('Include Opt. Mathematics'))
    fireEvent.change(screen.getByLabelText('Mathematics full marks'), { target: { value: '80' } })
    saveDraft()
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/exams/$examId/edit', params: { examId: 'dr' } }))
    view.unmount()

    params.current = { examId: 'dr' }
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams/dr' ? makeExam({ examId: 'dr', examName: 'Second Terminal Exam', status: 'draft', gradeLevels: ['9', '10'], version: 1 }) : undefined)))
    renderPage(<ExamEditPage />)
    expect(await screen.findByLabelText('Mathematics full marks')).toHaveValue('80')
  })

  it('leaves the create form when the exam saved but could not be opened for marks', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => (url === '/academics/exams' ? { ...body, examId: 'new-1' } : { examCourseId: 'p1', ...body }))
    apiPatch.mockRejectedValue(new Error('offline'))
    renderPage(<ExamCreatePage />)
    await fillBasics()
    fireEvent.click(screen.getByRole('button', { name: 'Open for marks' }))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/exams/$examId', params: { examId: 'new-1' } })))
    expect(apiPost.mock.calls.filter(([url]) => url === '/academics/exams')).toHaveLength(1)
  })

  it('lists what to fix when saving with missing fields', async () => {
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    fireEvent.change(screen.getByLabelText(/^Exam name/), { target: { value: '' } })
    saveDraft()
    const summary = await screen.findByRole('alert', { name: /wasn't saved/ })
    expect(within(summary).getByText(/Give the exam a name/)).toBeInTheDocument()
    expect(within(summary).getByText(/at least one grade/)).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('warns on a name another exam this year has, and still saves it (#1201 EX-003)', async () => {
    apiPost.mockImplementation(async (url: string, body: Record<string, unknown>) => (url === '/academics/exams' ? { ...body, examId: 'new-1' } : { examCourseId: 'p1', ...body }))
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    next()
    const secondary = await screen.findByRole('group', { name: 'Secondary' })
    fireEvent.click(within(secondary).getByRole('button', { name: /Grade 9/ }))
    fireEvent.change(await screen.findByLabelText(/^Exam name/), { target: { value: 'mid-term exam' } })
    expect(screen.getByText(/You can still save it/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: day(10) } })
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: day(12) } })
    next(2)
    expect(screen.getAllByText('Another exam this year has this name').length).toBeGreaterThan(0)
    saveDraft()
    await waitFor(() => expect(apiPost.mock.calls[0]?.[1]).toMatchObject({ examName: 'mid-term exam' }))
  })

  it('keeps a 300-character name whole and says it is over 200 instead of cutting it (#1201 EX-006)', async () => {
    renderPage(<ExamCreatePage />)
    await screen.findByLabelText(/^Exam name/)
    next(2)
    const name = await screen.findByLabelText(/^Exam name/)
    fireEvent.change(name, { target: { value: 'x'.repeat(300) } })
    expect(name).toHaveValue('x'.repeat(300))
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('The name is 300 characters. Keep it to 200 or fewer.')).toBeInTheDocument()
    saveDraft()
    const summary = await screen.findByRole('alert', { name: /wasn't saved/ })
    expect(within(summary).getByText(/The name is 300 characters/)).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })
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
      ['/academics/exams/dr/courses/p1?schoolId=school-1', { sittingDate: null, startTime: null, endTime: null }],
      [expect.stringMatching(/^\/academics\/exams\/dr/), expect.objectContaining({ startDate: day(10), endDate: day(12) })],
      ['/academics/exams/dr/courses/p1?schoolId=school-1', { sittingDate: day(11), startTime: '06:00', endTime: '09:00' }],
    ])
  })
})

describe('Edit exam: saving again after part of a save failed', () => {
  const open = () => {
    params.current = { examId: 'dr' }
    apiGet.mockImplementation(
      examsApi((url) => {
        if (url === '/academics/exams/dr') return makeExam({ examId: 'dr', examName: 'Third Terminal', status: 'draft', startDate: day(4), endDate: day(8), gradeLevels: ['9', '10'], version: saved ? 2 : 1 })
        if (url === '/academics/exams/dr/courses') return { items: [...stored], hasMore: false }
        return undefined
      }),
    )
    renderPage(<ExamEditPage />)
  }
  let saved = false
  const stored: Record<string, unknown>[] = []
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

  it('does not create a saved paper twice, or take its own change for someone else\'s', async () => {
    saved = false
    apiPatch.mockImplementation(async (_url: string, body: Record<string, unknown>) => {
      saved = true
      return { ...body, version: 2 }
    })
    let failScience = true
    apiPost.mockImplementation(async (_url: string, body: Record<string, unknown>) => {
      if (body.courseId === 'c-sci' && failScience) throw new Error('offline')
      const paper = { ...body, examId: 'dr', courseName: String(body.courseId), examCourseId: `p-${String(body.courseId)}`, version: 1 }
      stored.push(paper)
      return paper
    })
    open()
    fireEvent.change(await screen.findByLabelText(/^Exam name/), { target: { value: 'Third Terminal 2083' } })
    fireEvent.click(screen.getByLabelText('Include Mathematics'))
    fireEvent.click(screen.getByLabelText('Include Science'))
    save()
    await screen.findByRole('alert', { name: /wasn't saved/ })
    failScience = false
    save()
    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(3))
    expect(apiPost.mock.calls.map(([, body]) => (body as { courseId: string }).courseId)).toEqual(['c-math', 'c-sci', 'c-sci'])
    expect(screen.queryByText(/Someone else changed this exam/)).not.toBeInTheDocument()
  })
})

describe('Edit exam: changing a saved paper between one mark and Theory and Practical', () => {
  const paper = { examCourseId: 'p1', examId: 'dr', courseId: 'c-sci', courseName: 'Science', maxMarks: 100, passingMarks: 35, creditHours: 5, version: 1 }
  const parts = [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9 }]
  const splitAndSave = async () => {
    params.current = { examId: 'dr' }
    apiGet.mockImplementation(
      examsApi((url) => {
        if (url === '/academics/exams/dr') return makeExam({ examId: 'dr', examName: 'Third Terminal', status: 'draft', startDate: day(4), endDate: day(8), gradeLevels: ['9', '10'], version: 1 })
        if (url === '/academics/exams/dr/courses') return { items: [paper], hasMore: false }
        return undefined
      }),
    )
    renderPage(<ExamEditPage />)
    fireEvent.click(await screen.findByRole('switch', { name: /Split Science/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  }

  it('updates the paper in place, never adding or deleting it', async () => {
    apiPatch.mockImplementation(async (_url: string, body: Record<string, unknown>) => ({ ...paper, ...body }))
    await splitAndSave()
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    expect(apiPatch.mock.calls.map((c) => [c[0], c[1]])).toEqual([['/academics/exams/dr/courses/p1?schoolId=school-1', { components: parts, passingMarks: 36 }]])
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('says the parts were not changed, and puts the pass mark back, when the server drops them', async () => {
    apiPatch.mockImplementation(async (_url: string, body: Record<string, unknown>) => ({ ...paper, passingMarks: body.passingMarks }))
    await splitAndSave()
    expect(await screen.findByText(/Theory and Practical parts weren't changed/)).toBeInTheDocument()
    expect(apiPatch.mock.calls[1]![1]).toEqual({ maxMarks: 100, passingMarks: 35 })
    expect(navigate).not.toHaveBeenCalled()
  })

  it("shows the server's refusal for a paper with marks in plain words", async () => {
    apiPatch.mockRejectedValue(new AxiosError('Conflict', 'ERR', undefined, undefined, { status: 409, data: { statusCode: 409, code: 'EXAM_COURSE_HAS_MARKS', message: 'This subject already has marks, so its parts cannot be changed.' } } as AxiosResponse))
    await splitAndSave()
    expect(await screen.findByText(/Science wasn't saved: .*already has marks/)).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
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
    renderPage(<ExamCreatePage />)
    expect(await screen.findByLabelText('First day')).toHaveAttribute('type', 'date')
  })
})
