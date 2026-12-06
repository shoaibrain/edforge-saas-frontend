/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import type { ClassroomRow } from '../../../../lib/school/classrooms'
import type { ClassroomMarks } from '../../../../lib/school/marks'
import { ClassroomsTab } from '../ClassroomsTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { to?: string; search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const backendPending = vi.fn()
const perms = { take: true, record: true, edit: true, create: true }
const apiGet = vi.fn()
const apiGetRaw = vi.fn()
const saved: string[] = []

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { sectionId?: string }; search?: Record<string, unknown> }) => (
    <a href={`${to.replace('$sectionId', params?.sectionId ?? '')}${s ? `?${new URLSearchParams(Object.entries(s).filter(([, v]) => v !== undefined) as [string, string][])}` : ''}`} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/abac', () => ({
  usePermission: () => perms.take,
  useResourcePermissions: (resource: string) =>
    resource === 'grades' ? { create: perms.record, edit: perms.record } : { create: perms.create, edit: perms.edit, delete: false },
}))
let staffOf: string | null = null
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () => (c: { teacherId: string; coTeacherIds: string[] }) => !!staffOf && (c.teacherId === staffOf || c.coTeacherIds.includes(staffOf)),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../lib/api', () => ({
  api: { get: (...a: unknown[]) => apiGetRaw(...a) },
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: vi.fn(),
}))
vi.mock('../../../../lib/download', () => ({ saveFile: (_blob: Blob, name: string) => saved.push(name) }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
}))

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return rtlRender(ui, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
}

function marks(p: Partial<ClassroomMarks> = {}): ClassroomMarks {
  return { assessments: 1, entered: 5, cells: 15, blanks: 10, classAverage: 88, graded: 5, belowPass: 0, zeroOnEverything: [], missingCategories: [], status: 'marking', ...p }
}

function row(p: Partial<ClassroomRow> & { id: string; title: string }): ClassroomRow {
  return {
    courseId: 'c-soc',
    courseName: 'Social Studies',
    courseCode: 'SOC045',
    subjectArea: 'social_studies',
    grades: ['5'],
    teacherId: 'ra',
    teacherName: 'Ramesh Adhikari',
    coTeacherIds: [],
    enrolled: 15,
    max: 30,
    isActive: true,
    period: null,
    room: null,
    today: { state: 'not_taken', recorded: 0, total: 15 },
    marks: marks(),
    prePrimary: false,
    hasMeetings: true,
    ...p,
  }
}

const ID = {
  ukg: '00000000-0000-4000-8000-000000000001',
  g5b: '00000000-0000-4000-8000-000000000002',
  ss5: '00000000-0000-4000-8000-000000000003',
  g910: '00000000-0000-4000-8000-000000000004',
}

const rows: ClassroomRow[] = [
  row({ id: ID.ukg, title: 'World Around Us', grades: ['UKG'], prePrimary: true, enrolled: 17, today: { state: 'taken', recorded: 17, total: 17 }, marks: marks({ blanks: 0, classAverage: 42 }) }),
  row({ id: ID.g5b, title: 'Grade 5 Section B', teacherId: 'st', teacherName: 'Sunita Thapa', enrolled: 30, today: { state: 'in_progress', recorded: 12, total: 30 }, marks: marks({ assessments: 0 }) }),
  row({ id: ID.ss5, title: 'Social Studies 5B' }),
  row({ id: ID.g910, title: 'Opt. Math, Grades 9 and 10', grades: ['9', '10'], enrolled: 2, today: { state: 'taken', recorded: 2, total: 2 } }),
]

vi.mock('../useClassroomsData', () => ({
  useClassroomsData: () => ({
    rows,
    years: [{ yearId: 'y83', name: '2083-academic-year', isCurrent: true }],
    year: { yearId: 'y83', name: '2083-academic-year', isCurrent: true },
    term: { termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2027-01-14', sequence: 1, isCurrent: true },
    today: '2026-11-18',
    todayKind: 'school',
    calendarSystem: 'gregorian',
    passMark: 35,
    teachers: [
      { staffId: 'ra', name: 'Ramesh Adhikari' },
      { staffId: 'st', name: 'Sunita Thapa' },
    ],
    courses: [{ courseId: 'c-soc', name: 'Social Studies' }],
    staffName: (id: string) => (id === 'st' ? 'Sunita Thapa' : 'Ramesh Adhikari'),
    isLoading: false,
  }),
}))

beforeEach(() => {
  search = {}
  navigate.mockClear()
  backendPending.mockClear()
  apiGet.mockReset().mockResolvedValue({ schoolId: 'school-1', sectionsChecked: 4, studentsChecked: 64, mismatchCount: 0, sections: [] })
  apiGetRaw.mockReset().mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) })
  saved.length = 0
  Object.assign(perms, { take: true, record: true, edit: true, create: true })
  staffOf = null
})

