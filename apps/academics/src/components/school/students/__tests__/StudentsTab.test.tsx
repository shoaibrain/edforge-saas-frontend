/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { duplicateMatches, studentChecks, type StudentLike } from '../../../../lib/school/students'
import { StudentsTab } from '../StudentsTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const downloadCsv = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: unknown }) => (
    <a href={to.replace('$studentId', params?.studentId ?? '')} {...rest}>{children}</a>
  ),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../common/UserAvatar', () => ({ UserAvatar: () => <span /> }))
vi.mock('../../../students/cells/GuardianCell', () => ({ GuardianCell: ({ guardians }: { guardians?: { firstName: string; lastName: string }[] }) => <span>{guardians?.[0] ? `${guardians[0].firstName} ${guardians[0].lastName}` : 'No guardian'}</span> }))
vi.mock('../../../../lib/school/classrooms', async (orig) => ({ ...(await orig<object>()), downloadCsv: (...a: unknown[]) => downloadCsv(...a) }))

function st(id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike & { fullName: string } {
  return { studentId: id, firstName: first, lastName: last, fullName: `${first} ${last}`, currentGradeLevel: grade, status: 'active', studentNumber: `DPPSW-${id}`, dateOfBirth: '2015-08-28', guardians: [{ firstName: 'G', lastName: last, relationship: 'father' }], ...extra }
}

const students = [
  st('267', 'Priya', 'Adhikari', '6', { guardians: [{ firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father' }] }),
  st('257', 'Priya', 'Adhikari', '6', { status: 'inactive', guardians: [{ firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father' }] }),
  st('207', 'Chandan', 'Gurung', '6'),
  st('016', 'Aahil', 'Ansari', '3'),
  st('098', 'Aatif', 'Ansari', 'ECD'),
  st('297', 'Liam', 'Import_49159', '6', { status: 'pending', guardians: [] }),
  st('081', 'Aastha', 'Gupta', '7'),
  st('102', 'Aayush', 'Gupta', '8'),
]
const rates = new Map([['267', 100], ['207', 67], ['016', 100], ['098', 100], ['081', 95], ['102', 85]])
const classrooms = new Map([['267', 4], ['207', 4], ['098', 1], ['081', 5], ['102', 5]])
const duplicates = duplicateMatches(students)
const familyOf = new Map([['081', { familyId: 'f1', name: 'Gupta family' }], ['102', { familyId: 'f1', name: 'Gupta family' }]])

vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    students,
    today: '2026-11-18',
    yearId: 'y83',
    yearName: '2083',
    rates,
    classrooms,
    duplicates,
    familyOf,
    familiesOn: true,
    checksOf: (s: StudentLike) => studentChecks(s, { rates, classrooms, duplicates }),
    lowAttendanceTotal: 9,
    todayMarks: { present: 61, absentOrLate: 2, marked: 63, total: 261 },
    loading: { roster: false, rates: false, classrooms: false },
  }),
}))

beforeEach(() => {
  search = {}
  navigate.mockClear()
  downloadCsv.mockClear()
})

const names = () => screen.getAllByRole('row').slice(1).map((r) => r.querySelector('td span span span')?.childNodes[0]?.textContent).filter(Boolean)

describe('StudentsTab hero', () => {
  it('counts enrolled, today and each check from the whole roster', () => {
    render(<StudentsTab />)
    const hero = screen.getByRole('region', { name: 'Where your students stand' })
    expect(within(hero).getByText('6')).toBeInTheDocument()
    expect(within(hero).getByText('Pre-primary and Grades 1–5 2 · 6–8 4 · 9–12 0')).toBeInTheDocument()
    expect(within(hero).getByText('61')).toBeInTheDocument()
    expect(within(hero).getByText('198 of 261 not marked yet')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '9low attendance' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1in no classroom' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1look like test records' })).toBeInTheDocument()
  })

  it('a check flag filters through the URL', async () => {
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: '1in no classroom' }))
    expect(search.check).toBe('no_classroom')
    view.rerender(<StudentsTab />)
    expect(screen.getByText('Showing 1 of 7 students')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Aahil Ansari' })).toBeInTheDocument()
  })
})

describe('StudentsTab list', () => {
  it('groups by grade in school order, active and pending only by default', () => {
    render(<StudentsTab />)
    const heads = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(heads).toEqual(['ECD · 1 student', 'Grade 3 · 1 student', 'Grade 6 · 3 students', 'Grade 7 · 1 student', 'Grade 8 · 1 student'])
  })

  it('shows flags, classrooms, siblings, attendance and status on a row', () => {
    render(<StudentsTab />)
    const priya = screen.getByRole('link', { name: 'Open Priya Adhikari' }).closest('tr') as HTMLElement
    expect(within(priya).getByText('May be re-admitted')).toBeInTheDocument()
    expect(within(priya).getByText('4 classrooms')).toBeInTheDocument()
    expect(within(priya).getByText('100%')).toBeInTheDocument()
    const aastha = screen.getByRole('link', { name: 'Open Aastha Gupta' }).closest('tr') as HTMLElement
    expect(within(aastha).getByText('1 sibling')).toBeInTheDocument()
    const liam = screen.getByRole('link', { name: 'Open Liam Import_49159' }).closest('tr') as HTMLElement
    expect(within(liam).getByText('Looks like a test record')).toBeInTheDocument()
    expect(within(liam).getByText('Pending')).toBeInTheDocument()
  })

  it('groups by linked family, unlinked students last', () => {
    search = { group: 'family' }
    render(<StudentsTab />)
    const heads = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(heads).toEqual(['Gupta family · 2 students', 'Not linked to a family · 5 students'])
  })

  it('grade chips count with other filters, and search finds a guardian', async () => {
    render(<StudentsTab />)
    const chips = within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(['All 7', 'ECD 1', 'Grade 3 1', 'Grade 6 3', 'Grade 7 1', 'Grade 8 1'])
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'mohan')
    expect(screen.getByText('Showing 1 of 7 students')).toBeInTheDocument()
  })

  it('exports what is shown', async () => {
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Export' }))
    const [csv, name] = downloadCsv.mock.calls[0] as [string, string]
    expect(name).toBe('students-2083.csv')
    expect(csv.split('\n')).toHaveLength(8)
    expect(csv.split('\n')[0]).toBe('Student,Student ID,Grade,Status,Primary guardian,Relationship,"Attendance, 30 days"')
  })
})
