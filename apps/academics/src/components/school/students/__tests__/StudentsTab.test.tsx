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
const backendPending = vi.fn()
const withdraw = vi.fn().mockResolvedValue(undefined)
const updateEnrollment = vi.fn().mockResolvedValue(undefined)
const perms = { edit: true }

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: unknown }) => (
    <a href={to.replace('$studentId', params?.studentId ?? '')} {...rest}>{children}</a>
  ),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true, edit: perms.edit }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: ['ECD', '3', '6', '7', '8'].map((value) => ({ value, label: value })) }) }))
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({
    isLoading: false,
    data: studentId === '267' ? { ...students[0], guardians: [{ firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father', isPrimary: true, phone: '+977 9801112223' }, { firstName: 'Gita', lastName: 'Adhikari', relationship: 'mother' }] } : undefined,
  }),
}))
vi.mock('../../../../hooks/useEnrollments', () => ({
  useWithdrawStudent: () => ({ mutateAsync: withdraw, isPending: false }),
  useUpdateStudentEnrollment: () => ({ mutateAsync: updateEnrollment, isPending: false }),
}))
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

const ENROLLED = { total: 261, byGrade: { ECD: 30, '3': 40, '6': 100, '7': 50, '8': 41 }, yearId: 'y83', loading: false, allowed: true }
let enrolled: Record<string, unknown> = ENROLLED
let roster: { total: number | null; loading: boolean } = { total: 8, loading: false }

vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useEnrolledThisYear: () => enrolled }))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    students,
    total: roster.total,
    today: '2026-11-18',
    yearId: 'y83',
    yearName: '2083',
    rates,
    classrooms,
    duplicates,
    familyOf,
    familiesOn: true,
    checksOf: (s: StudentLike) => studentChecks(s, { rates, classrooms, duplicates }),
    classroomsOf: new Map([['267', [{ sectionId: 's1', title: 'Maths 6' }, { sectionId: 's2', title: 'Nepali 6' }]]]),
    sections: [{ sectionId: 's1', title: 'Maths 6' }, { sectionId: 's2', title: 'Nepali 6' }],
    lowAttendanceTotal: 9,
    todayMarks: { present: 61, absentOrLate: 2, marked: 63, total: 261 },
    loading: { roster: roster.loading, rates: false, classrooms: false },
  }),
}))

beforeEach(() => {
  search = {}
  enrolled = ENROLLED
  roster = { total: 8, loading: false }
  navigate.mockClear()
  downloadCsv.mockClear()
  backendPending.mockClear()
  withdraw.mockClear()
  updateEnrollment.mockClear()
  perms.edit = true
})

