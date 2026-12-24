/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { courseFacts, type CurriculumCourse } from '../../../../lib/school/curriculum'
import type { CourseImpactResponse } from '../../../../types/wave1'
import { CoursesTab } from '../CoursesTab'

let search: Record<string, unknown> = {}
const perms = { edit: true }
const navigate = vi.fn((opts: { to?: string; search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const toastSuccess = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { courseId?: string }; search?: unknown }) => (
    <a href={to.replace('$courseId', params?.courseId ?? '')} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), info: vi.fn() } }))
let flags: Record<string, boolean> = {}
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => ({ create: true, edit: perms.edit }),
  useAcadFlag: (flag: string) => flags[flag] ?? false,
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

const apiGet = vi.fn()
const apiPatch = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPatch: (...a: unknown[]) => apiPatch(...a),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

function c(id: string, name: string, grades: string[], extra: Partial<CurriculumCourse> = {}): CurriculumCourse {
  return { courseId: id, courseName: name, courseCode: id.toUpperCase(), gradeLevels: grades, credits: 1, isActive: true, ...extra }
}

const SCHOOL = ['ECD', '4', '5', '6', '7', '9', '10', '11']
const courses = [
  c('math45', 'Mathematics', ['4', '5'], { academicSubject: 'mathematics' }),
  c('soc58', 'Middle School Social Studies', ['6', '7', '5'], { academicSubject: 'social_studies' }),
  c('opt910', 'Opt. Mathematics', ['9', '10'], { academicSubject: 'optional_mathematics', credits: 4 }),
  c('alg1', 'Algebra I', ['06', '07']),
  c('alg2', 'Algebra I', ['06', '07']),
  c('ecd', 'ECD program', ['ECD']),
  c('smoke', 'GB2 smoke course', ['5'], { academicSubject: 'mathematics', isActive: false }),
]

let curriculum: Record<string, unknown>
const retryUsage = vi.fn()
const retryCourses = vi.fn()
vi.mock('../useCurriculumData', () => ({ useCurriculumData: () => curriculum }))

let totals: { active: number | undefined; inactive: number | undefined }
let impact: CourseImpactResponse
let refuse: Record<string, unknown>
let archived: { items: CurriculumCourse[] } | Error

const envelope = (status: number, code: string, message: string, meta: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'BAD_REQUEST', code, message, meta } } })

beforeEach(() => {
  vi.clearAllMocks()
  search = {}
  perms.edit = true
  flags = {}
  archived = { items: [c('old1', 'Old Geography', ['9', '10'], { academicSubject: 'social_studies', archived: true } as Partial<CurriculumCourse>)] }
  totals = { active: 6, inactive: 1 }
  impact = { activeSectionCount: 0, activeSectionsByGrade: [], examCount: 0, timetableSlots: 0 }
  refuse = {}
  curriculum = {
    year: { yearId: 'y83', name: '2083' },
    facts: courseFacts(courses, SCHOOL),
    total: courses.length,
    usage: new Map([['opt910', { classrooms: 1, students: 29 }]]),
    usageFailed: false,
    retryUsage,
    coursesFailed: false,
    retryCourses,
    classroomsByCourse: new Map([['opt910', [{ sectionId: 's1', title: 'Opt. Math, Grade 9/10 Split', teacherName: 'John Smith', enrolled: 29, max: 30, period: 'Period 3' }]]]),
    schoolGrades: SCHOOL,
    gradeLabels: new Map(),
    studentsByGrade: { '4': 20, '11': 1 },
    archetype: 'PABSON',
    isLoading: false,
  }
  apiGet.mockImplementation((url: string, params?: Record<string, unknown>) => {
    if (url === '/academics/courses' && params?.archived === 'true') {
      return archived instanceof Error ? Promise.reject(archived) : Promise.resolve({ ...archived, hasMore: false, total: archived.items.length })
    }
    if (url === '/academics/courses') {
      return Promise.resolve({ items: [], hasMore: false, total: params?.isActive ? totals.active : totals.inactive })
    }
    const m = /^\/academics\/courses\/([^/]+)\/impact$/.exec(url)
    if (m) return Promise.resolve(impact)
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
  apiPatch.mockImplementation((url: string, body: Record<string, unknown>) => {
    const id = /^\/academics\/courses\/([^/?]+)/.exec(url)?.[1] ?? ''
    if (refuse[id]) return Promise.reject(refuse[id])
    return Promise.resolve({ ...courses.find((x) => x.courseId === id), ...body })
  })
})

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <CoursesTab />
    </QueryClientProvider>,
  )
  return {
    ...view,
    rerender: () =>
      view.rerender(
        <QueryClientProvider client={client}>
          <CoursesTab />
        </QueryClientProvider>,
      ),
  }
}

