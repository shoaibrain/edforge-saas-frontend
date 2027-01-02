/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ReactElement } from 'react'
import type { SectionWave1 } from '../../../../types/wave1'
import { ClassroomFormPage } from '../ClassroomFormPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const navigate = vi.fn()
const createSection = vi.fn()
const updateSection = vi.fn()
const apiGet = vi.fn()
const apiPost = vi.fn()
const never = () => new Promise(() => {})

let flags: Record<string, boolean> = {}
let canDelete = true
let canCreate = true
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: (flag: string) => flags[flag] ?? false,
  useResourcePermissions: () => ({ view: true, create: canCreate, edit: true, delete: canDelete }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children, to }: { children: React.ReactNode; to?: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  appLinkClick: () => () => {},
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))
const COURSES = [
  { courseId: 'c-sci', courseCode: 'NCF-SCI-G7', courseName: 'Science 7', gradeLevels: ['7'], periodsPerWeek: 6, isActive: true },
  { courseId: 'c-eng', courseCode: 'NCF-ENG-G68', courseName: 'English', gradeLevels: ['6', '7', '8'], isActive: true },
  { courseId: 'c-old', courseCode: 'OLD-1', courseName: 'Retired course', gradeLevels: ['7'], isActive: false },
]
let courseList = COURSES
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({ courses: courseList, isLoading: false }),
}))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: (_school: string, yearId?: string) => ({
    sections: yearId
      ? [
          { sectionId: 'sci-7a', courseId: 'c-sci', academicYearId: 'y-2083', sectionNumber: '7A', courseName: 'Science 7', primaryTeacherId: 't-thapa', primaryTeacherName: 'Bikash Thapa', coTeacherIds: ['t-gurung'], classPeriodId: 'p2', currentEnrollment: 20, maxEnrollment: 30, isActive: true },
          { sectionId: 'math-8a', courseId: 'c-math', academicYearId: 'y-2083', sectionNumber: '8A', courseName: 'Maths', primaryTeacherId: 't-sharma', classPeriodId: 'p1', currentEnrollment: 28, maxEnrollment: 30, isActive: true },
          { sectionId: 'nep-7b', courseId: 'c-nep', academicYearId: 'y-2083', sectionNumber: '7B', courseName: 'Nepali', primaryTeacherId: 't-other', locationId: 'r-204', classPeriodId: 'p3', currentEnrollment: 25, maxEnrollment: 30, isActive: true },
        ]
      : [],
    isLoading: false,
  }),
  useCreateSection: () => ({ mutateAsync: createSection, isPending: false }),
  useUpdateSection: () => ({ mutateAsync: updateSection, isPending: false }),
}))
vi.mock('../../../../hooks/useSchool', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083-academic-year', isCurrent: true, status: 'active' }] }),
  useGradingPeriods: () => ({ data: [] }),
}))
const staffMock = vi.hoisted(() => ({
  items: [
    { staffId: 't-sharma', firstName: 'Sita', lastSurname: 'Sharma', employmentStatus: 'active' },
    { staffId: 't-gurung', firstName: 'Anita', lastSurname: 'Gurung', employmentStatus: 'active' },
    { staffId: 't-thapa', firstName: 'Bikash', lastSurname: 'Thapa', employmentStatus: 'active' },
  ] as Array<{ staffId: string; firstName: string; lastSurname: string; employmentStatus?: string }>,
}))
vi.mock('../../../../hooks/useStaff', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useStaff')),
  useSchoolStaff: () => ({
    isSuccess: true,
    data: {
      items: staffMock.items,
    },
  }),
}))
const periodsMock = vi.hoisted(() => ({ none: false }))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolLocations: () => ({ data: { items: [{ locationId: 'r-204', roomNumber: 'Room 204', capacity: 30, isActive: true }] } }),
  useSchoolBellSchedules: () => ({ data: { items: [{ bellScheduleId: 'bell-1', classPeriods: [{ isAcademic: true }] }] } }),
  useSchoolClassPeriods: () => ({
    isSuccess: true,
    data: {
      items: periodsMock.none ? [] : [
        { periodId: 'early', classPeriodName: 'Early', startTime: '08:00', endTime: '08:45', sortOrder: 0, isAcademic: true },
        { periodId: 'p1', classPeriodName: 'Period 1', startTime: '10:00', endTime: '10:45', sortOrder: 1, isAcademic: true },
        { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:45', endTime: '11:30', sortOrder: 2, isAcademic: true },
        { periodId: 'tiffin', classPeriodName: 'Tiffin', startTime: '11:30', endTime: '12:00', sortOrder: 3, isAcademic: false },
        { periodId: 'p3', classPeriodName: 'Period 3', startTime: '12:00', endTime: '12:45', sortOrder: 4, isAcademic: true },
        { periodId: 'p4', classPeriodName: 'Period 4', startTime: '13:00', endTime: '13:45', sortOrder: 5, isAcademic: true, periodSet: 'Upper' },
      ],
    },
  }),
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({
  useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: schoolHours, isLoading: false }),
}))

