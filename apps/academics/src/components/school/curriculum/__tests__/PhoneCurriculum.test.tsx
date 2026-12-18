/// <reference types="@testing-library/jest-dom" />
/**
 * Curriculum on an upright phone (CU-1): a plain list pushed from the
 * Academics overview. Active courses by subject with their grades, the
 * inactive ones last, a search over names and codes, and what a course needs
 * checking as its pill for someone who edits courses.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { PhoneCurriculum } from '../PhoneCurriculum'

const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ buildLocation: (o: { to: string; params?: { courseId?: string } }) => ({ publicHref: `/academics${o.to.replace('$courseId', o.params?.courseId ?? '')}` }) }),
}))
const perms = vi.hoisted(() => ({ current: { view: true, create: false, edit: true, delete: false } }))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useResourcePermissions: () => perms.current }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y', name: '2083' } }) }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => ({ isLoading: false, options: ['NUR', '6', '7', '8'].map((value) => ({ value, label: value })) }),
}))
const course = (courseId: string, courseName: string, academicSubject: string | undefined, gradeLevels: string[], isActive = true) => ({
  courseId,
  courseName,
  courseCode: courseId.toUpperCase(),
  academicSubject,
  gradeLevels,
  isActive,
})
const list = vi.hoisted(() => ({ empty: false }))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    isLoading: false,
    isError: false,
    retry: vi.fn(),
    courses: list.empty
      ? []
      : [
          course('s7', 'Science 7', 'science', ['7']),
          course('m68', 'Mathematics', 'mathematics', ['8', '6', '7']),
          // No subject: one to check.
          course('club', 'Club', undefined, ['7']),
          course('old', 'Old science', 'science', ['7'], false),
        ],
  }),
}))

describe('Curriculum on an upright phone (CU-1)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    perms.current = { view: true, create: false, edit: true, delete: false }
    list.empty = false
  })
  afterEach(() => resetViewport())

  it('lists active courses by subject with their grades, the inactive ones last, each opening the course', () => {
    render(<PhoneCurriculum />)
    expect(screen.getByRole('link', { name: /Academics/ })).toHaveAttribute('href', '/academics/')
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings.at(-1)).toBe('Inactive')
    expect(headings.indexOf('Mathematics')).toBeLessThan(headings.indexOf('Science'))
    const maths = within(screen.getByRole('region', { name: 'Mathematics' })).getByRole('link', { name: /Mathematics/ })
    expect(maths).toHaveTextContent('Grades 6–8')
    expect(maths).toHaveAttribute('href', '/academics/curriculum/m68')
    expect(within(screen.getByRole('region', { name: 'Science' })).getByRole('link', { name: /Science 7/ })).toHaveTextContent('Grade 7')
    expect(within(screen.getByRole('region', { name: 'Inactive' })).getByRole('link', { name: /Old science/ })).toBeInTheDocument()
    // A course with no subject: someone who edits courses sees it needs checking.
    expect(screen.getByRole('link', { name: /Club/ })).toHaveTextContent('No subject')
  })

  it('shows no checks to someone who cannot edit courses', () => {
    perms.current = { view: true, create: false, edit: false, delete: false }
    render(<PhoneCurriculum />)
    expect(screen.queryByText('No subject')).not.toBeInTheDocument()
  })

  it('searches names and codes, and says so when nothing matches', async () => {
    const user = userEvent.setup()
    render(<PhoneCurriculum />)
    await user.type(screen.getByPlaceholderText('Search courses'), 'm68')
    expect(screen.getByRole('link', { name: /Mathematics/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Science 7/ })).not.toBeInTheDocument()
    await user.clear(screen.getByPlaceholderText('Search courses'))
    await user.type(screen.getByPlaceholderText('Search courses'), 'zzz')
    expect(screen.getByText('No courses match these filters')).toBeInTheDocument()
  })

  it('adds a course from the dock, and only from the empty state before the first one (FS-11)', () => {
    perms.current = { view: true, create: true, edit: true, delete: false }
    const { unmount } = render(<PhoneCurriculum />)
    expect(getPhoneChrome()?.primaryAction?.label).toBe('Add course')
    unmount()
    list.empty = true
    render(<PhoneCurriculum />)
    expect(screen.getByRole('heading', { name: 'No courses for 2083 yet' })).toBeInTheDocument()
    expect(getPhoneChrome()?.primaryAction).toBeUndefined()
    expect(screen.getAllByRole('button', { name: /Add (a )?course/ }).map((b) => b.textContent)).toEqual(['Add a course'])
  })
})
