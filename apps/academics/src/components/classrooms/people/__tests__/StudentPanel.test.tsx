/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { buildPeopleRows, type PeopleRow } from '../../../../lib/people-insights'
import { StudentPanel } from '../StudentPanel'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const navigate = vi.fn()
const removeStudent = vi.fn()
const useStudent = vi.fn()
const useStudentSections = vi.fn()
const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }),
}))
// The mark across brothers and sisters has its own tests; here only this record's own.
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : 'allowed') }))
vi.mock('../../../../hooks/useStudents', () => ({ useStudent: (opts: unknown) => useStudent(opts) }))
vi.mock('../../../../hooks/useSections', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useSections')),
  useStudentSections: (opts: unknown) => useStudentSections(opts),
}))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  removeStudentFromSection: (...a: unknown[]) => removeStudent(...a),
}))

const [row] = buildPeopleRows({
  roster: [{ studentId: 's2', studentName: 'Alice Kent', studentNumber: 'ARS-2026-00152', currentGradeLevel: '1', enrolledAt: '2026-05-16T09:00:00Z' }],
  trends: { s2: { rate: 84, series: [80, 82, 88], trend: 'declining', totalDays: 22, absentDays: 4 } },
  today: [{ studentId: 's2', status: 'absent' }],
  grades: [
    {
      studentId: 's2',
      numericGrade: 30,
      letterGrade: 'E',
      updatedAt: '2026-06-01',
      assignments: Array.from({ length: 7 }, (_, i) => ({
        assignmentId: `a${i}`,
        assignmentName: `Quiz ${i + 1}`,
        possiblePoints: 20,
        earnedPoints: 6 + i,
        gradedAt: `2026-05-${String(10 + i).padStart(2, '0')}`,
      })),
    },
  ],
  courseGrades: ['ECD'],
  thresholds: { atRiskPct: 90, passMark: 40, minDays: 5 },
})

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  academicYearId: 'y-2083',
  courseId: 'c-ecd',
  courseName: 'ECD program',
  maxEnrollment: 30,
  currentEnrollment: 4,
} as SectionResponseDto

function renderPanel(over: Partial<{ row: PeopleRow; onClose: () => void; onRemoved: () => void; readOnly: boolean; showAttendance: boolean }> = {}) {
  const onClose = over.onClose ?? vi.fn()
  const onRemoved = over.readOnly ? undefined : over.onRemoved ?? vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <StudentPanel row={over.row ?? row} section={section} schoolId={SCHOOL} thresholds={{ atRiskPct: 90, passMark: 40, minDays: 5 }} showAttendance={over.showAttendance ?? true} onClose={onClose} onRemoved={onRemoved} />
    </QueryClientProvider>,
  )
  return { onClose, onRemoved }
}

