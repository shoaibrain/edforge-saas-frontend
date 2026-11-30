/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { PhoneClassrooms } from '../PhoneClassrooms'

const getSectionRoster = vi.fn()
const getSectionAttendanceByDate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: (o: { params?: { sectionId?: string } }) => ({ publicHref: `/academics/classrooms/${o.params?.sectionId}` }) }),
}))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getSectionRoster: (...a: unknown[]) => getSectionRoster(...a),
  getSectionAttendanceByDate: (...a: unknown[]) => getSectionAttendanceByDate(...a),
}))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')) }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, data: [{ yearId: 'y', isCurrent: true }] }) }))
const page = <T,>(items: T[], key: string) => ({ isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), data: { pages: [{ [key]: items }] } })
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () =>
    page(
      [
        { sectionId: 'a', sectionName: 'Class 5 A', courseId: 'c5', sectionNumber: 'A', isActive: true, currentEnrollment: 41, primaryTeacherName: 'Teacher One', primaryTeacherId: 'staff-1' },
        { sectionId: 'b', sectionName: 'Class 5 B', courseId: 'c5', sectionNumber: 'B', isActive: true, currentEnrollment: 30, primaryTeacherName: 'Teacher Two', primaryTeacherId: 'staff-me' },
        { sectionId: 'c', sectionName: 'Class 6 A', courseId: 'c6', sectionNumber: 'A', isActive: true, currentEnrollment: 20 },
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
  useAttendanceOverview: () => ({
    data: { sectionCompletion: { sections: [{ sectionId: 'a', studentCount: 41, recordedCount: 41 }, { sectionId: 'b', studentCount: 30, recordedCount: 0 }] } },
  }),
}))

describe('Classrooms on a phone', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the teacher’s own classrooms first, then by grade, from one overview read', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ABACContext.Provider value={{ user: { id: 'user-1' } } as never}>
          <PhoneClassrooms />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )
    const mine = await screen.findByRole('region', { name: 'Your classrooms' })
    expect(within(mine).getByText('Class 5 B')).toBeInTheDocument()
    expect(within(mine).getByText('Not taken')).toBeInTheDocument()
    const five = screen.getByRole('region', { name: 'Grade 5' })
    expect(within(five).getByText('Teacher One · 41 students')).toBeInTheDocument()
    expect(within(five).getByText('41 of 41')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Class 6 A/ })).toHaveAttribute('href', '/academics/classrooms/c')
    expect(getSectionRoster).not.toHaveBeenCalled()
    expect(getSectionAttendanceByDate).not.toHaveBeenCalled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
