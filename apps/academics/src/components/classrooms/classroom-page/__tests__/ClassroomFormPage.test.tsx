/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { ClassroomFormPage } from '../ClassroomFormPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const navigate = vi.fn()
const createSection = vi.fn()
const backendPending = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...args: unknown[]) => backendPending(...args) }))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    courses: [
      { courseId: 'c-sci', courseCode: 'NCF-SCI-G7', courseName: 'Science 7', gradeLevels: ['7'], periodsPerWeek: 6, isActive: true },
      { courseId: 'c-old', courseCode: 'OLD-1', courseName: 'Retired course', gradeLevels: ['7'], isActive: false },
    ],
    isLoading: false,
  }),
}))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: (_school: string, yearId?: string) => ({
    sections: yearId
      ? [
          { sectionId: 'sci-7a', courseId: 'c-sci', academicYearId: 'y-2083', sectionNumber: '7A', courseName: 'Science 7', primaryTeacherId: 't-thapa', primaryTeacherName: 'Bikash Thapa', currentEnrollment: 20, maxEnrollment: 30, isActive: true },
          { sectionId: 'math-8a', courseId: 'c-math', academicYearId: 'y-2083', sectionNumber: '8A', courseName: 'Maths', primaryTeacherId: 't-sharma', classPeriodId: 'p1', currentEnrollment: 28, maxEnrollment: 30, isActive: true },
          { sectionId: 'nep-7b', courseId: 'c-nep', academicYearId: 'y-2083', sectionNumber: '7B', courseName: 'Nepali', primaryTeacherId: 't-other', locationId: 'r-204', classPeriodId: 'p3', currentEnrollment: 25, maxEnrollment: 30, isActive: true },
        ]
      : [],
    isLoading: false,
  }),
  useCreateSection: () => ({ mutateAsync: createSection, isPending: false }),
}))
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active' }] }),
  useGradingPeriods: () => ({ data: [] }),
}))
vi.mock('../../../../hooks/useStaff', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useStaff')),
  useSchoolStaff: () => ({
    data: {
      items: [
        { staffId: 't-sharma', firstName: 'Sita', lastSurname: 'Sharma' },
        { staffId: 't-gurung', firstName: 'Anita', lastSurname: 'Gurung' },
        { staffId: 't-thapa', firstName: 'Bikash', lastSurname: 'Thapa' },
      ],
    },
  }),
}))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolLocations: () => ({ data: { items: [{ locationId: 'r-204', roomNumber: 'Room 204', capacity: 30, isActive: true }] } }),
  useSchoolClassPeriods: () => ({
    data: {
      items: [
        { periodId: 'p1', classPeriodName: 'Period 1', startTime: '10:00', endTime: '10:45', sortOrder: 1, isAcademic: true },
        { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:45', endTime: '11:30', sortOrder: 2, isAcademic: true },
        { periodId: 'tiffin', classPeriodName: 'Tiffin', startTime: '11:30', endTime: '12:00', sortOrder: 3, isAcademic: false },
        { periodId: 'p3', classPeriodName: 'Period 3', startTime: '12:00', endTime: '12:45', sortOrder: 4, isAcademic: true },
      ],
    },
  }),
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({
  useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], isLoading: false }),
}))

type User = ReturnType<typeof userEvent.setup>

async function choose(user: User, field: RegExp, option: RegExp | string) {
  await user.click(screen.getByRole('button', { name: field }))
  await user.click(await screen.findByRole('option', { name: option }))
}

async function startScience(user: User) {
  await choose(user, /^Course/, /Science 7/)
  await waitFor(() => expect(screen.getByLabelText(/Classroom identifier/)).toHaveValue('7B'))
}

const checks = () => screen.getByRole('list', { name: 'Checks' })

