/// <reference types="@testing-library/jest-dom" />
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { initI18n } from '@edforge/i18n'
import type { CourseResponseDto } from '@aibrains/shared-types'
import type { CourseImpactResponse, GradeLevelRulesResponse, ValidateCourseResponse } from '../../../../types/wave1'
import { CourseFormPage } from '../CourseFormPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const COURSE = '22222222-2222-2222-2222-222222222222'
const ALG = '44444444-4444-4444-4444-444444444444'
const navigate = vi.fn()
let standardsOn = false

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: (flag: string) => flag === 'acadStandards' && standardsOn,
  // A school admin: the read-only notice has its own test.
  useResourcePermissions: () => ({ view: true, create: true, edit: true, delete: true, manage: true }),
}))
vi.mock('@edforge/forms', async () => ({
  ...(await vi.importActual<object>('@edforge/forms')),
  useTenantContext: () => ({ archetype: 'PABSON', country: 'NPL' }),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => ({
    options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((g) => ({ value: g, label: g })),
    isLoading: false,
    source: 'enabledGradeLevels',
  }),
}))
vi.mock('../../../../hooks/useCourses', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useCourses')),
  useAllSchoolCourses: () => ({
    courses: [
      { courseId: ALG, courseCode: 'ALG-1', courseName: 'Algebra I', gradeLevels: ['6', '7'], isActive: true },
      { courseId: 'c-ocs', courseCode: 'NCF-OCS-G68', courseName: 'Opt. Computer Science', gradeLevels: ['6', '7', '8'], isActive: true },
    ],
    total: 2,
    isLoading: false,
  }),
}))

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiPatch = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: (...a: unknown[]) => apiPatch(...a),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const envelope = (status: number, code: string, message: string, meta: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'BAD_REQUEST', code, message, meta } } })

const RULES: GradeLevelRulesResponse = {
  schoolId: SCHOOL,
  archetype: 'PABSON',
  version: '2076.1',
  curriculumRef: 'CDC_NCF_2076',
  requirementLabels: { compulsory: 'Compulsory', optional: 'Optional', school_added: 'School-added' },
  bands: [
    {
      key: 'grades_4_8',
      label: 'Grades 4–8',
      grades: ['4', '5', '6', '7', '8'],
      creditBearing: true,
      compulsory: [{ key: 'mathematics', label: 'Mathematics', academicSubjects: ['mathematics'] }],
      optionalGroups: [],
      streams: [],
      creditHourDefaults: [],
    },
    {
      key: 'grades_9_10',
      label: 'Grades 9–10',
      grades: ['9', '10'],
      creditBearing: true,
      compulsory: [{ key: 'mathematics', label: 'Mathematics', academicSubjects: ['mathematics'] }],
      optionalGroups: [
        { key: 'optional_i_ii', label: 'Optional I and II', choose: 2, academicSubjects: ['optional_computer_science'] },
      ],
      streams: [],
      creditHourDefaults: [],
    },
  ],
}

let validation: ValidateCourseResponse
let impact: CourseImpactResponse
let taken: Record<string, string | undefined>

function routeGet(url: string, params?: Record<string, unknown>) {
  if (url === '/academics/grade-level-rules') return Promise.resolve(RULES)
  if (url === '/academics/courses/code-availability') {
    const code = String(params?.code)
    return Promise.resolve(
      code in taken ? { available: false, existingCourseId: ALG, suggestion: taken[code] } : { available: true },
    )
  }
  if (url === `/academics/courses/${COURSE}/impact`) return Promise.resolve(impact)
  if (url === '/academics/learning-standards') {
    const std = (id: string, code: string, description: string, gradeLevels: string[]) => ({ learningStandardId: id, contentStandardId: 'ncf', schoolId: SCHOOL, learningStandardItemCode: code, description, gradeLevels })
    return Promise.resolve({ items: [std('ls-6', 'MAT.6.1', 'Adds fractions', ['6']), std('ls-9', 'MAT.9.1', 'Solves quadratics', ['9']), std('ls-any', 'MAT.C1', 'Reasons with numbers', [])] })
  }
  return Promise.reject(new Error(`unexpected GET ${url}`))
}

