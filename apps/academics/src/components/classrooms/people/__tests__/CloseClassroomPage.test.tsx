/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render as rtlRender, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { toast } from 'sonner'
import { schoolToday } from '@edforge/date-utils'
import { CloseClassroomPage } from '../CloseClassroomPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const apiPost = vi.fn()
let students: Array<{ studentId: string; studentName: string; currentGradeLevel: string; enrolledAt: string }> = []
let courseGrades = ['ECD']
let otherClassrooms = true
let rosterFails = false

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
}))
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('../../../../hooks/useCourses', () => ({ useCourse: () => ({ data: { gradeLevels: courseGrades }, isLoading: false }) }))
vi.mock('../../../../hooks/useSections', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useSections')),
  useSectionRoster: () => (rosterFails ? { data: undefined, isError: true } : { data: { students }, isLoading: false }),
  useAllSchoolSections: () => ({
    sections: otherClassrooms ? [
      { sectionId: 'sec-1', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'UKG Section A', primaryTeacherId: 't1', maxEnrollment: 30, currentEnrollment: 4 },
      { sectionId: 'sec-b', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'UKG Section B', sectionName: 'UKG Section B', primaryTeacherId: 't2', primaryTeacherName: 'Sita Rai', maxEnrollment: 30, currentEnrollment: 12 },
      { sectionId: 'sec-d', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'UKG Section D', sectionName: 'UKG Section D', primaryTeacherId: 't3', maxEnrollment: 20, currentEnrollment: 19 },
    ] : [],
    isLoading: false,
  }),
}))

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  academicYearId: 'y-2083',
  courseId: 'c-ecd',
  courseName: 'ECD program',
  sectionNumber: 'UKG Section A',
  sectionName: 'World Around US',
  maxEnrollment: 30,
  currentEnrollment: 4,
} as SectionResponseDto

const refused = (status: number, body: Record<string, unknown>) =>
  Object.assign(new Error(String(body.message)), {
    response: { status, data: { statusCode: status, errorCode: status === 409 ? 'CONFLICT' : 'BAD_REQUEST', path: '/academics/sections', ...body } },
  })

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

function renderClose(onDelete?: () => void) {
  const onCancel = vi.fn()
  const onClosed = vi.fn()
  render(<CloseClassroomPage section={section} schoolId={SCHOOL} onCancel={onCancel} onClosed={onClosed} onDelete={onDelete} />)
  return { onCancel, onClosed }
}

