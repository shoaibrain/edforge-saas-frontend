/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CurriculumModule } from '../index'

const course = (id: string, courseType = 'required', isActive = true) => ({
  courseId: id,
  courseCode: id.toUpperCase(),
  courseName: `Course ${id}`,
  courseType,
  subjectArea: 'mathematics',
  gradeLevels: ['6'],
  isActive,
})
const ALL = [course('a'), course('b', 'elective'), course('c', 'required', false)]
let filters: Record<string, unknown> = {}
let filtered = ALL

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true, edit: true }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../stores/courses.store', () => ({ useCourseFilters: () => ({ isActive: null, ...filters }) }))
vi.mock('../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: undefined, isLoading: false }) }))
vi.mock('../../../hooks/useAcademicsOverview', () => ({
  useAcademicsOverview: () => ({ enrollmentByGradeLevel: {}, isLoading: false }),
}))
vi.mock('../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [] }) }))
vi.mock('../../../hooks/useCourses', () => ({
  useCourses: () => ({ data: { pages: [{ items: filtered, total: filtered.length }] }, isLoading: false }),
  useAllSchoolCourses: () => ({ courses: ALL, isLoading: false }),
  flattenCoursePages: (d: { pages: Array<{ items: unknown[] }> }) => d.pages.flatMap((p) => p.items),
  getCourseTotalFromPages: (d: { pages: Array<{ total: number }> }) => d.pages[0].total,
  useUpdateCourse: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../components/curriculum/CourseTable', () => ({
  CourseTable: ({ courses }: { courses: unknown[] }) => <div data-testid="table">{courses.length} rows</div>,
}))
vi.mock('../../../components/curriculum/CourseFilters', () => ({ useCourseToolbar: () => ({}) }))

describe('Courses list', () => {
  beforeEach(() => {
    filters = {}
    filtered = ALL
  })

  it('keeps the band on the whole catalog while a search narrows the table', () => {
    filters = { searchTerm: 'Course a' }
    filtered = [ALL[0]]
    render(<CurriculumModule />)
    expect(screen.getByTestId('table')).toHaveTextContent('1 rows')
    // Each band tile is a status named "<label>: <value>".
    expect(screen.getByRole('status', { name: /total courses: 3$/i })).toBeInTheDocument()
    expect(screen.getByText('1 of 3 courses match')).toBeInTheDocument()
  })

  it('shows no match line without a search or filter', () => {
    render(<CurriculumModule />)
    expect(screen.queryByText(/courses match/)).toBeNull()
  })
})