function routePost(url: string, body: unknown) {
  if (url === '/academics/courses/validate') return Promise.resolve(validation)
  if (url === '/academics/courses') return Promise.resolve({ ...(body as object), courseId: '33333333-3333-3333-3333-333333333333' })
  return Promise.reject(new Error(`unexpected POST ${url}`))
}

const existing = {
  courseId: COURSE,
  schoolId: SCHOOL,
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

function renderPage(props: Parameters<typeof CourseFormPage>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CourseFormPage {...props} />
    </QueryClientProvider>,
  )
}

const validateBodies = () => apiPost.mock.calls.filter(([url]) => url === '/academics/courses/validate').map(([, body]) => body)
const checks = () => screen.getByRole('list', { name: 'Checks' })

async function pickSubject(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const select = screen.getByRole('combobox', { name: /^Subject/ })
  await user.selectOptions(select, await within(select).findByRole('option', { name }))
}

async function fillRest(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(screen.getByLabelText(/Course name/), name)
  await user.click(screen.getByRole('radio', { name: /^Elective/ }))
  await user.selectOptions(screen.getByRole('combobox', { name: /^Duration/ }), 'Full Year')
}

beforeEach(() => {
  vi.clearAllMocks()
  standardsOn = false
  validation = { errors: [], warnings: [] }
  impact = { activeSectionCount: 0, activeSectionsByGrade: [], examCount: 0, timetableSlots: 0 }
  taken = {}
  apiGet.mockImplementation(routeGet)
  apiPost.mockImplementation(routePost)
  apiPatch.mockImplementation((_url: string, body: unknown) => Promise.resolve({ ...existing, ...(body as object) }))
})

