/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { courseFacts, type CurriculumCourse } from '../../../../lib/school/curriculum'
import { CoursesTab } from '../CoursesTab'

let search: Record<string, unknown> = {}
const backendPending = vi.fn()
const perms = { edit: true }
const navigate = vi.fn((opts: { to?: string; search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { courseId?: string }; search?: unknown }) => (
    <a href={to.replace('$courseId', params?.courseId ?? '')} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true, edit: perms.edit }) }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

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

vi.mock('../useCurriculumData', () => ({
  useCurriculumData: () => ({
    year: { yearId: 'y83', name: '2083' },
    facts: courseFacts(courses, SCHOOL),
    usage: new Map([['opt910', { classrooms: 1, students: 29 }]]),
    classroomsByCourse: new Map([['opt910', [{ sectionId: 's1', title: 'Opt. Math, Grade 9/10 Split', teacherName: 'John Smith', enrolled: 29, max: 30, period: 'Period 3' }]]]),
    schoolGrades: SCHOOL,
    gradeLabels: new Map(),
    studentsByGrade: { '4': 20, '11': 1 },
    archetype: 'PABSON',
    isLoading: false,
  }),
}))

beforeEach(() => {
  search = {}
  navigate.mockClear()
  backendPending.mockClear()
  perms.edit = true
})

const tiles = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))

describe('CoursesTab hero', () => {
  it('counts the catalog, grade coverage and what to check', () => {
    render(<CoursesTab />)
    const hero = screen.getByRole('region', { name: 'Where the catalog stands' })
    expect(within(hero).getByText('6')).toBeInTheDocument()
    expect(within(hero).getByText('active courses in 3 subjects')).toBeInTheDocument()
    expect(within(hero).getByText('1 inactive course')).toBeInTheDocument()
    expect(within(hero).getByText('7 of 8')).toBeInTheDocument()
    expect(within(hero).getByText('Grade 11 has 1 student and no course')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2no academic subject' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2may be duplicates' })).toBeInTheDocument()
  })

  it('a check flag filters the courses through the URL', async () => {
    const view = render(<CoursesTab />)
    await userEvent.click(screen.getByRole('button', { name: '2grades outside your school' }))
    expect(search.check).toBe('outside_grades')
    view.rerender(<CoursesTab />)
    expect(tiles()).toEqual(['/curriculum/alg1', '/curriculum/alg2'])
    expect(screen.getByText('Showing 2 of 6 courses')).toBeInTheDocument()
  })
})

describe('CoursesTab catalog', () => {
  it('groups active courses by subject, unclassified and pre-primary last', () => {
    render(<CoursesTab />)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Mathematics· 1',
      'Social Studies· 1',
      'Optional and school-added· 1',
      'Pre-primary· 1',
      'Unclassified· 2',
    ])
  })

  it('counts a course across bands in each band chip', () => {
    render(<CoursesTab />)
    const chips = within(screen.getByRole('group', { name: 'Grade band' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(['All 6', 'Pre-primary 1', 'Grades 4–5 2', 'Grades 6–8 3', 'Grades 9–10 1'])
  })

  it('shows requirement, credit hours, use this year and warnings on a tile', () => {
    render(<CoursesTab />)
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

  it('Show them switches to inactive courses', async () => {
    render(<CoursesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Show them' }))
    expect(tiles()).toEqual(['/curriculum/smoke'])
  })
})

describe('CoursesTab list', () => {
  it('groups rows by grade band through the URL, a multi-band course under each', () => {
    search = { view: 'list', group: 'band' }
    render(<CoursesTab />)
    const grid = screen.getByRole('grid', { name: 'Courses' })
    const heads = within(grid).getAllByRole('row').map((r) => r.textContent).filter((x) => x?.includes('·'))
    expect(heads.slice(0, 4)).toEqual(['Pre-primary · 1', 'Basic · Grades 4–5 · 2', 'Basic · Grades 6–8 · 3', 'Secondary · Grades 9–10 · 1'])
  })

  it('selection offers Export these and Make inactive, which waits on the backend', async () => {
    search = { view: 'list' }
    render(<CoursesTab />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    expect(screen.getByText('1 selected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Make inactive' }))
    expect(backendPending).toHaveBeenCalledWith('Make inactive', ['PATCH /academics/courses/:id · isActive, requirement, archive (edforge#1254)'], { everyClick: true })
  })

  it('hides Make inactive without edit permission', async () => {
    perms.edit = false
    search = { view: 'list' }
    render(<CoursesTab />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Algebra I ALG1' }))
    expect(screen.queryByRole('button', { name: 'Make inactive' })).not.toBeInTheDocument()
  })

  it('the chevron opens the quick look with this year\'s classrooms and classification', async () => {
    search = { view: 'list' }
    const view = render(<CoursesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Quick look at Opt. Mathematics OPT910' }))
    expect(search.sel).toBe('opt910')
    view.rerender(<CoursesTab />)
    const ql = screen.getByRole('complementary', { name: 'Opt. Mathematics' })
    expect(within(ql).getByText('Opt. Math, Grade 9/10 Split')).toBeInTheDocument()
    expect(within(ql).getByText('John Smith · Period 3')).toBeInTheDocument()
    expect(within(ql).getByText('29 / 30')).toBeInTheDocument()
    expect(within(ql).getByText('Optional Mathematics')).toBeInTheDocument()
    expect(within(ql).getByText('4 credit hours')).toBeInTheDocument()
  })

  it('the quick look lists what to check', () => {
    search = { view: 'list', sel: 'alg1' }
    render(<CoursesTab />)
    const ql = screen.getByRole('complementary', { name: 'Algebra I' })
    expect(within(ql).getByText('No academic subject: reports file it under a rollup')).toBeInTheDocument()
    expect(within(ql).getByText('Same name and grades as another course')).toBeInTheDocument()
    expect(within(ql).getByText('Not offered this year')).toBeInTheDocument()
  })
})