let schoolHours: { startTime: string; endTime: string } | null = { startTime: '10:00', endTime: '16:00' }

type User = ReturnType<typeof userEvent.setup>

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

/** The server's reads: identifier free, availability and impact still loading unless a test says otherwise. */
function serverReads(over: Record<string, unknown> = {}) {
  apiGet.mockImplementation((url: string) => {
    const key = Object.keys(over).find((k) => url.includes(k))
    if (key) return Promise.resolve(over[key])
    if (url.includes('identifier-availability')) return Promise.resolve({ available: true, nextIdentifier: 'B' })
    return never()
  })
}

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, ...data } } as AxiosResponse)

async function choose(user: User, field: RegExp, option: RegExp | string) {
  const select = screen.getByRole('combobox', { name: field })
  await user.selectOptions(select, await within(select).findByRole('option', { name: option }))
}

async function startScience(user: User) {
  await choose(user, /^Course/, /Science 7/)
  await waitFor(() => expect(screen.getByLabelText(/Classroom identifier/)).toHaveValue('Science 7 A'))
}

const checks = () => screen.getByRole('list', { name: 'Checks' })

describe('ClassroomFormPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    flags = {}
    courseList = COURSES
    canCreate = true
    periodsMock.none = false
    schoolHours = { startTime: '10:00', endTime: '16:00' }
    createSection.mockResolvedValue({ sectionId: 'new-classroom' })
    apiPost.mockResolvedValue({ errors: [], warnings: [] })
    serverReads()
  })

  it('opened on a grade, offers its courses and chooses the only one; Show every course widens the list (#1038)', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" grade="8" />)
    expect(await screen.findByRole('combobox', { name: /Course/ })).toHaveDisplayValue(/^English/)
    await user.click(screen.getByRole('button', { name: 'Show every course' }))
    expect(screen.queryByRole('button', { name: 'Show every course' })).toBeNull()
  })

  it('a bell with periods but no class periods says so, not "No class periods yet" (#1038)', () => {
    periodsMock.none = true
    render(<ClassroomFormPage mode="create" />)
    expect(screen.getByText("The bell's periods aren't ready for classes")).toBeInTheDocument()
    expect(screen.queryByText('No class periods yet')).toBeNull()
  })

  it('offers to add a course when the school has none', async () => {
    courseList = []
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await user.click(screen.getByRole('button', { name: 'Add a course' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum/create' })
  })

  it('starts in the current year and checks the draft on the server once a course is chosen', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    expect(screen.getByRole('combobox', { name: /Academic year/ })).toHaveDisplayValue('2083 (current)')
    expect(document.body).not.toHaveTextContent('academic-year')
    expect(within(checks()).getByText('The year takes new classrooms')).toBeInTheDocument()
    expect(within(checks()).getByText('The school-wide check runs once a course is chosen')).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Retired course/ })).toBeNull()
    expect(apiPost).not.toHaveBeenCalled()

    await startScience(user)
    await waitFor(() => expect(within(checks()).getByText('The school-wide check found nothing else')).toBeInTheDocument())
    expect(apiPost).toHaveBeenLastCalledWith(`/academics/sections/check?schoolId=${SCHOOL}`, {
      mode: 'create',
      section: {
        sectionNumber: 'Science 7 A',
        maxEnrollment: 30,
        meetings: undefined,
        educationalEnvironment: 'Classroom',
        schoolId: SCHOOL,
        courseId: 'c-sci',
        academicYearId: 'y-2083',
      },
    })
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/identifier-availability', {
      schoolId: SCHOOL,
      courseId: 'c-sci',
      academicYearId: 'y-2083',
      identifier: 'Science 7 A',
      excludeSectionId: undefined,
    })
  })

  it('shows a clash only the server knows about and blocks saving into it', async () => {
    apiPost.mockResolvedValue({
      errors: [
        {
          code: 'SECTION_TEACHER_CLASH',
          severity: 'error',
          field: 'meetings',
          message: 'A teacher already teaches 8A Maths at this time.',
          meta: { dayOfWeek: 1, classPeriodId: 'p1', staffId: 't-gurung', sectionId: 'math-8a' },
        },
      ],
      warnings: [],
    })
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: /^Mon Period 1/ }))
    await waitFor(() => expect(within(checks()).getByText('Anita Gurung teaches 8A Maths on Mon, Period 1.')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Anita Gurung teaches 8A Maths on Mon, Period 1.')
    expect(createSection).not.toHaveBeenCalled()
  })

  it('takes the server’s word on a taken identifier and offers its next free one', async () => {
    serverReads({ 'identifier-availability': { available: false, existingSectionId: 'x', nextIdentifier: 'Science 7 B' } })
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    expect(await within(checks()).findByText('Science 7 A is already used this year. Next free: Science 7 B.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Use Science 7 B' })).toBeInTheDocument()
  })

  it('leaves out periods outside school hours, which the server refuses (S-5)', async () => {
    const view = render(<ClassroomFormPage mode="create" />)
    expect(screen.queryByText('Early')).not.toBeInTheDocument()
    expect(screen.getAllByText('Period 1').length).toBeGreaterThan(0)
    view.unmount()
    schoolHours = null
    render(<ClassroomFormPage mode="create" />)
    expect(screen.getAllByText('Early').length).toBeGreaterThan(0)
  })

  it('shows the read-only notice instead of the form to someone who may not create classrooms', () => {
    canCreate = false
    render(<ClassroomFormPage mode="create" />)
    expect(screen.getByText(/can't add one/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Create classroom/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    // The browser follows this link, so it carries the module's path.
    expect(screen.getByRole('link', { name: /classrooms/i })).toHaveAttribute('href', '/academics/classrooms')
  })

  it('labels a period row with its period set', () => {
    render(<ClassroomFormPage mode="create" />)
    expect(screen.getAllByText('Period 4 · Upper').length).toBeGreaterThan(0)
    expect(screen.queryByText('Period 4')).not.toBeInTheDocument()
    expect(screen.getAllByText('Period 3').length).toBeGreaterThan(0)
  })

  it('stripes the busy periods the server reports for the chosen teacher', async () => {
    serverReads({
      '/academics/sections/availability': {
        schoolDays: [0, 1, 2, 3, 4, 5],
        classPeriods: [],
        busy: [{ dayOfWeek: 2, classPeriodId: 'p3', reason: 'teacher', sectionId: 'soc-9c', label: '9C Social', staffId: 't-gurung' }],
        free: [],
      },
    })
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    expect(await screen.findByRole('button', { name: 'Tue Period 3: Teacher busy, 9C Social' })).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/availability', {
      schoolId: SCHOOL,
      academicYearId: 'y-2083',
      termId: undefined,
      staffIds: 't-gurung',
      locationId: undefined,
      excludeSectionId: undefined,
    })
  })

  it('puts a refused save on the field it was refused for', async () => {
    createSection.mockRejectedValueOnce(
      envelope(400, {
        code: 'SECTION_ROOM_CLASH',
        message: 'The room is already used by 7B Nepali at this time.',
        meta: { dayOfWeek: 1, classPeriodId: 'p1', locationId: 'r-204', sectionId: 'nep-7b' },
      }),
    )
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(await screen.findAllByText('The room has 7B Nepali on Mon, Period 1.')).not.toHaveLength(0)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('shows the course’s other classrooms, who can join, and the next free identifier', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)

    expect(screen.getByText('Classrooms of Science 7 this year: 1')).toBeInTheDocument()
    expect(screen.getByText('Bikash Thapa', { ignore: 'option' })).toBeInTheDocument()
    expect(screen.getByText('Only students in Grades 7 can join this classroom.')).toBeInTheDocument()
    expect(within(checks()).getByText('Science 7 A is free for this course this year')).toBeInTheDocument()
  })

  it('suggests a recognisable first identifier and never doubles the course in the name', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await choose(user, /^Course/, /English · NCF-ENG-G68/)
    await waitFor(() => expect(screen.getByLabelText(/Classroom identifier/)).toHaveValue('English A'))
    expect(screen.getByLabelText(/Display name/)).toHaveAttribute('placeholder', 'English A')
    expect(screen.queryByText('SectionIdentifier')).toBeNull()
  })

  it('warns when an identifier is too vague to find on a report', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    expect(screen.getByText(/Name it the way people will find it on reports and timetables/)).toBeInTheDocument()
    const field = screen.getByLabelText(/Classroom identifier/)
    await user.clear(field)
    await user.type(field, 'B')
    expect(screen.getByText(/"B" alone is hard to recognise on a report/)).toBeInTheDocument()
  })

  it('flags a taken identifier and offers the free one', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)

    const field = screen.getByLabelText(/Classroom identifier/)
    await user.clear(field)
    await user.type(field, '7a')
    expect(screen.getByText('7a is already a classroom of this course this year.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use Science 7 A' }))
    expect(field).toHaveValue('Science 7 A')
  })

  it('stripes the periods a teacher or room already uses, and blocks saving into a clash', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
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
    render(<ClassroomFormPage mode="create" />)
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
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: 'Add co-teacher' }))
    await choose(user, /^Co-teacher 1/, 'Anita Gurung')

    expect(within(checks()).getByText('Listed twice: Anita Gurung')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    expect(createSection).not.toHaveBeenCalled()
  })

  it('suggests free times and saves the week as meetings, with the staff and environment', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')

    await user.click(screen.getByRole('button', { name: 'Suggest free times' }))
    expect(screen.getByText('Placed 6 of 6 periods a week')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
    expect(createSection.mock.calls[0][0]).toEqual({
      courseId: 'c-sci',
      schoolId: SCHOOL,
      academicYearId: 'y-2083',
      termId: undefined,
      sectionNumber: 'Science 7 A',
      sectionName: undefined,
      primaryTeacherId: 't-gurung',
      locationId: undefined,
      maxEnrollment: 30,
      classPeriodId: 'p1',
      meetings: [0, 1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, classPeriodId: 'p1' })),
      staff: [{ staffId: 't-gurung', classroomPosition: 'TeacherOfRecord' }],
      educationalEnvironment: 'Classroom',
      instructionLanguage: undefined,
    })
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/new-classroom' })
  })

  it('saves several meetings a week, co-teachers in their positions, and the teaching language', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    await user.click(screen.getByRole('button', { name: 'Add co-teacher' }))
    await choose(user, /^Co-teacher 1/, 'Sita Sharma')
    await choose(user, /^Role/, 'Substitute teacher')
    await choose(user, /^Learning environment/, 'Laboratory')
    await choose(user, /^Teaching language/, 'Nepali')
    // Both teachers are free at Period 3 (Period 1 and 2 are taken by their other classrooms).
    await user.click(screen.getByRole('button', { name: /^Mon Period 3/ }))
    await user.click(screen.getByRole('button', { name: /^Wed Period 3/ }))
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))

    // Fewer periods than the course asks for is a warning, confirmed before saving.
    await user.click(await screen.findByRole('button', { name: 'Create anyway' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
    expect(createSection.mock.calls[0][0]).toMatchObject({
      classPeriodId: 'p3',
      meetings: [
        { dayOfWeek: 1, classPeriodId: 'p3' },
        { dayOfWeek: 3, classPeriodId: 'p3' },
      ],
      staff: [
        { staffId: 't-gurung', classroomPosition: 'TeacherOfRecord' },
        { staffId: 't-sharma', classroomPosition: 'SubstituteTeacher' },
      ],
      educationalEnvironment: 'Laboratory',
      instructionLanguage: 'nep',
    })
    expect(createSection.mock.calls[0][0]).not.toHaveProperty('coTeacherIds')
  }, 20_000)

  it('asks before creating with warnings', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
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
    createSection.mockRejectedValueOnce(
      envelope(409, { code: 'SECTION_IDENTIFIER_TAKEN', message: "Section number '7B' already exists for this course this year", meta: { suggestion: '7C' } }),
    )
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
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
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Discard this classroom?')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('has no daily-register toggle while acadRegisterSections is off', () => {
    render(<ClassroomFormPage mode="create" />)
    expect(screen.queryByRole('switch', { name: /Daily register/ })).not.toBeInTheDocument()
  })

  it('with acadRegisterSections on, saves the daily-register toggle', async () => {
    flags = { acadRegisterSections: true }
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="create" />)
    await startScience(user)
    await choose(user, /^Teacher of record/, 'Anita Gurung')
    const toggle = screen.getByRole('switch', { name: /Daily register/ })
    expect(screen.getByText('This classroom takes the daily register.')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.click(toggle)
    await user.click(screen.getByRole('button', { name: 'Suggest free times' }))
    await user.click(screen.getByRole('button', { name: 'Create classroom' }))
    await waitFor(() => expect(createSection).toHaveBeenCalledTimes(1))
    expect(createSection.mock.calls[0][0]).toMatchObject({ courseId: 'c-sci', keepsDailyRegister: true })
  })
})