describe('ClassroomFormPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createSection.mockResolvedValue({ sectionId: 'new-classroom' })
  })

  it('starts in the current year and says which checks wait on the backend', () => {
    render(<ClassroomFormPage />)
    expect(backendPending).toHaveBeenCalledWith('Classroom checks on the server', [
      'POST /academics/sections/check',
      'GET /academics/sections/identifier-availability',
    ])
    expect(within(checks()).getByText('The year takes new classrooms')).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Retired course/ })).toBeNull()
  })

  it('shows the course’s other classrooms, who can join, and the next free identifier', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)

    expect(screen.getByText('Classrooms of Science 7 this year: 1')).toBeInTheDocument()
    expect(screen.getByText('Bikash Thapa')).toBeInTheDocument()
    expect(screen.getByText('Only students in Grades 7 can join this classroom.')).toBeInTheDocument()
    expect(within(checks()).getByText('7B is free for this course this year')).toBeInTheDocument()
  })

  it('flags a taken identifier and offers the free one', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)

    const field = screen.getByLabelText(/Classroom identifier/)
    await user.clear(field)
    await user.type(field, '7a')
    expect(screen.getByText('7a is already a classroom of this course this year.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use 7B' }))
    expect(field).toHaveValue('7B')
  })

  it('stripes the periods a teacher or room already uses, and blocks saving into a clash', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Sita Sharma')
    await choose(user, /^Room/, /Room 204/)

    expect(screen.getByRole('button', { name: 'Sun Period 1: Teacher busy, 8A Maths' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mon Period 3: Room busy, 7B Nepali' })).toBeInTheDocument()
    expect(screen.getByText('Tiffin · 11:30–12:00')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Sun Period 1/ }))
    expect(within(checks()).getByText('Sita Sharma teaches 8A Maths on Sun, Period 1.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Sita Sharma teaches 8A Maths on Sun, Period 1.')
    expect(createSection).not.toHaveBeenCalled()
  })

  it('keeps a long identifier out of the timetable cells, where it would not fit', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    const field = screen.getByLabelText(/Classroom identifier/)
    await user.clear(field)
    await user.type(field, 'Grade 7 Section C')
    await user.click(screen.getByRole('button', { name: /^Tue Period 2/ }))
    expect(screen.getByRole('button', { name: /^Tue Period 2/ })).toHaveTextContent(/^This classroom$/)

    await user.clear(field)
    await user.type(field, '7C')
    expect(screen.getByRole('button', { name: /^Tue Period 2/ })).toHaveTextContent(/^7CThis classroom$/)
  })

  it('blocks the teacher of record listed again as a co-teacher', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: 'Add co-teacher' }))
    await choose(user, /^Co-teacher 1/, 'Anita Gurung')

    expect(within(checks()).getByText('Listed twice: Anita Gurung')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(createSection).not.toHaveBeenCalled()
  })

  it('suggests free times and saves a same-period-every-day week as today’s single period', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')

    await user.click(screen.getByRole('button', { name: 'Suggest free times' }))
    expect(backendPending).toHaveBeenCalledWith('Free times across the school', ['GET /academics/sections/availability'])
    expect(screen.getByText('Placed 6 of 6 periods a week')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
    expect(createSection.mock.calls[0][0]).toEqual({
      courseId: 'c-sci',
      schoolId: SCHOOL,
      academicYearId: 'y-2083',
      termId: undefined,
      sectionNumber: '7B',
      sectionName: undefined,
      primaryTeacherId: 't-gurung',
      coTeacherIds: undefined,
      locationId: undefined,
      classPeriodId: 'p1',
      maxEnrollment: 30,
    })
    expect(backendPending).not.toHaveBeenCalledWith('More than one period a week', expect.anything())
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/new-classroom' })
  })

  it('saves the first meeting and waits on the backend for the rest', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: /^Mon Period 2/ }))
    await user.click(screen.getByRole('button', { name: /^Wed Period 3/ }))
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))

    // Fewer periods than the course asks for is a warning, confirmed before saving.
    await user.click(await screen.findByRole('button', { name: 'Create anyway' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
    expect(createSection.mock.calls[0][0]).toMatchObject({ classPeriodId: 'p2' })
    expect(backendPending).toHaveBeenCalledWith('More than one period a week', ['POST|PATCH /academics/sections · meetings[]'])
  })

  it('asks before creating with warnings', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await choose(user, /^Room/, /Room 204/)
    const students = screen.getByLabelText(/^Students/)
    await user.clear(students)
    await user.type(students, '35')

    expect(screen.getByText('The room seats 30, fewer than the 35 students this classroom takes.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(await screen.findByText('Create with warnings (1)?')).toBeInTheDocument()
    expect(createSection).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Create anyway' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
  })

  it('puts the server’s taken-identifier answer on the field', async () => {
    const response = { status: 409, data: { statusCode: 409, message: "Section number '7B' already exists for this course" } }
    createSection.mockRejectedValueOnce(new AxiosError('Conflict', 'ERR_BAD_REQUEST', undefined, undefined, response as AxiosResponse))
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    // On the field and in the error summary.
    expect(
      await screen.findAllByText('This identifier is already used by a classroom of this course. Choose another.'),
    ).toHaveLength(2)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('asks before throwing away what was entered', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage />)
    await startScience(user)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Discard this classroom?')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })
})
