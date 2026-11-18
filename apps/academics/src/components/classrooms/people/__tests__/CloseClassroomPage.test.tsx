/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { CloseClassroomPage } from '../CloseClassroomPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const backendPending = vi.fn()
let students: Array<{ studentId: string; studentName: string; currentGradeLevel: string; enrolledAt: string }> = []
let courseGrades = ['ECD']
let otherClassrooms = true

vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
}))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../hooks/useCourses', () => ({ useCourse: () => ({ data: { gradeLevels: courseGrades }, isLoading: false }) }))
vi.mock('../../../../hooks/useSections', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useSections')),
  useSectionRoster: () => ({ data: { students }, isLoading: false }),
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

function renderClose(onDelete?: () => void) {
  const onCancel = vi.fn()
  render(<CloseClassroomPage section={section} schoolId={SCHOOL} onCancel={onCancel} onDelete={onDelete} />)
  return { onCancel }
}

describe('CloseClassroomPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

  it('names the group by the grades its students are in, and skips the choice with nowhere to move', () => {
    courseGrades = ['ECD', 'PPC', 'PK', 'K']
    otherClassrooms = false
    renderClose()
    expect(screen.getByText('2 ECD students')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move them to/ })).toBeNull()
    expect(screen.getByText('There is no other classroom of this course this year, so their place here ends.')).toBeInTheDocument()
  })

  it('takes a reason from a real radio group and waits on the backend to close', async () => {
    const user = userEvent.setup()
    const { onCancel } = renderClose()
    expect(screen.getByRole('radio', { name: 'End of the year' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Merged with another classroom' }))
    expect(screen.getByRole('radio', { name: 'Merged with another classroom' })).toBeChecked()
    expect(screen.getByText('Attendance, marks and classwork stay on each student\'s record and in reports.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close classroom today' }))
    expect(backendPending).toHaveBeenCalledWith('Close classroom', ['POST /academics/sections/:id/close'], { everyClick: true })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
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