const stored: SectionWave1 = {
  sectionId: 'sci-7a',
  schoolId: SCHOOL,
  tenantId: 't',
  courseId: 'c-sci',
  courseName: 'Science 7',
  academicYearId: 'y-2083',
  sectionNumber: '7A',
  primaryTeacherId: 't-thapa',
  primaryTeacherName: 'Bikash Thapa',
  coTeacherIds: ['t-gurung'],
  classPeriodId: 'p2',
  maxEnrollment: 30,
  currentEnrollment: 20,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as SectionWave1

const changeRow = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement as HTMLElement

const impact = (over: Record<string, unknown> = {}) => ({
  sectionId: 'sci-7a',
  enrolledStudents: 20,
  attendanceDays: 34,
  gradeRecords: 120,
  classworkItems: 6,
  identifierLocked: true,
  ...over,
})

describe('ClassroomFormPage, edit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    flags = {}
    canDelete = true
    updateSection.mockResolvedValue(stored)
    apiPost.mockResolvedValue({ errors: [], warnings: [] })
    serverReads()
  })

  it('fixes course, year and term, and loads what is recorded only when asked', async () => {
    serverReads({ '/impact': impact() })
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.getByRole('textbox', { name: 'Course' })).toHaveTextContent('Science 7 · NCF-SCI-G7')
    expect(screen.getByRole('textbox', { name: 'Academic year' })).toHaveTextContent('2083')
    expect(screen.getByRole('textbox', { name: 'Runs for' })).toHaveTextContent('Full year')
    expect(screen.queryByRole('combobox', { name: /^Course/ })).toBeNull()
    expect(screen.getByText(/Attendance and marks for its 20 students belong to Science 7 in 2083\./)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('academic-year')
    expect(screen.getByLabelText(/Classroom identifier/)).toHaveValue('7A')
    expect(apiGet).not.toHaveBeenCalledWith('/academics/sections/sci-7a/impact', expect.anything())

    await user.click(screen.getByRole('button', { name: 'Show what’s recorded' }))
    expect(await screen.findByText('Students 20 · Attendance days 34 · Marks 120 · Classwork 6.')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/sci-7a/impact', { schoolId: SCHOOL })
  })

  it('keeps the identifier once attendance or marks use it', async () => {
    serverReads({ '/impact': impact() })
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    const field = screen.getByLabelText(/Classroom identifier/)
    await user.clear(field)
    await user.type(field, '7Z')
    expect(
      await within(checks()).findByText('Attendance or marks are recorded under the identifier, so it stays as it is.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Attendance or marks are recorded under the identifier')
    expect(updateSection).not.toHaveBeenCalled()
  })

  it('reads stored meetings, positions, environment and language', () => {
    render(
      <ClassroomFormPage
        mode="edit"
        section={{
          ...stored,
          meetings: [
            { dayOfWeek: 1, classPeriodId: 'p1' },
            { dayOfWeek: 3, classPeriodId: 'p3' },
          ],
          staff: [
            { staffId: 't-thapa', classroomPosition: 'TeacherOfRecord' },
            { staffId: 't-gurung', classroomPosition: 'SupportTeacher' },
          ],
          educationalEnvironment: 'Laboratory',
          instructionLanguage: 'nep',
        }}
      />,
    )
    expect(screen.getByRole('button', { name: /^Mon Period 1/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Wed Period 3/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Sun Period 2/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('combobox', { name: /^Role/ })).toHaveDisplayValue('Support teacher')
    expect(screen.getByRole('combobox', { name: /^Learning environment/ })).toHaveDisplayValue('Laboratory')
    expect(screen.getByRole('combobox', { name: /^Teaching language/ })).toHaveDisplayValue('Nepali')
    expect(screen.getByText('Nothing changed yet.')).toBeInTheDocument()
  })

  it('says a closed classroom can’t change', async () => {
    updateSection.mockRejectedValueOnce(envelope(409, { code: 'SECTION_CLOSED', message: 'Section is closed', meta: { sectionId: 'sci-7a' } }))
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    const name = screen.getByLabelText(/Display name/)
    await user.type(name, 'Science lab')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('This classroom is closed, so it can’t change.')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('sends the version it read, and says plainly when someone else saved first (#1720)', async () => {
    updateSection.mockRejectedValueOnce(envelope(409, { code: 'SECTION_VERSION_CONFLICT', message: 'changed', meta: { sectionId: 'sci-7a', currentVersion: 4 } }))
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={{ ...stored, version: 3 }} />)
    await user.type(screen.getByLabelText(/Display name/), 'Science lab')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Someone else changed this classroom')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload classroom' })).toBeInTheDocument()
    expect(updateSection).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ expectedVersion: 3 }) }))
    expect(navigate).not.toHaveBeenCalled()
  })

  it('sends no version for a classroom read before the server had one', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    await user.type(screen.getByLabelText(/Display name/), 'Science lab')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalled())
    expect(updateSection.mock.calls[0]![0].data).not.toHaveProperty('expectedVersion')
  })

  it('reads the stored single period as every school day, and never clashes with itself', () => {
    render(<ClassroomFormPage mode="edit" section={stored} />)
    for (const day of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${day} Period 2`) })).toHaveAttribute('aria-pressed', 'true')
    }
    expect(screen.getByText('Nothing changed yet.')).toBeInTheDocument()
    expect(within(checks()).getByText('Teachers are free at the placed periods')).toBeInTheDocument()
  })

  it('lists a teacher change, asks when it starts, and saves', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.queryByLabelText('Teacher, room and timetable changes start')).toBeNull()

    await choose(user, /^Teacher of record/, 'Sita Sharma')
    expect(changeRow('Teacher of record')).toHaveTextContent('was Bikash Thapanow Sita Sharma')
    const start = screen.getByLabelText('Teacher, room and timetable changes start')
    fireEvent.change(start, { target: { value: '2026-01-05' } })
    // The dry run checks the dated change too.
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        `/academics/sections/check?schoolId=${SCHOOL}`,
        expect.objectContaining({ mode: 'update', schoolId: SCHOOL, sectionId: 'sci-7a', section: expect.objectContaining({ effectiveDate: '2026-01-05' }) }),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0]).toEqual({
      sectionId: 'sci-7a',
      schoolId: SCHOOL,
      data: {
        sectionNumber: '7A',
        sectionName: '',
        primaryTeacherId: 't-sharma',
        locationId: undefined,
        maxEnrollment: 30,
        classPeriodId: 'p2',
        meetings: [0, 1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, classPeriodId: 'p2' })),
        staff: [
          { staffId: 't-sharma', classroomPosition: 'TeacherOfRecord' },
          { staffId: 't-gurung', classroomPosition: 'AssistantTeacher' },
        ],
        educationalEnvironment: 'Classroom',
        instructionLanguage: undefined,
        effectiveDate: '2026-01-05',
      },
    })
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/sci-7a' })
  })

  it('says Left only of a teacher whose record says so', async () => {
    const all = staffMock.items
    staffMock.items = all.map((s) => (s.staffId === 't-thapa' ? { ...s, employmentStatus: 'resigned' } : s))
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.getByRole('combobox', { name: /^Teacher of record/ })).toHaveDisplayValue('Left Bikash Thapa')
    staffMock.items = all
  })

  it('names a teacher missing from the list without calling them Left, and keeps them on save', async () => {
    const all = staffMock.items
    staffMock.items = all.filter((s) => s.staffId === 't-sharma')
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(document.body).not.toHaveTextContent(/Left /)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0].data.staff).toEqual([
      { staffId: 't-thapa', classroomPosition: 'TeacherOfRecord' },
      { staffId: 't-gurung', classroomPosition: 'AssistantTeacher' },
    ])
    staffMock.items = all
  })

  it('saves removing every co-teacher instead of dropping it', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    await user.click(screen.getByRole('button', { name: 'Remove co-teacher 1' }))
    expect(changeRow('Co-teachers')).toHaveTextContent('was Anita Gurung (Assistant teacher)now —')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0].data.staff).toEqual([{ staffId: 't-thapa', classroomPosition: 'TeacherOfRecord' }])
  })

  it('blocks a capacity under the students already enrolled', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    const students = screen.getByLabelText(/^Students/)
    await user.clear(students)
    await user.type(students, '15')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('20 students are already in this classroom.')
    expect(updateSection).not.toHaveBeenCalled()
  })

  it('hides Close while closing is switched off (acadSectionClosedLock)', () => {
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.queryByRole('button', { name: 'Close classroom' })).not.toBeInTheDocument()
  })

  it('with the flag on, Close opens the classroom’s close step, students and all', async () => {
    flags = { acadSectionClosedLock: true }
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.getByText('Ends the classroom on a date and keeps all of its history. You choose where its students go.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close classroom' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/sci-7a', search: { mode: 'close' } })
  })

  it('asks before leaving unsaved changes for the close step', async () => {
    flags = { acadSectionClosedLock: true }
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    await choose(user, /^Teacher of record/, 'Sita Sharma')
    await user.click(screen.getByRole('button', { name: 'Close classroom' }))
    expect(navigate).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/sci-7a', search: { mode: 'close' } })
  })

  it('offers no Close to people who may not delete classrooms', () => {
    flags = { acadSectionClosedLock: true }
    canDelete = false
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.queryByRole('button', { name: 'Close classroom' })).not.toBeInTheDocument()
  })

  it('offers no Close on a classroom that is already closed', () => {
    flags = { acadSectionClosedLock: true }
    render(<ClassroomFormPage mode="edit" section={{ ...stored, status: 'closed' }} />)
    expect(screen.queryByRole('button', { name: 'Close classroom' })).not.toBeInTheDocument()
  })

  it('with acadRegisterSections on, reads the stored toggle and lists a change to it', async () => {
    flags = { acadRegisterSections: true }
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={{ ...stored, keepsDailyRegister: true }} />)
    const toggle = screen.getByRole('switch', { name: /Daily register/ })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await user.click(toggle)
    expect(changeRow('Daily register')).toHaveTextContent('was Yesnow No')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0].data.keepsDailyRegister).toBe(false)
  })

  it('sends no daily-register value while acadRegisterSections is off', async () => {
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={{ ...stored, keepsDailyRegister: true }} />)
    await choose(user, /^Teacher of record/, 'Sita Sharma')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0].data).not.toHaveProperty('keepsDailyRegister')
  })

  it('picker excludes resigned and terminated staff and keeps on_leave staff (#1130)', async () => {
    staffMock.items = [
      { staffId: 't-sharma', firstName: 'Sita', lastSurname: 'Sharma', employmentStatus: 'active' },
      { staffId: 't-leave', firstName: 'Maya', lastSurname: 'Lama', employmentStatus: 'on_leave' },
      { staffId: 't-resigned', firstName: 'Ram', lastSurname: 'Karki', employmentStatus: 'resigned' },
      { staffId: 't-terminated', firstName: 'Hari', lastSurname: 'Poudel', employmentStatus: 'terminated' },
    ]
    render(<ClassroomFormPage mode="create" />)
    expect(within(screen.getByRole('combobox', { name: /^Teacher of record/ })).getByRole('option', { name: 'Sita Sharma' })).toBeInTheDocument()
    expect(within(screen.getByRole('combobox', { name: /^Teacher of record/ })).getByRole('option', { name: 'Maya Lama' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Ram Karki/ })).toBeNull()
    expect(screen.queryByRole('option', { name: /Hari Poudel/ })).toBeNull()
  })

  it('edit mode keeps resigned current teacher as Left <name> and saves other fields (#1130)', async () => {
    staffMock.items = [
      { staffId: 't-sharma', firstName: 'Sita', lastSurname: 'Sharma', employmentStatus: 'active' },
      { staffId: 't-thapa', firstName: 'Bikash', lastSurname: 'Thapa', employmentStatus: 'resigned' },
    ]
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    expect(screen.getByRole('combobox', { name: /^Teacher of record/ })).toHaveDisplayValue('Left Bikash Thapa')
    const name = screen.getByLabelText(/Display name/)
    await user.clear(name)
    await user.type(name, 'Science lab')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateSection).toHaveBeenCalledTimes(1))
    expect(updateSection.mock.calls[0][0].data).toMatchObject({ primaryTeacherId: 't-thapa', sectionName: 'Science lab' })
  })

  it('409 STAFF_EMPLOYMENT_ENDED shows field error on teacher picker (#1130)', async () => {
    staffMock.items = [
      { staffId: 't-sharma', firstName: 'Sita', lastSurname: 'Sharma', employmentStatus: 'active' },
      { staffId: 't-thapa', firstName: 'Bikash', lastSurname: 'Thapa', employmentStatus: 'active' },
    ]
    updateSection.mockRejectedValueOnce(
      envelope(409, {
        code: 'STAFF_EMPLOYMENT_ENDED',
        staffId: 't-sharma',
        employmentStatus: 'resigned',
        message: 'Staff employment has ended',
      }),
    )
    const user = userEvent.setup()
    render(<ClassroomFormPage mode="edit" section={stored} />)
    await choose(user, /^Teacher of record/, 'Sita Sharma')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect((await screen.findAllByText('Sita Sharma has left and cannot be given a classroom')).length).toBeGreaterThanOrEqual(1)
  })
})