describe('StudentPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useStudent.mockReturnValue({
      data: {
        guardians: [
          { guardianId: 'g1', relationship: 'father', firstName: 'Ross', lastName: 'Kent', phone: '9800000001', isPrimary: false },
          { guardianId: 'g2', relationship: 'mother', firstName: 'Sara', lastName: 'Kent', phone: '980 000 0002', isPrimary: true },
        ],
      },
      isLoading: false,
      isError: false,
    })
    useStudentSections.mockReturnValue({
      data: [
        { studentId: 's2', sectionId: 'sec-1', enrolledAt: '2026-05-16', courseName: 'ECD program', sectionName: 'Section ECD A' },
        { studentId: 's2', sectionId: 'sec-2', enrolledAt: '2026-05-16', courseName: 'Nepali', sectionName: 'Section Grade 1 Nepali A', teacherName: 'Sita Reed' },
      ],
      isLoading: false,
      isError: false,
    })
  })

  it('names the student, focuses the heading and flags a grade outside the course', () => {
    renderPanel()
    const heading = screen.getByRole('heading', { name: 'Alice Kent' })
    expect(heading).toHaveFocus()
    expect(screen.getByRole('complementary', { name: 'Alice Kent' })).toBeInTheDocument()
    expect(screen.getByText('ARS-2026-00152')).toBeInTheDocument()
    expect(screen.getByText("Not in the course's grades")).toBeInTheDocument()
  })

  it('shows attendance, today and the joined date in BS with AD beside it', () => {
    renderPanel()
    expect(screen.getByText('84%')).toBeInTheDocument()
    expect(screen.getByText('Absent 4 of 22 days')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Attendance over the last 30 days, from 80% to 88%' })).toBeInTheDocument()
    expect(screen.getByText("Under the school's 90% attendance line")).toBeInTheDocument()
    expect(screen.getByText('Absent')).toBeInTheDocument()
    expect(screen.getByText(/2083/)).toHaveTextContent('May 16, 2026')
  })

  it('says day for a single recorded day', () => {
    renderPanel({ row: { ...row, attendance: { rate: 100, series: [100], trend: 'stable', totalDays: 1, absentDays: 0 }, lowAttendance: false } })
    expect(screen.getByText('Absent 0 of 1 day')).toBeInTheDocument()
  })

  it('lists the newest five graded items and says how many more', () => {
    renderPanel()
    expect(screen.getByText('E · 30% · below pass')).toBeInTheDocument()
    expect(screen.getByText('Quiz 7')).toBeInTheDocument()
    expect(screen.getByText('Quiz 3')).toBeInTheDocument()
    expect(screen.queryByText('Quiz 2')).toBeNull()
    expect(screen.getByText('2 more in the gradebook')).toBeInTheDocument()
  })

  it('loads the guardian and other classrooms for this student and year, with a Call link', () => {
    renderPanel()
    expect(useStudent).toHaveBeenCalledWith({ studentId: 's2', schoolId: SCHOOL })
    expect(useStudentSections).toHaveBeenCalledWith({ studentId: 's2', schoolId: SCHOOL, academicYearId: 'y-2083' })
    expect(screen.getByText('Sara Kent')).toBeInTheDocument()
    expect(screen.getByText(/Mother · primary contact/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Call Sara Kent, 980 000 0002' })).toHaveAttribute('href', 'tel:9800000002')
    expect(screen.getByText('Grade 1 Nepali A')).toBeInTheDocument()
    expect(screen.getByText('Sita Reed')).toBeInTheDocument()
    expect(screen.queryByText('ECD A')).toBeNull()
  })

  it('marks a restricted primary guardian and offers no Call', () => {
    useStudent.mockReturnValue({
      data: { guardians: [{ guardianId: 'g2', relationship: 'mother', firstName: 'Sara', lastName: 'Kent', phone: '980 000 0002', isPrimary: true, contactRestricted: true }] },
      isLoading: false,
      isError: false,
    })
    renderPanel()
    expect(screen.getByText('guardian.contactRestricted')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
  })

  it('shows the guardian who may be called in place of a restricted primary', () => {
    useStudent.mockReturnValue({
      data: {
        guardians: [
          { guardianId: 'g2', relationship: 'mother', firstName: 'Sara', lastName: 'Kent', phone: '980 000 0002', isPrimary: true, contactRestricted: true },
          { guardianId: 'g1', relationship: 'father', firstName: 'Ross', lastName: 'Kent', phone: '9800000001', isPrimary: false },
        ],
      },
      isLoading: false,
      isError: false,
    })
    renderPanel()
    expect(screen.getByRole('link', { name: 'Call Ross Kent, 9800000001' })).toHaveAttribute('href', 'tel:9800000001')
    expect(screen.queryByText('Sara Kent')).toBeNull()
  })

  it('says so when there is no guardian or other classroom', () => {
    useStudent.mockReturnValue({ data: { guardians: [] }, isLoading: false, isError: false })
    useStudentSections.mockReturnValue({ data: [{ studentId: 's2', sectionId: 'sec-1', enrolledAt: '2026-05-16' }], isLoading: false, isError: false })
    renderPanel()
    expect(screen.getByText('No guardian on record')).toBeInTheDocument()
    expect(screen.getByText('Only this classroom')).toBeInTheDocument()
  })

  it('closes on Escape and with the close button', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPanel()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Close student panel' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('removes with today\'s endpoint after saying what stays, with no reason to pick yet', async () => {
    removeStudent.mockResolvedValue(undefined)
    const user = userEvent.setup()
    const { onRemoved, onClose } = renderPanel()
    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    const confirm = screen.getByRole('group', { name: 'Remove Alice from this classroom?' })
    expect(screen.getByText('Remove Alice from this classroom?')).toHaveFocus()
    expect(within(confirm).getByText(/Alice's attendance and marks stay on the record\. The place here ends today, .+2083, and the seat frees up\./)).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).toBeNull()

    await user.click(within(confirm).getByRole('button', { name: 'Withdraw Alice from the student profile' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/students/s2' })

    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('group', { name: /Remove Alice/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove from classroom' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    await waitFor(() => expect(onRemoved).toHaveBeenCalled())
    expect(removeStudent).toHaveBeenCalledWith('sec-1', SCHOOL, 's2')
    expect(toastSuccess).toHaveBeenCalledWith('Alice Kent left this classroom')
  })

  it('offers no Remove when the classroom reads only', () => {
    renderPanel({ readOnly: true })
    expect(screen.queryByRole('button', { name: 'Remove from classroom' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open full profile' })).toBeInTheDocument()
  })

  it('keeps the panel open and shows the server message when removal fails', async () => {
    removeStudent.mockRejectedValue(
      new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, { status: 409, data: { message: 'Attendance is locked for today' } } as AxiosResponse),
    )
    const user = userEvent.setup()
    const { onRemoved } = renderPanel()
    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Couldn't remove Alice Kent: Attendance is locked for today"))
    expect(onRemoved).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Keep Alice' })).toBeEnabled()
  })
})