describe('ClassroomsTab notes', () => {
  it('says meeting days are missing only when an open classroom has none (T-12)', () => {
    const view = render(<ClassroomsTab />)
    expect(screen.queryByText(/no meeting days set/)).not.toBeInTheDocument()
    view.unmount()
    rows[2].hasMeetings = false
    render(<ClassroomsTab />)
    expect(screen.getByText(/no meeting days set/)).toBeInTheDocument()
    rows[2].hasMeetings = true
  })
})

describe('ClassroomsTab hero', () => {
  it('counts attendance today, marks this term and seats from open classrooms', () => {
    render(<ClassroomsTab />)
    const hero = screen.getByRole('region', { name: "Where the school's classrooms stand" })
    expect(within(hero).getByText('2 of 4')).toBeInTheDocument()
    expect(within(hero).getByText('1 not marked · 1 in progress')).toBeInTheDocument()
    expect(within(hero).getByText('3 of 4')).toBeInTheDocument()
    expect(within(hero).getByText('53%')).toBeInTheDocument()
    expect(within(hero).getByText('of 120 seats filled')).toBeInTheDocument()
  })

  it('shows the year by its number, not its generated name', () => {
    render(<ClassroomsTab />)
    const hero = screen.getByRole('region', { name: "Where the school's classrooms stand" })
    expect(within(hero).getByRole('button', { name: /2083/ })).toHaveTextContent('2083')
    expect(document.body).not.toHaveTextContent('academic-year')
  })

  it('a seat flag filters the classrooms through the URL', async () => {
    const view = render(<ClassroomsTab />)
    await userEvent.click(screen.getByRole('button', { name: '1full' }))
    expect(search.focus).toBe('full')
    view.rerender(<ClassroomsTab />)
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Grade 5 Section B'])
    expect(screen.getByRole('button', { name: '1full' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('ClassroomsTab class view', () => {
  it('shows a grade chip per grade, with a two-grade classroom under both', () => {
    render(<ClassroomsTab />)
    const chips = within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(['All 4', 'UKG 1', 'Grade 5 2', 'Grade 9 1', 'Grade 10 1'])
  })

  it('names each card action with its classroom and links into the classroom', () => {
    render(<ClassroomsTab />)
    expect(screen.getByRole('link', { name: 'Take attendance for Social Studies 5B' })).toHaveAttribute('href', `/classrooms/${ID.ss5}?tab=progress&mode=attendance`)
    expect(screen.getByRole('link', { name: 'Record marks for Social Studies 5B' })).toHaveAttribute('href', `/classrooms/${ID.ss5}?tab=progress&term=t1`)
    expect(within(screen.getByRole('article', { name: 'Social Studies 5B' })).getByText('88% · 10 blank')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'World Around Us' })).getByText('42% · not pass/fail')).toBeInTheDocument()
  })

  it('hides the actions a person may not take', () => {
    Object.assign(perms, { take: false, record: false })
    render(<ClassroomsTab />)
    expect(screen.queryByRole('link', { name: /Take attendance for/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Record marks for/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Open / })).toHaveLength(4)
  })

  it('without grades:create, a teacher records marks only in classrooms they teach, while staff writes are on', () => {
    perms.record = false
    staffOf = 'st'
    render(<ClassroomsTab />)
    expect(screen.getByRole('link', { name: 'Record marks for Grade 5 Section B' })).toHaveAttribute('href', `/classrooms/${ID.g5b}?tab=progress&term=t1`)
    expect(screen.queryByRole('link', { name: 'Record marks for Social Studies 5B' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Record marks for World Around Us' })).not.toBeInTheDocument()
  })

  it('narrows by search and offers Show all', async () => {
    render(<ClassroomsTab />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search classrooms' }), 'sunita')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByText('Showing 1 of 4 classrooms')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(screen.getAllByRole('article')).toHaveLength(4)
  })
})

describe('ClassroomsTab grade report', () => {
  it('lists the classrooms holding students outside their course’s grades, from the server', async () => {
    apiGet.mockResolvedValue({
      schoolId: 'school-1',
      academicYearId: 'y83',
      sectionsChecked: 4,
      studentsChecked: 64,
      mismatchCount: 3,
      sections: [
        { sectionId: ID.ss5, sectionName: 'Social Studies 5B', courseId: 'c-soc', academicYearId: 'y83', courseGrades: ['5'], students: [{ studentId: 'a' }, { studentId: 'b' }] },
        { sectionId: ID.g5b, sectionName: 'Grade 5 Section B', courseId: 'c-soc', academicYearId: 'y83', courseGrades: ['5'], students: [{ studentId: 'c' }] },
      ],
    })
    render(<ClassroomsTab />)
    expect(await screen.findByText('3 students are in classrooms whose course doesn’t take their grade')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/grade-mismatches', { schoolId: 'school-1', academicYearId: 'y83' })
    await userEvent.click(screen.getByRole('button', { name: 'Social Studies 5B · 2' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/classrooms/$sectionId',
      params: { sectionId: ID.ss5 },
      search: { tab: 'people', focus: 'grade', roster: 'list' },
    })
  })

  it('says nothing when every student is in their grades', async () => {
    render(<ClassroomsTab />)
    await waitFor(() => expect(apiGet).toHaveBeenCalled())
    expect(screen.queryByText(/whose course doesn’t take their grade/)).not.toBeInTheDocument()
  })
})

describe('ClassroomsTab list view', () => {
  beforeEach(() => {
    search = { view: 'list' }
  })

  it('groups by teacher of record', () => {
    render(<ClassroomsTab />)
    expect(screen.getByText('Ramesh Adhikari · 3')).toBeInTheDocument()
    expect(screen.getByText('· 34 seats filled')).toBeInTheDocument()
    expect(screen.getByText('Sunita Thapa · 1')).toBeInTheDocument()
  })

  it('a selection downloads one class list PDF per classroom', async () => {
    render(<ClassroomsTab />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Social Studies 5B' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Grade 5 Section B' }))
    await userEvent.click(screen.getByRole('button', { name: 'Roster PDFs' }))
    await waitFor(() => expect(saved).toHaveLength(2))
    expect(apiGetRaw).toHaveBeenCalledWith(`/academics/sections/${ID.ss5}/roster.pdf`, {
      params: { schoolId: 'school-1', include: 'studentId,grade', order: 'name', students: undefined, printedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
    expect(saved).toEqual(expect.arrayContaining([expect.stringMatching(/^Social-Studies-5B_class-list_/), expect.stringMatching(/^Grade-5-Section-B_class-list_/)]))
  })

  it('a selection can message its teachers, which waits on the backend', async () => {
    render(<ClassroomsTab />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Social Studies 5B' }))
    expect(screen.getByText('1 selected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Message their teachers' }))
    expect(backendPending).toHaveBeenCalledWith('Message their teachers', ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })
  })

  it('opens the quick look from a row, with the term marks and permitted links', async () => {
    const view = render(<ClassroomsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Quick look at Social Studies 5B' }))
    expect(search.sel).toBe(ID.ss5)
    view.rerender(<ClassroomsTab />)
    const panel = screen.getByRole('complementary', { name: 'Social Studies 5B' })
    expect(panel).toHaveTextContent('5 of 15 students · 10 blank')
    expect(within(panel).getByText('Below the 35% pass mark')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Edit classroom' })).toHaveAttribute('href', `/classrooms/${ID.ss5}/edit`)
  })

  it('the quick look leaves out Edit without permission', async () => {
    perms.edit = false
    search = { view: 'list', sel: ID.ss5 }
    render(<ClassroomsTab />)
    const panel = screen.getByRole('complementary', { name: 'Social Studies 5B' })
    expect(within(panel).queryByRole('link', { name: 'Edit classroom' })).not.toBeInTheDocument()
  })
})
