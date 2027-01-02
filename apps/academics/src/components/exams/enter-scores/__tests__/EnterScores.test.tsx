/**
 * Enter scores (design academics-classes-marks): an impossible score stops on
 * its box and is never sent; a full row saves on its own with its parts and
 * shows its total (no grade of the page's own); sheets send to the checker; Exempt from the row's menu; a refused save says
 * so and Try again sends it; the principal reads; a teacher of another class
 * gets no access; on a phone Next stays on a book with an impossible score.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({}) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: api.apiGet, apiPost: api.apiPost, apiPatch: api.apiPatch, apiPut: vi.fn(), apiDelete: api.apiDelete }))

const sheets = vi.hoisted(() => ({ items: [] as Record<string, unknown>[], move: vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({
  useExamScoreSheets: () => ({ state: sheets.items.length ? 'ready' : 'off', data: sheets.items.length ? { items: sheets.items } : undefined, refetch: vi.fn() }),
  useMoveScoreSheet: () => ({ mutateAsync: sheets.move }),
}))

import { EnterScores } from '../EnterScores'

const user = (role: string, globalRole = 'TenantUser') => ({ id: 'user-1', globalRole, tenantId: 't-1', assignments: { 'school-1': role } }) as unknown as UserIdentity

const SECTION = { sectionId: 's10a', courseId: 'sci', courseName: 'Science', sectionNumber: 'A', gradeLevel: '10', primaryTeacherId: 'staff-claire', schoolId: 'school-1' }
const EXAM = { examId: 'e1', examName: 'Unit test 2', status: 'in_progress', gradeLevels: ['10'], academicYearId: 'y1', schoolId: 'school-1' }
const PAPER = {
  examCourseId: 'ec1',
  examId: 'e1',
  courseId: 'sci',
  courseName: 'Science',
  maxMarks: 100,
  passingMarks: 60,
  components: [
    { code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 },
    { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 15 },
  ],
}
const STUDENTS = [
  ['st1', 'Dylan Brooks', '2022-0708'],
  ['st2', 'Blake Bennett', '2023-1004'],
  ['st3', 'Theo Richardson', '2023-2040'],
].map(([studentId, studentName, studentNumber], i) => ({ studentId, studentName, studentNumber, rollNumber: String(1001 + i), sectionId: 's10a', enrolledAt: '2026-08-24' }))
const ENROLMENTS = STUDENTS.map((s, i) => ({ enrollmentId: `en${i + 1}`, studentId: s.studentId, status: 'enrolled', gradeLevel: '10' }))
const SAVED = [{ examScoreId: 'sc1', examCourseId: 'ec1', enrollmentId: 'en1', rawScore: 86, componentScores: { theory: 64, practical: 22 }, status: 'entered', version: 1, updatedAt: '2027-02-10T15:42:00Z' }]
const POLICY = {
  policyId: 'pol',
  isDefault: true,
  isActive: true,
  minimumPassingGrade: 60,
  letterGrades: [
    { letter: 'A', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'B', minPercentage: 80, maxPercentage: 89.99, gpaPoints: 3 },
    { letter: 'C', minPercentage: 70, maxPercentage: 79.99, gpaPoints: 2 },
    { letter: 'D', minPercentage: 60, maxPercentage: 69.99, gpaPoints: 1 },
    { letter: 'F', minPercentage: 0, maxPercentage: 59.99, gpaPoints: 0, isPassing: false },
  ],
}

function routes(staffId = 'staff-claire') {
  return async (url: string) => {
    if (url === '/schools/school-1/academic-years/current') return { yearId: 'y1', name: '2026-27', startDate: '2026-08-24', endDate: '2027-06-04' }
    if (url === '/academics/sections/s10a') return SECTION
    if (url === '/academics/sections/s10a/students') return { sectionId: 's10a', students: STUDENTS }
    if (url === '/academics/exams') return { items: [EXAM], hasMore: false }
    if (url === '/academics/exams/e1/courses') return { items: [PAPER] }
    if (url === '/academics/schools/school-1/years/y1/enrollments') return { items: ENROLMENTS, hasMore: false }
    if (url === '/academics/exams/e1/scores') return { items: SAVED, hasMore: false }
    if (url === '/academics/grading-policies') return { items: [POLICY] }
    if (url === '/users/user-1') return { staffId }
    return { items: [] }
  }
}

const realMatchMedia = window.matchMedia
function setPhone(on: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: on && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const TEACHER = ['exams:view', 'exam-scores:enter', 'enrollment:view']
const PRINCIPAL = [...TEACHER, 'exams:transition', 'exams:create']

function show(as: UserIdentity, permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: as, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<EnterScores sectionId="s10a" />, { wrapper })
}

const box = (part: string, name: string) => screen.findByRole('textbox', { name: new RegExp(`^${part} for ${name}`) })
const type = (el: HTMLElement, value: string, key = 'Enter') => {
  fireEvent.focus(el)
  ;(el as HTMLInputElement).value = value
  fireEvent.keyDown(el, { key })
}

beforeEach(() => {
  vi.clearAllMocks()
  sheets.items = []
  sheets.move.mockResolvedValue({})
  localStorage.clear()
  setPhone(false)
  api.apiGet.mockImplementation(routes())
  api.apiPost.mockResolvedValue({ totalCreated: 1, totalFailed: 0 })
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

describe('Enter scores', () => {
  it('shows each student with a box per part, the saved scores and their total, with no grade of its own', async () => {
    show(user('Principal', 'TenantAdmin'))
    expect(await box('Theory', 'Blake Bennett')).toBeInTheDocument()
    expect(screen.getByText('Theory out of 75, passing 45 · Practical out of 25, passing 15')).toBeInTheDocument()
    const dylan = screen.getByRole('row', { name: /Dylan Brooks/ })
    expect(within(dylan).getByText('86')).toBeInTheDocument()
    expect(screen.queryByText(/86 · |^GP /)).not.toBeInTheDocument()
    expect(screen.getByText('Exam no. 1001 · ID 2022-0708')).toBeInTheDocument()
  })

  it('draws the first part so far: the middle score and how many are under the passing score', async () => {
    show(user('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('img', { name: '1 Theory score, middle 64, 0 under the passing score' })).toBeInTheDocument()
    expect(screen.getByText('Middle score 64. Nobody under the passing score.')).toBeInTheDocument()
  })

  it('stops an impossible score on its box, says why, and never sends it', async () => {
    show(user('Principal', 'TenantAdmin'))
    const theory = await box('Theory', 'Blake Bennett')
    type(theory, '80')
    expect(await screen.findByText('Theory is out of 75. Check the answer book.')).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /^Theory for Blake Bennett/ })))
    type(screen.getByRole('textbox', { name: /^Theory for Blake Bennett/ }), '27.3', 'Tab')
    expect(await screen.findAllByText('Use whole or half points, like 27.5.')).toHaveLength(2)
    expect(api.apiPost).not.toHaveBeenCalled()
    expect(within(screen.getByText('Worth a look').closest('section') ?? document.body).getByText('Blake Bennett')).toBeInTheDocument()
  })

  it('saves a row on its own once every part is in, with its parts and total', async () => {
    show(user('Principal', 'TenantAdmin'))
    type(await box('Theory', 'Blake Bennett'), '58')
    expect(api.apiPost).not.toHaveBeenCalled()
    type(await box('Practical', 'Blake Bennett'), '20')
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(1))
    const [url, body] = api.apiPost.mock.calls[0]!
    expect(url).toBe('/academics/exams/e1/scores/bulk?schoolId=school-1')
    expect(body.scores).toEqual([{ examCourseId: 'ec1', enrollmentId: 'en2', rawScore: 78, componentScores: { theory: 58, practical: 20 } }])
    expect(await screen.findByText('78')).toBeInTheDocument()
  })

  it('never says Saved while an impossible score sits on another row', async () => {
    show(user('Principal', 'TenantAdmin'))
    type(await box('Theory', 'Blake Bennett'), '58')
    type(await box('Practical', 'Blake Bennett'), '20')
    expect(await screen.findByText('Saved just now')).toBeInTheDocument()
    const other = screen.getAllByRole('textbox', { name: /^Theory for / }).find((el) => !el.getAttribute('aria-label')!.includes('Blake Bennett'))!
    type(other, '80')
    expect(await screen.findByText('Theory is out of 75. Check the answer book.')).toBeInTheDocument()
    expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument()
  })

  it('marks a student exempt from the row menu', async () => {
    show(user('Principal', 'TenantAdmin'))
    await box('Theory', 'Theo Richardson')
    fireEvent.click(screen.getByRole('button', { name: 'More for Theo Richardson' }))
    fireEvent.click(await screen.findByRole('menuitemradio', { name: /Exempt/ }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalled())
    expect(api.apiPost.mock.calls[0]![1].scores).toEqual([{ examCourseId: 'ec1', enrollmentId: 'en3', notTaking: true }])
    expect(await screen.findByText('Left off the report card for this paper')).toBeInTheDocument()
  })

  it('says when a save is refused, keeps the score, and Try again sends it', async () => {
    api.apiPost.mockRejectedValueOnce(new Error('offline'))
    show(user('Principal', 'TenantAdmin'))
    type(await box('Theory', 'Blake Bennett'), '58')
    type(await box('Practical', 'Blake Bennett'), '20')
    expect(await screen.findByText("Couldn't save 1 score. It's kept on this computer.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Saved just now')).toBeInTheDocument()
  })

  const teacher = () => show(user('Principal', 'TenantAdmin'))
  const enter = async (name: string, theory: string, practical: string) => {
    type(await box('Theory', name), theory)
    type(await box('Practical', name), practical)
  }
  const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

  it('keeps a refused row marked and resendable after another row saves', async () => {
    api.apiPost.mockRejectedValueOnce(new Error('offline'))
    teacher()
    await enter('Blake Bennett', '58', '20')
    expect(await screen.findByText("Couldn't save 1 score. It's kept on this computer.")).toBeInTheDocument()
    await enter('Theo Richardson', '60', '21')
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(2))
    expect(within(row('Blake Bennett')).getByText('Not saved')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('sends a row kept from before a reload, and says so if it is refused again', async () => {
    api.apiPost.mockRejectedValue(new Error('offline'))
    const first = teacher()
    await enter('Blake Bennett', '58', '20')
    await screen.findByRole('button', { name: 'Try again' })
    first.unmount()
    api.apiPost.mockClear()
    teacher()
    await waitFor(() => expect(api.apiPost).toHaveBeenCalled())
    expect(await within(row('Blake Bennett')).findByText('Not saved')).toBeInTheDocument()
    expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument()
  })

  it('writes once when Enter is followed by the box losing focus', async () => {
    teacher()
    type(await box('Theory', 'Blake Bennett'), '58')
    const practical = await box('Practical', 'Blake Bennett')
    type(practical, '20')
    fireEvent.blur(practical)
    await screen.findByText('Saved just now')
    expect(api.apiPost).toHaveBeenCalledTimes(1)
  })

  it('sends a change made while a row is being written after it, never alongside', async () => {
    let done = () => {}
    api.apiPatch.mockImplementationOnce(() => new Promise<void>((r) => (done = r)))
    api.apiPatch.mockResolvedValue({})
    teacher()
    type(await box('Theory', 'Dylan Brooks'), '65')
    type(await box('Theory', 'Dylan Brooks'), '66')
    expect(api.apiPatch).toHaveBeenCalledTimes(1)
    done()
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(2))
    expect(api.apiPatch.mock.calls[1]![1]).toMatchObject({ componentScores: { theory: 66, practical: 22 } })
  })

  it('asks which to keep when the row changed on the server since it was typed here', async () => {
    api.apiPatch.mockRejectedValueOnce(new Error('offline'))
    const first = teacher()
    type(await box('Theory', 'Dylan Brooks'), '65')
    await screen.findByRole('button', { name: 'Try again' })
    first.unmount()
    api.apiPatch.mockClear()
    const server = routes()
    api.apiGet.mockImplementation(async (url: string) =>
      url === '/academics/exams/e1/scores' ? { items: [{ ...SAVED[0], rawScore: 92, componentScores: { theory: 70, practical: 22 }, version: 2 }], hasMore: false } : server(url),
    )
    teacher()
    expect(await screen.findByRole('button', { name: 'Use 65' })).toBeInTheDocument()
    expect(api.apiPatch).not.toHaveBeenCalled()
  })

  it('marks a row with a part missing as not saved once the reader has moved on', async () => {
    const first = teacher()
    type(await box('Theory', 'Blake Bennett'), '58')
    first.unmount()
    teacher()
    await box('Theory', 'Blake Bennett')
    expect(within(row('Blake Bennett')).getByText("A part is missing, so it isn't saved")).toBeInTheDocument()
    expect(api.apiPost).not.toHaveBeenCalled()
  })

  it('lets the principal read without boxes', async () => {
    show(user('Principal'), PRINCIPAL)
    expect(await screen.findByText('86')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^More for/ })).not.toBeInTheDocument()
  })

  it('gives a teacher of another class no access', async () => {
    api.apiGet.mockImplementation(routes('staff-other'))
    show(user('Teacher'), TEACHER)
    expect(await screen.findByText('Scores are entered by the teachers who score the paper')).toBeInTheDocument()
  })

  it('lets the class teacher type', async () => {
    show(user('Teacher'), TEACHER)
    expect(await box('Theory', 'Blake Bennett')).toBeInTheDocument()
  })

  it('on a phone, Next stays on an answer book with an impossible score', async () => {
    setPhone(true)
    show(user('Principal', 'TenantAdmin'))
    const theory = await box('Theory', 'Blake Bennett')
    type(theory, '90')
    expect(await screen.findByText('Theory is out of 75. Check the answer book.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('textbox', { name: /^Theory for Blake Bennett/ })).toBeInTheDocument()
    expect(api.apiPost).not.toHaveBeenCalled()
  })

  const sheet = (part: string, o: Record<string, unknown> = {}) => ({ examId: 'e1', examCourseId: 'ec1', courseId: 'sci', sectionId: 's10a', part, state: 'entering', version: 0, allowed: ['edit', 'submit'], history: [], ...o })

  it('on a phone, the exam number off the cover finds the answer book', async () => {
    setPhone(true)
    show(user('Principal', 'TenantAdmin'))
    fireEvent.input(await screen.findByRole('textbox', { name: 'Find by exam number' }), { target: { value: '1003' } })
    expect(await screen.findByText('Exam no. 1003 · ID 2023-2040')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Theory.*Theo Richardson/ })).toBeInTheDocument()
  })

  it('asks before sending with scores missing, then sends each part', async () => {
    sheets.items = [sheet('theory'), sheet('practical', { version: 2 })]
    show(user('Principal', 'TenantAdmin'))
    await box('Theory', 'Blake Bennett')
    expect(screen.getByText('Sent for checking')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 score for checking' }))
    expect(await screen.findByText('Send with 2 scores missing?')).toBeInTheDocument()
    expect(sheets.move).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sheets.move).toHaveBeenCalledTimes(2))
    expect(sheets.move.mock.calls.map((c) => [c[0].action, c[0].part, c[0].expectedVersion, c[0].acknowledgeMissing])).toEqual([
      ['submit', 'theory', 0, true],
      ['submit', 'practical', 2, true],
    ])
  })

  it('types only in the parts the server lets this person type in, and names the version it read', async () => {
    sheets.items = [sheet('theory'), sheet('practical', { allowed: [] })]
    show(user('Principal', 'TenantAdmin'))
    await box('Theory', 'Blake Bennett')
    expect(screen.queryByRole('textbox', { name: /^Practical for/ })).not.toBeInTheDocument()
    type(screen.getByRole('textbox', { name: /^Theory for Dylan Brooks/ }), '60')
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalled())
    expect(api.apiPatch.mock.calls[0]![1]).toMatchObject({ expectedVersion: 1 })
  })

  const owns = (part: 'theory' | 'practical') => [sheet('theory', part === 'theory' ? {} : { allowed: [] }), sheet('practical', part === 'practical' ? {} : { allowed: [] })]
  const blake = (componentScores: Record<string, number>, version: number) => ({ ...SAVED[0], examScoreId: 'sc2', enrollmentId: 'en2', rawScore: Object.values(componentScores).reduce((a, b) => a + b, 0), componentScores, version })
  const holding = (...rows: unknown[]) => {
    const server = routes()
    api.apiGet.mockImplementation((url: string) => (url === '/academics/exams/e1/scores' ? Promise.resolve({ items: [SAVED[0], ...rows], hasMore: false }) : server(url)))
  }

  it('saves a part on its own when another teacher scores the rest, and offers no save it has not made', async () => {
    sheets.items = owns('theory')
    api.apiPost.mockImplementation(async () => {
      holding(blake({ theory: 58 }, 1))
      return { totalCreated: 1, totalFailed: 0 }
    })
    show(user('Teacher'), TEACHER)
    type(await box('Theory', 'Blake Bennett'), '58')
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(1))
    expect(api.apiPost.mock.calls[0]![1].scores).toEqual([{ examCourseId: 'ec1', enrollmentId: 'en2', rawScore: 58, componentScores: { theory: 58 } }])
    expect(await screen.findByText('Saved just now')).toBeInTheDocument()
    expect(screen.queryByText("A part is missing, so it isn't saved")).not.toBeInTheDocument()
  })

  it('adds the second part beside the first without touching it', async () => {
    sheets.items = owns('practical')
    holding(blake({ theory: 58 }, 1))
    show(user('Teacher'), TEACHER)
    type(await box('Practical', 'Blake Bennett'), '20')
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    expect(api.apiPatch.mock.calls[0]![1]).toMatchObject({ rawScore: 78, componentScores: { theory: 58, practical: 20 }, expectedVersion: 1 })
  })

  it('joins a part another scorer saved while this one was being typed, with no clash', async () => {
    sheets.items = owns('practical')
    api.apiPost.mockImplementationOnce(async () => {
      holding(blake({ theory: 58 }, 1))
      throw new Error('someone changed this first')
    })
    show(user('Teacher'), TEACHER)
    type(await box('Practical', 'Blake Bennett'), '20')
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    expect(api.apiPatch.mock.calls[0]![1]).toMatchObject({ componentScores: { theory: 58, practical: 20 }, expectedVersion: 1 })
    expect(screen.queryByText(/changed on another/i)).not.toBeInTheDocument()
    expect(screen.queryByText("Couldn't save 1 score. It's kept on this computer.")).not.toBeInTheDocument()
  })

  it('gets both scorers of one split paper onto the server, one after the other, over one store', async () => {
    const store: Record<string, unknown>[] = [...SAVED]
    const server = routes()
    api.apiGet.mockImplementation((url: string) => (url === '/academics/exams/e1/scores' ? Promise.resolve({ items: [...store], hasMore: false }) : server(url)))
    api.apiPost.mockImplementation(async (_url: string, body: { scores: Record<string, unknown>[] }) => {
      for (const sc of body.scores) store.push({ ...sc, examScoreId: 'sc-new', status: 'entered', version: 1, updatedAt: '2027-02-10T16:00:00Z' })
      return { totalCreated: body.scores.length, totalFailed: 0 }
    })
    api.apiPatch.mockImplementation(async (_url: string, body: Record<string, unknown>) => {
      const i = store.findIndex((r) => r.examScoreId === 'sc-new')
      store[i] = { ...store[i], ...body, version: 2 }
      return store[i]
    })

    sheets.items = owns('theory')
    const first = show(user('Teacher'), TEACHER)
    type(await box('Theory', 'Blake Bennett'), '58')
    await waitFor(() => expect(store).toHaveLength(2))
    first.unmount()

    localStorage.clear() // the other scorer's computer
    sheets.items = owns('practical')
    show(user('Teacher'), TEACHER)
    type(await box('Practical', 'Blake Bennett'), '20')
    await waitFor(() => expect(store[1]).toMatchObject({ rawScore: 78, componentScores: { theory: 58, practical: 20 } }))
    expect(await screen.findByText('78')).toBeInTheDocument()
  })

  it('reads only once the paper is sent', async () => {
    sheets.items = [sheet('theory', { state: 'submitted', allowed: [], submittedAt: '2027-02-09T09:00:00Z' }), sheet('practical', { state: 'submitted', allowed: [] })]
    show(user('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('button', { name: 'Sent for checking' })).toBeDisabled()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