const tiles = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))

describe('CoursesTab hero', () => {
  it('counts the catalog from the server, with grade coverage and what to check', async () => {
    renderTab()
    const hero = screen.getByRole('region', { name: 'Where the catalog stands' })
    expect(await within(hero).findByText('6')).toBeInTheDocument()
    expect(within(hero).getByText('active courses in 3 subjects')).toBeInTheDocument()
    expect(within(hero).getByText('1 inactive course')).toBeInTheDocument()
    expect(within(hero).getByText('7 of 8')).toBeInTheDocument()
    expect(within(hero).getByText('Grade 11 has 1 student and no course')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2 no academic subject' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2 may be duplicates' })).toBeInTheDocument()
  })

  it("reads the server's totals, not what the browser loaded", async () => {
    totals = { active: 40, inactive: 12 }
    renderTab()
    const hero = screen.getByRole('region', { name: 'Where the catalog stands' })
    expect(await within(hero).findByText('40')).toBeInTheDocument()
    expect(await within(hero).findByText('12 inactive courses')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/courses', { schoolId: 'school-1', isActive: true, limit: 1 })
    expect(apiGet).toHaveBeenCalledWith('/academics/courses', { schoolId: 'school-1', isActive: false, limit: 1 })
  })

  it('says when some courses did not load', () => {
    curriculum.total = 10
    renderTab()
    expect(screen.getByText('Showing 7 of 10 courses.')).toBeInTheDocument()
  })

  it('a check flag filters the courses through the URL', async () => {
    const view = renderTab()
    await userEvent.click(screen.getByRole('button', { name: '2 grades outside your school' }))
    expect(search.check).toBe('outside_grades')
    view.rerender()
    expect(tiles()).toEqual(['/curriculum/alg1', '/curriculum/alg2'])
    expect(screen.getByText('Showing 2 of 6 courses')).toBeInTheDocument()
  })
})

describe('CoursesTab catalog', () => {
  it('groups active courses by subject, unclassified and pre-primary last', () => {
    renderTab()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Mathematics· 1',
      'Social Studies· 1',
      'Optional and school-added· 1',
      'Pre-primary· 1',
      'Unclassified· 2',
    ])
  })

  it('counts a course across bands in each band chip', () => {
    renderTab()
    const chips = within(screen.getByRole('group', { name: 'Grade band' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(['All 6', 'Pre-primary 1', 'Grades 4–5 2', 'Grades 6–8 3', 'Grades 9–10 1'])
  })

  it('shows requirement, credit hours, use this year and warnings on a tile', () => {
    renderTab()
    const opt = screen.getByRole('link', { name: 'Opt. Mathematics, OPT910' })
    expect(within(opt).getByText('Optional')).toBeInTheDocument()
    expect(within(opt).getByText('4 credit hours')).toBeInTheDocument()
    expect(within(opt).getByText('Offered · 1 classroom · 29 students')).toBeInTheDocument()
    const ecd = screen.getByRole('link', { name: 'ECD program, ECD' })
    expect(within(ecd).getByText('Not credit-bearing')).toBeInTheDocument()
    const soc = screen.getByRole('link', { name: 'Middle School Social Studies, SOC58' })
    expect(within(soc).getAllByText(/^Grade \d+$/).map((x) => x.textContent)).toEqual(['Grade 5', 'Grade 6', 'Grade 7'])
    const alg = screen.getByRole('link', { name: 'Algebra I, ALG1' })
    expect(within(alg).getByText(/Grades 06, 07 are not grades your school runs/)).toBeInTheDocument()
  })

  it("shows the server's requirement over the derived one", () => {
    curriculum.facts = courseFacts([c('opt910', 'Opt. Mathematics', ['9', '10'], { academicSubject: 'optional_mathematics', requirement: 'compulsory' })], SCHOOL)
    renderTab()
    expect(within(screen.getByRole('link', { name: 'Opt. Mathematics, OPT910' })).getByText('Compulsory')).toBeInTheDocument()
  })

  it("says when this year's use didn't load, with a retry, and never calls a course not offered", async () => {
    curriculum.usage = null
    curriculum.usageFailed = true
    renderTab()
    expect(screen.getByText("This year's classroom and student counts didn't load.")).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: 'Opt. Mathematics, OPT910' })).getByText('This year: —')).toBeInTheDocument()
    const alg = screen.getByRole('link', { name: 'Algebra I, ALG1' })
    expect(within(alg).getByText('This year: —')).toBeInTheDocument()
    expect(within(alg).queryByText('Not offered this year')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryUsage).toHaveBeenCalled()
  })

  it('Show them switches to inactive courses', async () => {
    renderTab()
    await userEvent.click(await screen.findByRole('button', { name: 'Show them' }))
    expect(tiles()).toEqual(['/curriculum/smoke'])
  })
})

