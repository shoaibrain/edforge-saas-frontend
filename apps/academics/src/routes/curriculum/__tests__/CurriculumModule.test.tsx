/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CurriculumModule } from '../index'

const perms = { create: true }
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: perms.create, edit: false }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: undefined, isLoading: false }) }))
vi.mock('../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => ({ enrollmentByGradeLevel: null, isLoading: false }) }))
vi.mock('../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    courses: [
      { courseId: 'a', courseName: 'Mathematics', isActive: true },
      { courseId: 'b', courseName: 'Nepali', isActive: true },
      { courseId: 'c', courseName: 'GB2 smoke', isActive: false },
    ],
    isLoading: false,
  }),
}))
vi.mock('../../../components/school/curriculum/CoursesTab', () => ({ CoursesTab: () => <div>courses tab</div> }))
vi.mock('../../../components/curriculum/CourseDrawer', () => ({ CourseDrawer: () => null }))

describe('Curriculum module', () => {
  it('counts active courses on the Courses tab and opens on it', () => {
    render(<CurriculumModule />)
    expect(screen.getByRole('tab', { name: /Courses/ })).toHaveTextContent('2')
    expect(screen.getByText('courses tab')).toBeInTheDocument()
  })

  it('shows Add course in the tab row only with create permission', () => {
    perms.create = true
    const view = render(<CurriculumModule />)
    expect(screen.getByRole('button', { name: 'Add course' })).toBeInTheDocument()
    view.unmount()
    perms.create = false
    render(<CurriculumModule />)
    expect(screen.queryByRole('button', { name: 'Add course' })).not.toBeInTheDocument()
  })
})
