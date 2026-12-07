/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type { ClassroomRow } from '../../../../lib/school/classrooms'
import type { ClassroomMarks } from '../../../../lib/school/marks'
import { GradebookTab } from '../GradebookTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { sectionId?: string }; search?: Record<string, unknown> }) => (
    <a href={`${to.replace('$sectionId', params?.sectionId ?? '')}${s ? `?${new URLSearchParams(Object.entries(s).filter(([, v]) => v !== undefined) as [string, string][])}` : ''}`} {...rest}>
      {children}
    </a>
  ),
}))
let canCreate = true
let staffOf: string | null = null
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: canCreate, edit: true }) }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () => (c: { teacherId: string; coTeacherIds: string[] }) => !!staffOf && (c.teacherId === staffOf || c.coTeacherIds.includes(staffOf)),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../Insights', () => ({ Insights: () => <p>Insights view</p> }))
const bookReads: { sectionId: string | null; enabled: boolean }[] = []
let fetched: unknown = null
vi.mock('../useClassroomBook', () => ({
  useClassroomBook: (sectionId: string | null, _school: string, _term: string | null, enabled: boolean) => {
    bookReads.push({ sectionId, enabled })
    return enabled ? fetched : null
  },
}))
const dataCalls: unknown[] = []
vi.mock('../../../../hooks/useExams', () => ({
  useExams: () => ({ data: { items: [{ examId: 'e1', examName: 'First Term Exam', status: 'scheduled', startDate: '2027-01-10', gradeLevels: ['9', '10'] }] } }),
}))

function marks(p: Partial<ClassroomMarks> = {}): ClassroomMarks {
  return { assessments: 1, entered: 5, cells: 15, blanks: 10, classAverage: 88.2, graded: 5, belowPass: 0, zeroOnEverything: [], zeroCount: 0, missingCategories: [], status: 'marking', ...p }
}
function row(p: Partial<ClassroomRow> & { id: string; title: string }): ClassroomRow {
  return { courseId: 'c', courseName: 'Course', courseCode: 'C1', grades: ['5'], teacherId: 'ra', teacherName: 'Ramesh Adhikari', coTeacherIds: [], enrolled: 15, max: 30, isActive: true, period: null, room: null, today: { state: 'taken', recorded: 15, total: 15 }, marks: marks(), prePrimary: false, hasMeetings: true, ...p }
}
const rows = [
  row({ id: 'wau', title: 'World Around Us', grades: ['UKG'], prePrimary: true, enrolled: 17, marks: marks({ assessments: 4, entered: 65, cells: 68, blanks: 3, classAverage: 42.2, belowPass: null, zeroOnEverything: [], zeroCount: 2 }) }),
  row({ id: 'ss5', title: 'Social Studies 5B' }),
  row({ id: 'om', title: 'Opt. Math', grades: ['9', '10'], teacherId: 'sk', teacherName: 'Sita Karki', marks: marks({ assessments: 0, entered: 0, cells: 0, blanks: 0, classAverage: null, status: 'not_started' }) }),
  row({ id: 'old', title: 'Closed', isActive: false, marks: null }),
]

const termGrade = (studentId: string, pct: number) => ({
  studentId,
  numericGrade: pct,
  letterGrade: '',
  isFinal: false,
  updatedAt: '2026-11-01',
  assignments: [{ assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 100, earnedPoints: pct }],
})
const books = new Map([
  ['wau', { roster: [{ studentId: 'u1', studentName: 'Ujjwal' }, { studentId: 'u2', studentName: 'Usha' }], grades: [termGrade('u1', 95), termGrade('u2', 20)] }],
  ['ss5', { roster: [{ studentId: 's1', studentName: 'Asha' }, { studentId: 's2', studentName: 'Bina' }], grades: [termGrade('s1', 95), termGrade('s2', 20)] }],
])

vi.mock('../../classrooms/useClassroomsData', () => ({
  useClassroomsData: (...args: unknown[]) => (dataCalls.push(args[4]), {
    rows,
    books,
    periods: [
      { termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true, gradesDueDate: '2027-01-14' },
      { termId: 't2', name: 'Second term', startDate: '2027-01-15', endDate: '2027-04-13', sequence: 2, isCurrent: false },
    ],
    policy: { policyName: 'Standard grading', minimumPassingGrade: 35, letterGrades: [{ letter: 'A+', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 }, { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0 }] },
    years: [{ yearId: 'y', name: '2083', isCurrent: true }],
    year: { yearId: 'y', name: '2083', isCurrent: true },
    term: { termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true, gradesDueDate: '2027-01-14' },
    today: '2026-11-18',
    todayKind: 'school',
    calendarSystem: 'gregorian',
    passMark: 35,
    teachers: [{ staffId: 'ra', name: 'Ramesh Adhikari' }],
    courses: [],
    staffName: () => 'Ramesh Adhikari',
    isLoading: false,
  }),
}))

beforeEach(() => {
  bookReads.length = 0
  dataCalls.length = 0
  fetched = null
  search = {}
  canCreate = true
  staffOf = null
  navigate.mockClear()
})