describe('CourseFormPage, create', () => {
  it('waits to check the rules until there is something to check', () => {
    renderPage({ mode: 'create' })
    expect(within(checks()).getByText('Course rules get checked as you fill the form')).toBeInTheDocument()
    expect(validateBodies()).toEqual([])
  })

  it('tells the person that only students in the chosen grades can join', () => {
    renderPage({ mode: 'create' })
    expect(screen.getByText('Only students in these grades can join this course.')).toBeInTheDocument()
  })

  it('suggests a free catalog code, checks it with the server, and saves to the course page', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'create' })

    await pickSubject(user, /^Computer Science \(Optional\)$/)
    const grades = screen.getByRole('group', { name: 'Grades' })
    for (const g of ['6', '7', '8']) await user.click(within(grades).getByRole('button', { name: g }))

    // NCF-OCS-G68 is taken in this school, so the suggestion moves on.
    expect(screen.getByLabelText(/Course code/)).toHaveValue('NCF-OCS-G68-2')
    expect(await within(checks()).findByText('Code NCF-OCS-G68-2 is free in this school')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/courses/code-availability', { schoolId: SCHOOL, code: 'NCF-OCS-G68-2' })

    await fillRest(user, 'Computer Science')
    expect(await within(checks()).findByText('Meets every course rule', {}, { timeout: 2000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create course' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/academics/courses', expect.anything()))
    const created = apiPost.mock.calls.find(([url]) => url === '/academics/courses')?.[1]
    expect(created).not.toHaveProperty('archived')
    expect(created).toMatchObject({
      schoolId: SCHOOL,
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
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/curriculum/$courseId',
        params: { courseId: '33333333-3333-3333-3333-333333333333' },
        search: { tab: undefined },
      }),
    )
  })

  it('says whose code a typed code is, and offers the free one the server suggests', async () => {
    taken = { 'ALG-1': 'ALG-1-2' }
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    const code = screen.getByLabelText(/Course code/)
    await user.type(code, 'ALG-1')

    expect(await screen.findByText('ALG-1 is already used by Algebra I.')).toBeInTheDocument()
    expect(within(checks()).getByText('Code ALG-1 is already used in this school')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Use ALG-1-2' }))
    expect(code).toHaveValue('ALG-1-2')
  })

  it('sends only valid fields to the rules check, and shows its errors and warnings by field', async () => {
    validation = {
      errors: [{ code: 'COURSE_GRADE_NOT_OFFERED', severity: 'error', field: 'gradeLevels', message: 'x', meta: { grades: ['7'] } }],
      warnings: [
        {
          code: 'COURSE_POSSIBLE_DUPLICATE',
          severity: 'warning',
          field: 'courseName',
          message: 'x',
          meta: { matches: [{ courseId: ALG, courseCode: 'ALG-1', courseName: 'Algebra I', gradeLevels: ['6', '7'] }] },
        },
        {
          code: 'COURSE_GRADE_OUTSIDE_BAND',
          severity: 'warning',
          field: 'gradeLevels',
          message: 'x',
          meta: { academicSubject: 'mathematics', band: ['4', '5', '6'], outside: ['7'] },
        },
      ],
    }
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await pickSubject(user, /^Mathematics$/)
    await user.click(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '7' }))
    await user.type(screen.getByLabelText(/Course name/), 'a')

    await waitFor(() => expect(validateBodies().length).toBeGreaterThan(0))
    const first = validateBodies().at(-1) as { mode: string; schoolId: string; course: Record<string, unknown> }
    expect(first).toMatchObject({ mode: 'create', schoolId: SCHOOL, course: { academicSubject: 'mathematics', gradeLevels: ['7'] } })
    // One letter is not a valid name yet, so it stays out of the check.
    expect(first.course).not.toHaveProperty('courseName')

    await user.type(screen.getByLabelText(/Course name/), 'lgebra i')
    expect(await screen.findByText('This looks like a course you already have.', {}, { timeout: 2000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open ALG-1' })).toHaveAttribute('href', `/academics/curriculum/${ALG}`)
    await waitFor(() => expect(validateBodies().at(-1)).toMatchObject({ course: { courseName: 'algebra i' } }))

    const rail = checks()
    expect(within(rail).getByText("This school doesn't run Grade 7.")).toBeInTheDocument()
    expect(within(rail).getByText('Same name and a shared grade as ALG-1.')).toBeInTheDocument()
    expect(within(rail).getByText('The curriculum teaches this subject in Grades 4–6. Outside it: Grade 7.')).toBeInTheDocument()
    expect(rail.querySelector('[data-status="error"]')).toHaveTextContent("This school doesn't run Grade 7.")

    const gradeNotes = screen.getByRole('group', { name: 'Grades' }).parentElement as HTMLElement
    expect(within(gradeNotes).getByText("This school doesn't run Grade 7.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create course' })).toBeEnabled()
  })

  it('says where the curriculum teaches the chosen subject', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await pickSubject(user, /^Mathematics$/)
    expect(await screen.findByText('Grades 4–8 compulsory · Grades 9–10 compulsory')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/grade-level-rules', { schoolId: SCHOOL })

    await pickSubject(user, /^Computer Science \(Optional\)$/)
    expect(screen.getByText('Grades 9–10 optional (Optional I and II, pick 2)')).toBeInTheDocument()
  })

  it('says so when the rules check could not run', async () => {
    apiPost.mockImplementation((url: string, body: unknown) =>
      url === '/academics/courses/validate' ? Promise.reject(envelope(500, 'INTERNAL', 'boom')) : routePost(url, body),
    )
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await user.click(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '7' }))
    expect(
      await within(checks()).findByText("The course rules couldn't be checked; saving checks them again", {}, { timeout: 2000 }),
    ).toBeInTheDocument()
  })

  it('marks the field a refused save was refused for, in plain words', async () => {
    apiPost.mockImplementation((url: string, body: unknown) =>
      url === '/academics/courses'
        ? Promise.reject(envelope(400, 'COURSE_GRADE_NOT_OFFERED', "This school doesn't offer Grade 9.", { grades: ['9'] }))
        : routePost(url, body),
    )
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await pickSubject(user, /^Mathematics$/)
    await user.click(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '9' }))
    await fillRest(user, 'Mathematics')
    await user.click(screen.getByRole('button', { name: 'Create course' }))

    const summary = await screen.findByRole('alert', { name: /Fix these before you save/ })
    expect(within(summary).getByText("This school doesn't run Grade 9.")).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('lists what to fix, focuses the summary, and saves nothing', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await user.click(screen.getByRole('button', { name: 'Create course' }))

    const summary = await screen.findByRole('alert', { name: /Fix these before you save/ })
    expect(summary).toHaveFocus()
    expect(within(summary).getByText(/at least one grade level/i)).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalledWith('/academics/courses', expect.anything())

    await user.click(within(summary).getByRole('link', { name: /at least one grade level/i }))
    expect(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '1' })).toHaveFocus()
  })

  it('limits credit types to the course type', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await user.click(screen.getByRole('radio', { name: /^Elective/ }))
    const creditType = screen.getByRole('combobox', { name: /^Credit type/ })
    const options = within(creditType)
      .getAllByRole<HTMLOptionElement>('option')
      .filter((o) => o.value !== '')
      .map((o) => o.textContent)
    expect(options).toEqual(['Academic', 'Elective'])
  })

  it('offers a PABSON school no Honors, AP, IB or dual enrollment, no US curricula and no Ed-Fi record', async () => {
    renderPage({ mode: 'create' })
    for (const name of [/^Honors/, /^AP/, /^IB/, /^Dual Enrollment/]) expect(screen.queryByRole('radio', { name })).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Required/ })).toBeInTheDocument()
    const curriculum = screen.getByRole('combobox', { name: /^Curriculum/ })
    const curricula = within(curriculum).getAllByRole('option').map((o) => o.textContent)
    expect(curricula.length).toBeGreaterThan(1)
    expect(curricula.some((c) => /TEKS|Common Core/.test(c ?? ''))).toBe(false)
    expect(screen.queryByText(/Ed-Fi/)).not.toBeInTheDocument()
  })
})

