/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AttendanceTab } from '../AttendanceTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn()
const getSectionAttendanceByDate = vi.fn()
const getSectionRoster = vi.fn()
const getReport = vi.fn()
// The school's day: 140 enrolled, of whom the three classrooms roster 91 (#976 QA P0-2).
let todaySummary: Record<string, unknown> | undefined = { totalStudents: 140, totalRecorded: 53, present: 50, absent: 3, late: 0, excused: 0 }

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({ buildLocation: (o: { params?: { sectionId?: string } }) => ({ publicHref: `/academics/classrooms/${o.params?.sectionId}?tab=progress&mode=attendance` }) }),
  Link: () => null,
}))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-11-18' }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getSectionAttendanceByDate: (...a: unknown[]) => getSectionAttendanceByDate(...a),
  getSectionRoster: (...a: unknown[]) => getSectionRoster(...a),
  getMonthlyAttendanceReport: (...a: unknown[]) => getReport(...a),
}))
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ isLoading: false, data: [{ yearId: 'y', name: '2026', isCurrent: true, startDate: '2026-04-01', endDate: '2027-03-31' }] }),
}))
const page = <T,>(items: T[], key: string) => ({ isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), data: { pages: [{ [key]: items }] } })
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () =>
    page(
      [
        { sectionId: 'a', sectionName: 'Class 5 A', courseId: 'c5', sectionNumber: 'A', isActive: true, currentEnrollment: 41, primaryTeacherName: 'Teacher One' },
        { sectionId: 'b', sectionName: 'Class 5 B', courseId: 'c5', sectionNumber: 'B', isActive: true, currentEnrollment: 30, primaryTeacherName: 'Teacher Two' },
        { sectionId: 'c', sectionName: 'Class 6 A', courseId: 'c6', sectionNumber: 'A', isActive: true, currentEnrollment: 20 },
        { sectionId: 'd', sectionName: 'Closed room', courseId: 'c6', sectionNumber: 'Z', isActive: false, currentEnrollment: 0 },
      ],
      'sections',
    ),
  flattenSectionPages: (data: { pages: Array<{ sections: unknown[] }> } | undefined) => data?.pages.flatMap((p) => p.sections) ?? [],
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useCourses: () => page([{ courseId: 'c5', gradeLevels: ['5'] }, { courseId: 'c6', gradeLevels: ['6'] }], 'courses'),
  flattenCoursePages: (data: { pages: Array<{ courses: unknown[] }> } | undefined) => data?.pages.flatMap((p) => p.courses) ?? [],
}))
vi.mock('../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendanceOverview: () => ({
    isLoading: false,
    data: {
      todaySummary,
      sectionCompletion: {
        totalSections: 3,
        sectionsWithAttendance: 2,
        sections: [
          { sectionId: 'a', sectionNumber: 'A', courseName: 'Class 5', studentCount: 41, recordedCount: 41, isComplete: true },
          { sectionId: 'b', sectionNumber: 'B', courseName: 'Class 5', studentCount: 30, recordedCount: 12, isComplete: false },
        ],
      },
    },
  }),
}))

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

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AttendanceTab />
    </QueryClientProvider>,
  )

describe('The attendance board on a phone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
    todaySummary = { totalStudents: 140, totalRecorded: 53, present: 50, absent: 3, late: 0, excused: 0 }
  })

  it('lists open classrooms by grade with what is taken, from one overview read', () => {
    wrap()
    // Marked of the school's enrolled, the figure Academics and Students show; rows keep their rosters.
    expect(screen.getByText('53 of 140 marked · 1 of 3 classrooms taken')).toBeInTheDocument()
    expect(screen.getByTestId('figure-marked')).toHaveAttribute('data-value', '53/140')
    const five = screen.getByRole('region', { name: 'Grade 5' })
    expect(within(five).getByText('Class 5 A')).toBeInTheDocument()
    expect(within(five).getByText('Teacher One')).toBeInTheDocument()
    expect(within(five).getByText('41 of 41 rostered')).toBeInTheDocument()
    expect(within(five).getByText('12 of 30 rostered')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Grade 6' })).getByText('Not marked')).toBeInTheDocument()
    expect(screen.queryByText('Closed room')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Class 5 A/ })).toHaveAttribute('href', '/academics/classrooms/a?tab=progress&mode=attendance')
    expect(getSectionAttendanceByDate).not.toHaveBeenCalled()
    expect(getSectionRoster).not.toHaveBeenCalled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('leaves the students-marked figure out without the school summary, never a roster sum', () => {
    todaySummary = undefined
    wrap()
    expect(screen.getByText('1 of 3 classrooms taken')).toBeInTheDocument()
    expect(screen.queryByTestId('figure-marked')).not.toBeInTheDocument()
    expect(screen.queryByText(/of 91/)).not.toBeInTheDocument()
  })

  it('shows the monthly report as one row per grade with the month’s rate', async () => {
    search = { mode: 'report' }
    getReport.mockResolvedValue({
      schoolDays: 18,
      throughDate: '2026-11-18',
      missingClassroomDays: [],
      reportingIdMissingCount: 0,
      reportingGradeUnmappedCount: 0,
      rows: [
        { studentId: 's1', studentName: 'Asha', gradeLevel: '5', presentDays: 18, absentDays: 0, excusedDays: 0, totalSchoolDays: 18, schoolDays: 18, reportingId: 'r1' },
        { studentId: 's2', studentName: 'Bina', gradeLevel: '5', presentDays: 9, absentDays: 9, excusedDays: 0, totalSchoolDays: 18, schoolDays: 18, reportingId: 'r2' },
      ],
    })
    wrap()
    expect(screen.getByRole('heading', { level: 1, name: 'Monthly attendance report' })).toBeInTheDocument()
    expect(await screen.findByText('Grade 5')).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.queryByText('Asha')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download report' })).toBeEnabled()
  })
})