describe('StudentsTab hero', () => {
  it('shows enrolled this year from the server, and today and each check from the roster', () => {
    render(<StudentsTab />)
    const hero = screen.getByRole('region', { name: 'Where your students stand' })
    expect(within(hero).getByText('Enrolled this year')).toBeInTheDocument()
    expect(within(hero).getByText('261')).toBeInTheDocument()
    expect(within(hero).getByText('students')).toBeInTheDocument()
    expect(within(hero).getByText('Pre-primary and Grades 1–5 70 · 6–8 191 · 9–12 0')).toBeInTheDocument()
    expect(within(hero).getByText('· 5 grades')).toBeInTheDocument()
    expect(within(hero).getByText('61')).toBeInTheDocument()
    expect(within(hero).getByText('198 of 261 not marked yet')).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '9low attendance' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1in no classroom' })).toBeInTheDocument()
    expect(within(hero).getByRole('button', { name: '1look like test records' })).toBeInTheDocument()
  })

  it('waits for the server count, then says when it cannot show one', () => {
    enrolled = { ...ENROLLED, total: null, byGrade: {}, loading: true }
    const view = render(<StudentsTab />)
    const hero = screen.getByRole('region', { name: 'Where your students stand' })
    expect(within(hero).getByText('…')).toBeInTheDocument()
    expect(within(hero).queryByText(/grades$/)).not.toBeInTheDocument()

    enrolled = { ...ENROLLED, total: null, byGrade: {}, loading: false }
    view.rerender(<StudentsTab />)
    expect(within(hero).getByText('—')).toBeInTheDocument()
    expect(within(hero).getByText("Couldn't load this year's count.")).toBeInTheDocument()

    enrolled = { ...ENROLLED, total: null, byGrade: {}, yearId: null }
    view.rerender(<StudentsTab />)
    expect(within(hero).getByText('Set the current academic year to count enrollments.')).toBeInTheDocument()

    enrolled = { ...ENROLLED, total: null, byGrade: {}, allowed: false }
    view.rerender(<StudentsTab />)
    expect(within(hero).getByText("Enrollment counts aren't shown for your role.")).toBeInTheDocument()
  })

  it('a check flag filters through the URL', async () => {
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: '1in no classroom' }))
    expect(search.check).toBe('no_classroom')
    view.rerender(<StudentsTab />)
    expect(screen.getByText('Showing 1 of 8 students')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quick look at Aahil Ansari' })).toBeInTheDocument()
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
    const priya = screen.getByRole('button', { name: 'Quick look at Priya Adhikari' }).closest('tr') as HTMLElement
    expect(within(priya).getByText('May be re-admitted')).toBeInTheDocument()
    expect(within(priya).getByText('4 classrooms')).toBeInTheDocument()
    expect(within(priya).getByText('100%')).toBeInTheDocument()
    const aastha = screen.getByRole('button', { name: 'Quick look at Aastha Gupta' }).closest('tr') as HTMLElement
    expect(within(aastha).getByText('1 sibling')).toBeInTheDocument()
    const liam = screen.getByRole('button', { name: 'Quick look at Liam Import_49159' }).closest('tr') as HTMLElement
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
    expect(screen.getByText('Showing 1 of 8 students')).toBeInTheDocument()
  })

  it('counts the list against the server total of student records', () => {
    const view = render(<StudentsTab />)
    expect(screen.getByText('Showing 7 of 8 students')).toBeInTheDocument()
    search = { status: 'all' }
    view.rerender(<StudentsTab />)
    expect(screen.getByText('Showing all 8 students')).toBeInTheDocument()
  })

  it('says how much of the list has loaded while pages arrive', () => {
    roster = { total: 300, loading: true }
    render(<StudentsTab />)
    expect(screen.getByText('Loading 8 of 300 students…')).toBeInTheDocument()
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

describe('StudentsTab selection and quick look', () => {
  it('selection offers message, put in a classroom and export', async () => {
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Chandan Gurung' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 selected')
    await userEvent.click(screen.getByRole('button', { name: 'Message guardians' }))
    expect(backendPending).toHaveBeenCalledWith('Message guardians', ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })
    await userEvent.click(screen.getByRole('button', { name: 'Export these' }))
    expect((downloadCsv.mock.calls[0] as [string])[0].split('\n')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Put in a classroom' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Nepali 6' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: 's2' }, search: { tab: 'people', mode: 'add' } })
  })

  it('the chevron opens the quick look with family, re-admission and this year', async () => {
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Quick look at Priya Adhikari' }))
    expect(search.sel).toBe('267')
    view.rerender(<StudentsTab />)
    const ql = screen.getByRole('complementary', { name: 'Priya Adhikari' })
    expect(within(ql).getByText('Re-admitted?')).toBeInTheDocument()
    expect(within(ql).getByText('Matches DPPSW-257')).toBeInTheDocument()
    expect(within(ql).getByText('+977 9801112223')).toBeInTheDocument()
    expect(within(ql).getByRole('link', { name: 'Call Mohan Adhikari' })).toHaveAttribute('href', 'tel:+9779801112223')
    expect(within(ql).getByRole('link', { name: 'All 2 guardians, open the Family tab' })).toBeInTheDocument()
    expect(within(ql).getByText('Maths 6, Nepali 6')).toBeInTheDocument()
    expect(within(ql).getByText('Not issued yet')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Family' })).not.toBeInTheDocument()
  })

  it('withdraw takes a reason and calls the per-year route with an exit type', async () => {
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Withdraw' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Withdraw' })
    expect(confirm).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Moved away' }))
    await userEvent.click(confirm)
    expect(withdraw).toHaveBeenCalledWith({
      schoolId: 'school-1', yearId: 'y83', studentId: '207',
      data: { withdrawalDate: '2026-11-18', reason: 'Moved away', notes: undefined, exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated' },
    })
  })

  it('transfer out needs the new school; change grade moves the enrollment', async () => {
    search = { sel: '207' }
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Transfer out' }))
    let dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByPlaceholderText('School name and town'), 'Bal Batika, Janakpur')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Transfer out' }))
    expect(withdraw.mock.calls[0][0].data).toMatchObject({ reason: 'Transferred to Bal Batika, Janakpur', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#TransferredToOtherSchool' })
    view.rerender(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Change grade' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Change grade' })).toBeDisabled()
  })

  it('hides the actions without edit permission', () => {
    perms.edit = false
    search = { sel: '207' }
    render(<StudentsTab />)
    expect(screen.queryByRole('button', { name: 'More for Chandan Gurung' })).not.toBeInTheDocument()
  })
})