describe('CourseFormPage, edit', () => {
  it('locks the code, checks the edit as an update, lists changes and saves', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })

    const code = screen.getByRole('textbox', { name: /Course code/ })
    expect(code).toHaveAttribute('aria-readonly', 'true')
    expect(code).toHaveTextContent('NCF-MATH-G68')
    expect(screen.getByText('Nothing changed yet.')).toBeInTheDocument()

    await waitFor(() => expect(validateBodies().length).toBeGreaterThan(0))
    const body = validateBodies().at(-1) as { mode: string; courseId: string; course: Record<string, unknown> }
    expect(body).toMatchObject({ mode: 'update', schoolId: SCHOOL, courseId: COURSE, course: { gradeLevels: ['6', '7', '8'] } })
    expect(body.course).not.toHaveProperty('courseCode')
    expect(apiGet).not.toHaveBeenCalledWith('/academics/courses/code-availability', expect.anything())

    const periods = screen.getByLabelText(/Periods a week/)
    await user.clear(periods)
    await user.type(periods, '6')
    const changes = screen.getByText('Periods a week', { selector: 'dt' }).parentElement as HTMLElement
    expect(changes).toHaveTextContent('was 5now 6')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(1))
    const [url, data] = apiPatch.mock.calls[0]
    expect(url).toBe(`/academics/courses/${COURSE}?schoolId=${SCHOOL}`)
    expect(data).toMatchObject({ periodsPerWeek: 6, courseName: 'C. Mathematics' })
    expect(data).not.toHaveProperty('courseCode')
    // Never send `archived`: the archive flag is off (400 COURSE_ARCHIVE_NOT_ENABLED).
    expect(data).not.toHaveProperty('archived')
  })

  it('says what the edit touches and locks grades whose students are in active classrooms', async () => {
    impact = { activeSectionCount: 3, activeSectionsByGrade: [{ grade: '7', sectionCount: 2 }], examCount: 1, timetableSlots: 2 }
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })

    expect(await screen.findByText('Used by 3 active classrooms (2 on the timetable) and 1 exam. Your changes reach them.')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith(`/academics/courses/${COURSE}/impact`, { schoolId: SCHOOL })

    const grades = screen.getByRole('group', { name: 'Grades' })
    const seven = within(grades).getByRole('button', { name: '7' })
    expect(seven).toHaveAttribute('aria-disabled', 'true')
    expect(seven).toHaveAccessibleDescription(/Students of this grade are in 2 active classrooms of this course/)
    await user.click(seven)
    expect(seven).toHaveAttribute('aria-pressed', 'true')

    const eight = within(grades).getByRole('button', { name: '8' })
    await user.click(eight)
    expect(eight).toHaveAttribute('aria-pressed', 'false')
  })

  it('asks before throwing away changes', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })
    await user.type(screen.getByLabelText(/Course name/), ' II')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('Discard your changes?')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('leaves without asking when nothing changed', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/curriculum/$courseId',
      params: { courseId: COURSE },
      search: { tab: undefined },
    })
  })
})