describe('CloseClassroomPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiPost.mockReset()
    courseGrades = ['ECD']
    otherClassrooms = true
    students = [
      { studentId: 'a', studentName: 'Aashiya Khatun', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
      { studentId: 'b', studentName: 'Aatif Ansari', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
      { studentId: 'c', studentName: 'Bikash Gurung', currentGradeLevel: '7', enrolledAt: '2026-05-12' },
      { studentId: 'd', studentName: 'Aafrin Khatun', currentGradeLevel: '1', enrolledAt: '2026-05-12' },
    ]
  })

  it('splits the students into the course grades and other grades', () => {
    renderClose()
    expect(screen.getByRole('heading', { name: 'Close World Around US' })).toHaveFocus()
    expect(screen.getByRole('heading', { name: '4 students are still here. Where does each group go?' })).toBeInTheDocument()
    expect(screen.getByText('2 ECD students')).toBeInTheDocument()
    expect(screen.getByText('· Aashiya, Aatif')).toBeInTheDocument()
    expect(screen.getByText('2 students from other grades')).toBeInTheDocument()
    expect(screen.getByText('· Grade 1, Grade 7')).toBeInTheDocument()
    expect(screen.getByText(/ECD program isn't their grade's course/)).toBeInTheDocument()
  })

  it('offers classrooms of the course with enough seats, the first by default', async () => {
    const user = userEvent.setup()
    renderClose()
    const select = screen.getByRole('button', { name: /Move them to/ })
    expect(select).toHaveTextContent('UKG Section B · Sita Rai')
    expect(screen.queryByText(/optional/)).toBeNull()
    await user.click(select)
    expect(screen.getByRole('option', { name: /UKG Section B · Sita Rai/ })).toHaveTextContent('18 seats free')
    expect(screen.getByRole('option', { name: /UKG Section D/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('option', { name: /UKG Section D/ })).toHaveTextContent('Not enough seats (1 free)')
    await user.click(screen.getByRole('option', { name: "Don't move: end their place here" }))
    expect(screen.getByRole('button', { name: /Move them to/ })).toHaveTextContent("Don't move: end their place here")
  })

  it('a roster that did not load is not an empty classroom, and nothing can be closed', () => {
    rosterFails = true
    renderClose()
    expect(screen.queryByText('No students are here')).toBeNull()
    expect(screen.getByText('The students and classrooms didn’t load, so nothing can be closed yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close classroom today' })).toBeDisabled()
    rosterFails = false
  })

  it('names the group by the grades its students are in, and skips the choice with nowhere to move', () => {
    courseGrades = ['ECD', 'PPC', 'PK', 'K']
    otherClassrooms = false
    renderClose()
    expect(screen.getByText('2 ECD students')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move them to/ })).toBeNull()
    expect(screen.getByText('There is no other classroom of this course this year, so their place here ends.')).toBeInTheDocument()
  })

  it('closes today: the course-grade students move to the chosen classroom, every other place ends', async () => {
    apiPost.mockResolvedValue({ section: { ...section, status: 'closed' }, moved: 2, ended: 2 })
    const user = userEvent.setup()
    const { onClosed } = renderClose()
    expect(screen.getByRole('radio', { name: 'End of the year' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Merged with another classroom' }))
    expect(screen.getByRole('radio', { name: 'Merged with another classroom' })).toBeChecked()
    expect(screen.getByText('Attendance, marks and classwork stay on each student\'s record and in reports.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close classroom today' }))
    await waitFor(() => expect(onClosed).toHaveBeenCalled())
    expect(apiPost).toHaveBeenCalledWith(`/academics/sections/sec-1/close?schoolId=${SCHOOL}`, {
      endDate: schoolToday('Asia/Kathmandu'),
      reason: 'merged',
      moves: [{ studentIds: ['a', 'b'], toSectionId: 'sec-b' }],
      endRemaining: true,
    })
    expect(toast.success).toHaveBeenCalledWith('World Around US is closed.', { description: 'Moved: 2 · places ended: 2' })
  })

  it('sends no move when their place ends here, and Cancel leaves', async () => {
    apiPost.mockResolvedValue({ section, moved: 0, ended: 4 })
    const user = userEvent.setup()
    const { onCancel, onClosed } = renderClose()
    await user.click(screen.getByRole('button', { name: /Move them to/ }))
    await user.click(screen.getByRole('option', { name: "Don't move: end their place here" }))
    await user.click(screen.getByRole('radio', { name: 'Made by mistake' }))
    await user.click(screen.getByRole('button', { name: 'Close classroom today' }))
    await waitFor(() => expect(onClosed).toHaveBeenCalled())
    expect(apiPost.mock.calls[0][1]).toEqual({ endDate: schoolToday('Asia/Kathmandu'), reason: 'created_by_mistake', endRemaining: true })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('words a refusal from the server and stays on the page', async () => {
    apiPost.mockRejectedValue(refused(400, { code: 'SECTION_AT_CAPACITY', message: 'The classroom has 1 free seats.', meta: { sectionId: 'sec-b', seats: 1, moving: 2 } }))
    const user = userEvent.setup()
    const { onClosed } = renderClose()
    await user.click(screen.getByRole('button', { name: 'Close classroom today' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("The classroom wasn't closed")
    expect(alert).toHaveTextContent('UKG Section B has 1 seat free. Pick another classroom or end their place here.')
    expect(onClosed).not.toHaveBeenCalled()
  })

  it('says to close again when the close stopped part-way', async () => {
    apiPost.mockRejectedValue(refused(409, { code: 'SECTION_ENROLLMENT_CHANGED', message: 'The roster changed while closing; send the close again to finish it.' }))
    const user = userEvent.setup()
    renderClose()
    await user.click(screen.getByRole('button', { name: 'Close classroom today' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The roster changed while closing, so it stopped part-way. Close again to finish.')
    expect(screen.getByRole('button', { name: 'Close classroom today' })).toBeEnabled()
  })

  it('offers Delete instead for a classroom with no students', async () => {
    students = []
    const onDelete = vi.fn()
    const user = userEvent.setup()
    renderClose(onDelete)
    expect(screen.getByRole('heading', { name: 'No students are here' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete it instead' }))
    expect(onDelete).toHaveBeenCalled()
  })
})