describe('CoursesTab list', () => {
  it('groups rows by grade band through the URL, a multi-band course under each', () => {
    search = { view: 'list', group: 'band' }
    renderTab()
    const grid = screen.getByRole('grid', { name: 'Courses' })
    const heads = within(grid).getAllByRole('row').map((r) => r.textContent).filter((x) => x?.includes('·'))
    expect(heads.slice(0, 4)).toEqual(['Pre-primary · 1', 'Basic · Grades 4–5 · 2', 'Basic · Grades 6–8 · 3', 'Secondary · Grades 9–10 · 1'])
  })

  it('makes the selected courses inactive after a confirm, one PATCH each', async () => {
    search = { view: 'list' }
    renderTab()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    expect(screen.getByText('1 selected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Make inactive' }))

    const dialog = await screen.findByRole('dialog', { name: 'Make Algebra I inactive?' })
    expect(await within(dialog).findByText('No active classroom or exam uses it.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make inactive' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/academics/courses/alg1?schoolId=school-1', { isActive: false }))
    expect(toastSuccess).toHaveBeenCalledWith('Algebra I is inactive now.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByText('1 selected')).not.toBeInTheDocument()
  })

  it('words each refusal when several courses are made inactive', async () => {
    refuse = { alg1: envelope(400, 'COURSE_HAS_ACTIVE_SECTIONS', 'This course has 2 active sections.', { sectionCount: 2 }) }
    curriculum.usage = new Map([['alg1', { classrooms: 2, students: 40 }]])
    search = { view: 'list' }
    renderTab()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Make inactive' }))

    const dialog = await screen.findByRole('dialog', { name: 'Make 2 courses inactive?' })
    expect(within(dialog).getByText('1 of these is taught this year')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make inactive' }))

    expect(await within(dialog).findByText("1 course wasn't changed")).toBeInTheDocument()
    expect(within(dialog).getByText(/2 classrooms still use this course\. Close or move them first\./)).toBeInTheDocument()
    expect(apiPatch).toHaveBeenCalledWith('/academics/courses/alg2?schoolId=school-1', { isActive: false })
    expect(toastSuccess).toHaveBeenCalledWith('Algebra I is inactive now.')
    expect(within(dialog).queryByRole('button', { name: 'Make inactive' })).not.toBeInTheDocument()
  })

  it("never says the selected courses are untaught when this year's use is unknown", async () => {
    curriculum.usage = null
    search = { view: 'list' }
    renderTab()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Make inactive' }))
    const dialog = await screen.findByRole('dialog', { name: 'Make 2 courses inactive?' })
    expect(within(dialog).getByText(/This year's use didn't load/)).toBeInTheDocument()
    expect(within(dialog).queryByText('None of these is taught this year.')).not.toBeInTheDocument()
  })

  it('offers Make active for selected inactive courses', async () => {
    search = { view: 'list' }
    const view = renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'Show them' }))
    view.rerender()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select GB2 smoke course SMOKE' }))
    expect(screen.queryByRole('button', { name: 'Make inactive' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Make active' }))
    const dialog = await screen.findByRole('dialog', { name: 'Make GB2 smoke course active?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Make active' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/academics/courses/smoke?schoolId=school-1', { isActive: true }))
    expect(toastSuccess).toHaveBeenCalledWith('GB2 smoke course is active again.')
  })

  it('leaves out what to check for a reader who cannot edit courses (T-5)', () => {
    perms.edit = false
    renderTab()
    expect(screen.queryByText('To check')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Show courses to check' })).not.toBeInTheDocument()
  })

  it('hides Make inactive without edit permission', async () => {
    perms.edit = false
    search = { view: 'list' }
    renderTab()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    expect(screen.queryByRole('button', { name: 'Make inactive' })).not.toBeInTheDocument()
  })

  it('the chevron opens the quick look with this year\'s classrooms and classification', async () => {
    search = { view: 'list' }
    const view = renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'Quick look at Opt. Mathematics OPT910' }))
    expect(search.sel).toBe('opt910')
    view.rerender()
    const ql = screen.getByRole('complementary', { name: 'Opt. Mathematics' })
    expect(within(ql).getByText('Opt. Math, Grade 9/10 Split')).toBeInTheDocument()
    expect(within(ql).getByText('John Smith · Period 3')).toBeInTheDocument()
    expect(within(ql).getByText('29 / 30')).toBeInTheDocument()
    expect(within(ql).getByText('Optional Mathematics')).toBeInTheDocument()
    expect(within(ql).getByText('4 credit hours')).toBeInTheDocument()
  })

  it('the quick look lists what to check', () => {
    search = { view: 'list', sel: 'alg1' }
    renderTab()
    const ql = screen.getByRole('complementary', { name: 'Algebra I' })
    expect(within(ql).getByText('No academic subject: reports file it under a rollup')).toBeInTheDocument()
    expect(within(ql).getByText('Same name and grades as another course')).toBeInTheDocument()
    expect(within(ql).getByText('Not offered this year')).toBeInTheDocument()
  })

  it('from the quick look, Make inactive shows what uses the course and stays off while classrooms do', async () => {
    impact = { activeSectionCount: 1, activeSectionsByGrade: [{ grade: '9', sectionCount: 1 }], examCount: 0, timetableSlots: 1 }
    search = { view: 'list', sel: 'opt910' }
    renderTab()
    const ql = screen.getByRole('complementary', { name: 'Opt. Mathematics' })
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Opt. Mathematics' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Make inactive' }))

    const dialog = await screen.findByRole('dialog', { name: 'Make Opt. Mathematics inactive?' })
    expect(await within(dialog).findByText('1 active classroom uses this course.')).toBeInTheDocument()
    expect(within(dialog).getByText(/1 of them are on the timetable/)).toBeInTheDocument()
    expect(within(dialog).getByText('Offered · 1 classroom · 29 students')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Make inactive' })).toBeDisabled()
    expect(apiGet).toHaveBeenCalledWith('/academics/courses/opt910/impact', { schoolId: 'school-1' })
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('from the quick look of an inactive course, offers Make active', async () => {
    search = { view: 'list', sel: 'smoke' }
    renderTab()
    const ql = screen.getByRole('complementary', { name: 'GB2 smoke course' })
    await userEvent.click(within(ql).getByRole('button', { name: 'More for GB2 smoke course' }))
    expect(screen.queryByRole('menuitem', { name: 'Make inactive' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Make active' }))
    expect(await screen.findByRole('dialog', { name: 'Make GB2 smoke course active?' })).toBeInTheDocument()
  })
})

describe('CoursesTab archive (acadCourseArchive)', () => {
  const pickStatus = async (label: string) => {
    await userEvent.click(screen.getByRole('button', { name: /^Status/ }))
    await userEvent.click(await screen.findByRole('option', { name: label }))
  }

  it('offers no Archived filter and no Archive while the flag is off', async () => {
    search = { view: 'list', sel: 'alg1' }
    renderTab()
    await userEvent.click(screen.getByRole('button', { name: /^Status/ }))
    expect(screen.queryByRole('option', { name: 'Archived' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    const ql = screen.getByRole('complementary', { name: 'Algebra I' })
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Algebra I' }))
    expect(screen.queryByRole('menuitem', { name: 'Archive course' })).not.toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalledWith('/academics/courses', expect.objectContaining({ archived: 'true' }))
  })

  it("with the flag on, Archived lists the server's archived courses", async () => {
    flags = { acadCourseArchive: true }
    renderTab()
    await pickStatus('Archived')
    await waitFor(() => expect(tiles()).toEqual(['/curriculum/old1']))
    expect(apiGet).toHaveBeenCalledWith('/academics/courses', { schoolId: 'school-1', archived: 'true', limit: 200 })
  })

  it('says when no course is archived, and when the archived list failed', async () => {
    flags = { acadCourseArchive: true }
    archived = { items: [] }
    const view = renderTab()
    await pickStatus('Archived')
    expect(await screen.findByText('No course is archived.')).toBeInTheDocument()
    view.unmount()

    archived = Object.assign(new Error('boom'), { response: { status: 500, data: { statusCode: 500, message: 'boom' } } })
    renderTab()
    await pickStatus('Archived')
    expect(await screen.findByText("Couldn't load the archived courses.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('archives from the quick look after a confirm: PATCH { archived: true }', async () => {
    flags = { acadCourseArchive: true }
    search = { view: 'list', sel: 'alg1' }
    renderTab()
    const ql = screen.getByRole('complementary', { name: 'Algebra I' })
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Algebra I' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive course' }))

    const dialog = await screen.findByRole('dialog', { name: 'Archive Algebra I?' })
    expect(within(dialog).getByText(/You can unarchive it from the Archived filter/)).toBeInTheDocument()
    expect(await within(dialog).findByText('No active classroom uses it.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Archive course' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/academics/courses/alg1?schoolId=school-1', { archived: true }))
    expect(toastSuccess).toHaveBeenCalledWith('Algebra I is archived.')
    expect(search.sel).toBeUndefined()
  })

  it('keeps Archive off while active classrooms use the course', async () => {
    flags = { acadCourseArchive: true }
    impact = { activeSectionCount: 2, activeSectionsByGrade: [], examCount: 0, timetableSlots: 2 }
    search = { view: 'list', sel: 'opt910' }
    renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'More for Opt. Mathematics' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive course' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive Opt. Mathematics?' })
    expect(await within(dialog).findByText('2 active classrooms use this course. Close or move them first, then archive the course.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Archive course' })).toBeDisabled()
  })

  it('words the archive refusals from a real envelope', async () => {
    flags = { acadCourseArchive: true }
    refuse = { alg1: envelope(400, 'COURSE_ARCHIVE_NOT_ENABLED', 'Archiving courses is not enabled yet.') }
    search = { view: 'list', sel: 'alg1' }
    renderTab()
    await userEvent.click(screen.getByRole('button', { name: 'More for Algebra I' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive course' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive Algebra I?' })
    await within(dialog).findByText('No active classroom uses it.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Archive course' }))
    expect(await within(dialog).findByText("Archiving courses isn't switched on for this school yet.")).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Archive course' })).not.toBeInTheDocument()
  })

  it('an archived course shows Archived and offers Unarchive: PATCH { archived: false }', async () => {
    flags = { acadCourseArchive: true }
    search = { view: 'list' }
    const view = renderTab()
    await pickStatus('Archived')
    await userEvent.click(await screen.findByRole('button', { name: 'Quick look at Old Geography OLD1' }))
    view.rerender()
    const ql = screen.getByRole('complementary', { name: 'Old Geography' })
    expect(within(ql).getByText('Archived')).toBeInTheDocument()
    expect(within(ql).queryByText('Open a classroom for this course')).not.toBeInTheDocument()
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Old Geography' }))
    expect(screen.queryByRole('menuitem', { name: 'Make inactive' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Unarchive' }))
    const dialog = await screen.findByRole('dialog', { name: 'Unarchive Old Geography?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Unarchive' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith('/academics/courses/old1?schoolId=school-1', { archived: false }))
    expect(toastSuccess).toHaveBeenCalledWith('Old Geography is back in the course list.')
    expect(apiGet).not.toHaveBeenCalledWith('/academics/courses/old1/impact', expect.anything())
  })
})

describe('CoursesTab with no course to show (FS-11, curriculum/courses.html)', () => {
  it("with none yet, keeps the list's shape and offers Add a course, without the catalog's figures and filters", async () => {
    curriculum = { ...curriculum, facts: [], total: 0 }
    renderTab()
    const region = screen.getByRole('region', { name: 'Nothing here yet' })
    for (const words of ['Course', 'Periods a week', 'English', 'Mathematics']) expect(region).toHaveTextContent(words)
    expect(screen.getByRole('heading', { name: 'No courses for 2083 yet' })).toBeInTheDocument()
    expect(screen.getByText("Add this year's courses one by one, then a teacher for each.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Add a course' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum/create' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('when the courses could not load, says so with Try again, never that there are none', async () => {
    curriculum = { ...curriculum, facts: [], total: undefined, coursesFailed: true }
    renderTab()
    expect(screen.getByRole('alert')).toHaveTextContent("Courses couldn't load")
    expect(screen.queryByText(/No courses/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryCourses).toHaveBeenCalledTimes(1)
  })
})
