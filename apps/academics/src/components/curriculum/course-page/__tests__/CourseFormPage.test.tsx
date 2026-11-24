/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { CourseFormPage } from '../CourseFormPage'

const navigate = vi.fn()
const createCourse = vi.fn()
const updateCourse = vi.fn()
const backendPending = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/forms', async () => ({
  ...(await vi.importActual<object>('@edforge/forms')),
  useTenantContext: () => ({ archetype: 'PABSON', country: 'NPL' }),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => '11111111-1111-1111-1111-111111111111' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...args: unknown[]) => backendPending(...args) }))
vi.mock('../../../../hooks/useGradeOptions', () => ({
  useSchoolEnabledGradeOptions: () => ({
    options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((g) => ({ value: g, label: g })),
    isLoading: false,
    source: 'enabledGradeLevels',
  }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    courses: [
      { courseId: 'c-alg', courseCode: 'MATH-08476', courseName: 'Algebra I', gradeLevels: ['6', '7'], isActive: true },
      { courseId: 'c-ocs', courseCode: 'NCF-OCS-G68', courseName: 'Opt. Computer Science', gradeLevels: ['6', '7', '8'], isActive: true },
    ],
    isLoading: false,
  }),
  useCreateCourse: () => ({ mutateAsync: createCourse, isPending: false }),
  useUpdateCourse: () => ({ mutateAsync: updateCourse, isPending: false }),
}))

const existing = {
  courseId: '22222222-2222-2222-2222-222222222222',
  schoolId: '11111111-1111-1111-1111-111111111111',
  tenantId: 't',
  courseCode: 'NCF-MATH-G68',
  courseName: 'C. Mathematics',
  gradeLevels: ['6', '7', '8'],
  credits: 1,
  creditType: 'academic',
  subjectArea: 'mathematics',
  courseType: 'required',
  academicSubject: 'mathematics',
  curriculumRef: 'CDC_NCF_2076',
  typicalDuration: 'year',
  periodsPerWeek: 5,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as CourseResponseDto

async function pickSubject(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name: /^Subject/ }))
  await user.click(await screen.findByRole('option', { name }))
}

describe('CourseFormPage, create', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createCourse.mockResolvedValue({ courseId: '33333333-3333-3333-3333-333333333333' })
  })

  it('says which checks wait on the backend', () => {
    render(<CourseFormPage mode="create" />)
    expect(backendPending).toHaveBeenCalledWith('Course checks', [
      'POST /academics/courses/validate',
      'GET /academics/courses/code-availability',
    ])
    const checks = screen.getByRole('list', { name: 'Checks' })
    expect(within(checks).getByText('Server checks are waiting on the backend')).toBeInTheDocument()
  })

  it('tells the person that only students in the chosen grades can join', () => {
    render(<CourseFormPage mode="create" />)
    expect(screen.getByText('Only students in these grades can join this course.')).toBeInTheDocument()
  })

  it('suggests a free catalog code from subject and grades, and saves to the course page', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="create" />)

    await pickSubject(user, /Computer Science/)
    const grades = screen.getByRole('group', { name: 'Grades' })
    for (const g of ['6', '7', '8']) await user.click(within(grades).getByRole('button', { name: g }))

    // NCF-OCS-G68 is taken in this school, so the suggestion moves on.
    expect(screen.getByLabelText(/Course code/)).toHaveValue('NCF-OCS-G68-2')

    await user.type(screen.getByLabelText(/Course name/), 'Computer Science')
    await user.click(screen.getByRole('radio', { name: /^Elective/ }))
    await user.click(screen.getByRole('button', { name: /^Duration/ }))
    await user.click(await screen.findByRole('option', { name: 'Full Year' }))
    await user.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => expect(createCourse).toHaveBeenCalledTimes(1))
    expect(createCourse.mock.calls[0][0]).not.toHaveProperty('archived')
    expect(createCourse.mock.calls[0][0]).toMatchObject({
      schoolId: '11111111-1111-1111-1111-111111111111',
      courseCode: 'NCF-OCS-G68-2',
      courseName: 'Computer Science',
      academicSubject: 'optional_computer_science',
      subjectArea: 'technology',
      courseType: 'elective',
      creditType: 'elective',
      gradeLevels: ['6', '7', '8'],
      curriculumRef: 'CDC_NCF_2076',
      typicalDuration: 'year',
    })
    expect(navigate).toHaveBeenCalledWith({
      to: '/curriculum/$courseId',
      params: { courseId: '33333333-3333-3333-3333-333333333333' },
      search: { tab: undefined },
    })
  })

  it('lists what to fix, focuses the summary, and saves nothing', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="create" />)
    await user.click(screen.getByRole('button', { name: 'Create course' }))

    const summary = await screen.findByRole('alert', { name: /Fix these before you save/ })
    expect(summary).toHaveFocus()
    expect(within(summary).getByText(/at least one grade level/i)).toBeInTheDocument()
    expect(createCourse).not.toHaveBeenCalled()

    await user.click(within(summary).getByRole('link', { name: /at least one grade level/i }))
    expect(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '1' })).toHaveFocus()
  })

  it('warns about a look-alike course but still lets the person save', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="create" />)
    await pickSubject(user, /^Mathematics$/)
    await user.click(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '7' }))
    await user.type(screen.getByLabelText(/Course name/), 'algebra i')

    expect(screen.getByText('This looks like a course you already have.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open MATH-08476' })).toHaveAttribute('href', '/academics/curriculum/c-alg')
    expect(screen.getByRole('button', { name: 'Create course' })).toBeEnabled()
  })

  it('limits credit types to the course type', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="create" />)
    await user.click(screen.getByRole('radio', { name: /^AP/ }))
    await user.click(screen.getByRole('button', { name: /^Credit type/ }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(['AP'])
  })
})

describe('CourseFormPage, edit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateCourse.mockResolvedValue(existing)
  })

  it('locks the code, waits on the backend for impact, and lists changes', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="edit" course={existing} />)

    expect(backendPending).toHaveBeenCalledWith('Course checks and edit impact', [
      'POST /academics/courses/validate',
      'GET /academics/courses/:id/impact',
    ])
    const code = screen.getByRole('textbox', { name: /Course code/ })
    expect(code).toHaveAttribute('aria-readonly', 'true')
    expect(code).toHaveTextContent('NCF-MATH-G68')
    expect(screen.getByText('Nothing changed yet.')).toBeInTheDocument()

    const periods = screen.getByLabelText(/Periods a week/)
    await user.clear(periods)
    await user.type(periods, '6')
    const changes = screen.getByText('Periods a week', { selector: 'dt' }).parentElement as HTMLElement
    expect(changes).toHaveTextContent('was 5now 6')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateCourse).toHaveBeenCalledTimes(1))
    expect(updateCourse.mock.calls[0][0]).toMatchObject({
      courseId: existing.courseId,
      data: { periodsPerWeek: 6, courseName: 'C. Mathematics' },
    })
    expect(updateCourse.mock.calls[0][0].data).not.toHaveProperty('courseCode')
    // Never send `archived`: the archive flag is off (400 COURSE_ARCHIVE_NOT_ENABLED).
    expect(updateCourse.mock.calls[0][0].data).not.toHaveProperty('archived')
  })

  it('asks before throwing away changes', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="edit" course={existing} />)
    await user.type(screen.getByLabelText(/Course name/), ' II')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Discard your changes?')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('leaves without asking when nothing changed', async () => {
    const user = userEvent.setup()
    render(<CourseFormPage mode="edit" course={existing} />)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/curriculum/$courseId',
      params: { courseId: existing.courseId },
      search: { tab: undefined },
    })
  })
})
