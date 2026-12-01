/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resetViewport, setPhone } from '../../../../../../../../test-utils/phone'
import { PhoneEnrollments } from '../PhoneEnrollments'

const m = vi.hoisted(() => ({
  createEnrollment: vi.fn(async () => ({})),
  enroll: vi.fn(async () => undefined),
  perms: { edit: true },
}))
const stable = vi.hoisted(() => {
  const anisha = { studentId: 's9', firstName: 'Anisha', lastName: 'Karki', currentGradeLevel: '5', status: 'pending', createdAt: '2026-11-28T09:00:00Z' }
  return {
    year: { isLoading: false, isError: false, data: { yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-12' } },
    summary: { data: { totalEnrolled: 612, byGradeLevel: {}, byStatus: {} } },
    enrollments: {
      isLoading: false,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: () => undefined,
      data: {
        pages: [
          {
            items: [
              { enrollmentId: 'e1', studentId: 's1', studentName: 'Asha Rai', gradeLevel: '5', status: 'enrolled', enrollmentType: 'new', entryDate: '2026-11-02' },
              { enrollmentId: 'e2', studentId: 's2', studentName: 'Bina Rai', gradeLevel: '6', status: 'enrolled', enrollmentType: 'returning', entryDate: '2026-04-14' },
              { enrollmentId: 'e3', studentId: 's3', studentName: 'Chandra Rai', gradeLevel: '7', status: 'withdrawn', exitWithdrawDate: '2026-10-01' },
              { enrollmentId: 'e4', studentId: 's4', studentName: 'Dev Rai', gradeLevel: '2', status: 'withdrawn', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#NoShow' },
            ],
          },
        ],
      },
    },
    waiting: { isLoading: false, hasNextPage: false, data: { pages: [{ items: [anisha] }] } },
    total: { data: 1 },
    sections: {
      isLoading: false,
      sections: [
        { sectionId: 'sec-a', sectionName: '5 A', courseId: 'c5', status: 'open', currentEnrollment: 34, sectionNumber: 'A' },
        { sectionId: 'sec-b', sectionName: '5 B', courseId: 'c5', status: 'open', currentEnrollment: 31, sectionNumber: 'B' },
        { sectionId: 'sec-6', sectionName: '6 A', courseId: 'c6', status: 'open', currentEnrollment: 30, sectionNumber: 'A' },
      ],
    },
    courses: { isLoading: false, courses: [{ courseId: 'c5', gradeLevels: ['5'] }, { courseId: 'c6', gradeLevels: ['6'] }] },
  }
})

vi.mock('@tanstack/react-router', async () => (await import('./router')).routerMock())
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => m.perms }))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolDate: () => ({ today: '2026-12-01', format: (d: string) => d.slice(0, 10) }),
}))
vi.mock('../../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => stable.year }))
vi.mock('../../../../../hooks/useEnrollments', async () => ({
  ...(await vi.importActual<object>('../../../../../hooks/useEnrollments')),
  useEnrollmentSummary: () => stable.summary,
  useEnrollments: () => stable.enrollments,
}))
vi.mock('../../../../../hooks/useStudents', () => ({
  useStudentTotal: () => stable.total,
  useStudents: () => stable.waiting,
  useCreateEnrollment: () => ({ mutateAsync: m.createEnrollment }),
}))
vi.mock('../../../../../hooks/useSections', () => ({
  useAllSchoolSections: (_s: string, yearId?: string) => (yearId ? stable.sections : { isLoading: false, sections: [] }),
  useEnrollStudent: () => ({ mutateAsync: m.enroll }),
}))
vi.mock('../../../../../hooks/useCourses', () => ({ useAllSchoolCourses: () => stable.courses }))

const renderScreen = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhoneEnrollments />
    </QueryClientProvider>,
  )

describe('Enrollments on a phone (S5)', () => {
  beforeEach(() => {
    setPhone()
    vi.clearAllMocks()
  })
  afterEach(() => resetViewport())

  it('shows the year, four counts and the waiting list first', () => {
    renderScreen()
    expect(screen.getByText('2083 · day 232 of 364')).toBeInTheDocument()
    const counts = screen.getByLabelText('This year')
    expect(within(counts).getByText('612')).toBeInTheDocument()
    expect(within(counts).getAllByText('1')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Waiting · 1', pressed: true })).toBeInTheDocument()
    expect(screen.getByText('Grade 5 · applied 2026-11-28')).toBeInTheDocument()
  })

  it('splits joined and left, with a no-show marked', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(screen.getByRole('button', { name: 'Joined' }))
    expect(screen.getByText('Grade 5 · joined 2026-11-02')).toBeInTheDocument()
    expect(screen.queryByText('Bina Rai')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Left' }))
    expect(screen.getByText('Grade 7 · left 2026-10-01')).toBeInTheDocument()
    expect(screen.getByText('Grade 2 · never came')).toBeInTheDocument()
  })

  it('admits a waiting student into the classroom picked', async () => {
    const user = userEvent.setup()
    renderScreen()
    await user.click(screen.getByRole('button', { name: /Anisha Karki/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Admit Anisha Karki' })
    expect(within(sheet).getByText('Grade 5')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: /Classroom/ }))
    const picker = await screen.findByRole('dialog', { name: 'Classroom' })
    expect(within(picker).queryByText('6 A')).not.toBeInTheDocument()
    await user.click(within(picker).getByRole('radio', { name: /5 B/ }))
    const back = await screen.findByRole('dialog', { name: 'Admit Anisha Karki' })
    expect(within(back).getByText('Admitting adds Anisha to 5 B from today.')).toBeInTheDocument()
    await user.click(within(back).getByRole('button', { name: 'Admit to 5 B' }))
    await waitFor(() => expect(m.enroll).toHaveBeenCalledWith({ sectionId: 'sec-b', schoolId: 'school-1', studentId: 's9' }))
    expect(m.createEnrollment).toHaveBeenCalledWith(
      expect.objectContaining({ studentId: 's9', schoolId: 'school-1', academicYearId: 'y83', gradeLevel: '5', enrollmentType: 'new', enrollmentDate: '2026-12-01' }),
    )
  })
})