describe('CourseFormPage, standards', () => {
  // The save hooks word refusals through the shared i18n instance, not the component's fallback.
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('offers no standards picker and sends no standard ids while acadStandards is off', async () => {
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })
    expect(screen.queryByRole('combobox', { name: /Standards this course covers/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(1))
    expect(apiPatch.mock.calls[0][1]).not.toHaveProperty('learningStandardIds')
    expect(apiGet).not.toHaveBeenCalledWith('/academics/learning-standards', expect.anything())
  })

  it('picks standards for the course grades from the catalogue and saves their ids', async () => {
    standardsOn = true
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: { ...existing, learningStandardIds: ['ls-any'] } as CourseResponseDto })
    const picked = await screen.findByRole('list', { name: 'Standards this course covers' })
    expect(await within(picked).findByText('MAT.C1')).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: /Standards this course covers/ }))
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual(['MAT.6.1Adds fractions'])
    await user.click(screen.getByRole('option', { name: /MAT\.6\.1/ }))
    await user.click(within(picked).getByRole('button', { name: 'Remove MAT.C1' }))

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(1))
    expect(apiPatch.mock.calls[0][1]).toMatchObject({ learningStandardIds: ['ls-6'] })
  })

  it('words a COURSE_STANDARDS_COPIED refusal on save, with no flag check', async () => {
    apiPatch.mockRejectedValueOnce(envelope(400, 'COURSE_STANDARDS_COPIED', 'Align a course by learningStandardIds; standards[] copies labels', { field: 'standards' }))
    const user = userEvent.setup()
    renderPage({ mode: 'edit', course: existing })
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "This school picks course standards from the catalogue now, so copied standards can't be saved. Move them from the Standards tab.",
      ),
    )
    expect(navigate).not.toHaveBeenCalled()
  })

  it('words a STANDARDS_DISABLED refusal of new standard ids', async () => {
    standardsOn = true
    apiPost.mockImplementation((url: string, body: unknown) =>
      url === '/academics/courses'
        ? Promise.reject(envelope(409, 'STANDARDS_DISABLED', 'Curriculum standards are not turned on for this tenant', { flag: 'acadStandards' }))
        : routePost(url, body),
    )
    const user = userEvent.setup()
    renderPage({ mode: 'create' })
    await pickSubject(user, /^Mathematics$/)
    await user.click(within(screen.getByRole('group', { name: 'Grades' })).getByRole('button', { name: '6' }))
    await fillRest(user, 'Mathematics')
    await user.click(screen.getByRole('combobox', { name: /Standards this course covers/ }))
    await user.click(await screen.findByRole('option', { name: /MAT\.6\.1/ }))
    await user.click(screen.getByRole('button', { name: 'Create course' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/academics/courses', expect.objectContaining({ learningStandardIds: ['ls-6'] })))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Standards are not turned on for this school yet, so nothing was saved.'))
  })
})