describe('GradebookTab', () => {
  it('shows the term pills, policy line and marking totals for open classrooms', () => {
    render(<GradebookTab />)
    expect(screen.getByRole('button', { name: /^First term.*now$/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Standard grading · pass mark 35% · A+ – E')).toBeInTheDocument()
    const hero = screen.getByRole('region', { name: 'Where marking stands this term' })
    expect(within(hero).getByText('2 of 3')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '13blank marks' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '2zero on everything' })).toBeInTheDocument()
  })

  it('a To check flag filters the table through the URL', async () => {
    const view = render(<GradebookTab />)
    await userEvent.click(screen.getByRole('button', { name: '2zero on everything' }))
    expect(search.check).toBe('zero')
    view.rerender(<GradebookTab />)
    expect(screen.getByText('Showing 1 of 3 classrooms · classrooms with zero on everything')).toBeInTheDocument()
  })

  it('shows pre-primary as not judged and the term exam by grade', () => {
    render(<GradebookTab />)
    const grid = screen.getByRole('grid', { name: 'First term marks by classroom' })
    expect(within(grid).getByText('Not judged · pre-primary')).toBeInTheDocument()
    expect(within(grid).getByText('Scheduled for January 10, 2027')).toBeInTheDocument()
    expect(within(grid).getAllByText('Not scheduled')).toHaveLength(2)
  })

  it('picks another term through the URL', async () => {
    render(<GradebookTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Second term' }))
    expect(search.term).toBe('t2')
  })

  it('opens the quick panel with links into the classroom', async () => {
    search = { sel: 'ss5' }
    render(<GradebookTab />)
    const panel = screen.getByRole('complementary', { name: 'Social Studies 5B' })
    expect(within(panel).getByRole('link', { name: 'Open marks' })).toHaveAttribute('href', '/classrooms/ss5?tab=progress&term=t1&lens=marks&focus=blank')
  })

  it('the quick panel shows letters with pass and fail for a judged classroom', () => {
    search = { sel: 'ss5' }
    render(<GradebookTab />)
    const panel = screen.getByRole('complementary', { name: 'Social Studies 5B' })
    expect(within(panel).getByText('A+')).toBeInTheDocument()
    expect(within(panel).getByText('E')).toBeInTheDocument()
    expect(within(panel).queryByText('Not judged · pre-primary')).not.toBeInTheDocument()
  })

  it('the quick panel shows "Not judged" instead of letters while pre-primary is not judged', () => {
    search = { sel: 'wau' }
    render(<GradebookTab />)
    const panel = screen.getByRole('complementary', { name: 'World Around Us' })
    expect(within(panel).getByText('Not judged · pre-primary')).toBeInTheDocument()
    expect(within(panel).getByText('Pre-primary marks are shown without letters, pass or fail.')).toBeInTheDocument()
    expect(within(panel).queryByText('A+')).not.toBeInTheDocument()
    expect(screen.getByText(/Pre-primary classrooms show marks without letters, pass or fail\./)).toBeInTheDocument()
  })

  it('without grades:create, Record marks is offered only on a classroom the person teaches, while staff writes are on', () => {
    canCreate = false
    search = { sel: 'ss5' }
    const view = render(<GradebookTab />)
    expect(within(screen.getByRole('complementary', { name: 'Social Studies 5B' })).queryByRole('link', { name: 'Record marks' })).not.toBeInTheDocument()

    staffOf = 'ra'
    view.rerender(<GradebookTab />)
    expect(within(screen.getByRole('complementary', { name: 'Social Studies 5B' })).getByRole('link', { name: 'Record marks' })).toHaveAttribute('href', '/classrooms/ss5?tab=progress&term=t1')

    search = { sel: 'om' }
    view.rerender(<GradebookTab />)
    expect(within(screen.getByRole('complementary', { name: 'Opt. Math' })).queryByRole('link', { name: 'Record marks' })).not.toBeInTheDocument()
  })

  it('Insights shows the analytics view', async () => {
    search = { gview: 'insights' }
    render(<GradebookTab />)
    expect(screen.getByText('Insights view')).toBeInTheDocument()
  })

  it('reads the table from the sections summary, and every book only for Insights (#867)', () => {
    const view = render(<GradebookTab />)
    expect(dataCalls.at(-1)).toMatchObject({ attendance: false, summary: true })
    search = { gview: 'insights' }
    view.rerender(<GradebookTab />)
    expect(dataCalls.at(-1)).toMatchObject({ attendance: false, summary: false })
  })

  it('reads the open classroom\'s grades when its book is not loaded, and names zero on everything from them', () => {
    const zero = (studentId: string) => ({ studentId, numericGrade: 0, letterGrade: '', isFinal: false, updatedAt: '2026-11-01', assignments: [{ assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 20, earnedPoints: 0 }, { assignmentId: 'q2', assignmentName: 'Quiz 2', possiblePoints: 20, earnedPoints: 0 }] })
    fetched = { roster: [{ studentId: 'o1', studentName: 'Ojaswi' }], grades: [zero('o1')] }
    search = { sel: 'om' }
    render(<GradebookTab />)
    expect(bookReads.at(-1)).toEqual({ sectionId: 'om', enabled: true })
    const panel = screen.getByRole('complementary', { name: 'Opt. Math' })
    expect(within(panel).getByText(/Ojaswi/)).toBeInTheDocument()
  })

  it('does not read a book it already has', () => {
    search = { sel: 'ss5' }
    render(<GradebookTab />)
    expect(bookReads.at(-1)).toEqual({ sectionId: 'ss5', enabled: false })
  })
})
