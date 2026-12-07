/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { AxiosError, type AxiosResponse } from 'axios'
import { duplicateIndex, studentChecks, type StudentLike } from '../../../../lib/school/students'
import { duplicatePairs } from '../../../../lib/school/merge'
import type { DuplicateCandidateGroup } from '../../../../types/wave1'
import { StudentsTab } from '../StudentsTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const downloadCsv = vi.fn()
const backendPending = vi.fn()
const withdraw = vi.fn().mockResolvedValue(undefined)
const updateEnrollment = vi.fn().mockResolvedValue(undefined)
const perms = { create: true, edit: true, delete: true }
const flags = new Set<string>()
let phoneMatches: ReadonlySet<string> | null = null
const searchTerms: string[] = []

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: _s, ...rest }: { children: ReactNode; to: string; params?: { studentId?: string }; search?: unknown }) => (
    <a href={to.replace('$studentId', params?.studentId ?? '')} {...rest}>{children}</a>
  ),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => ({ create: perms.create, edit: perms.edit, delete: perms.delete }),
  useAcadFlag: (flag: string) => flags.has(flag),
}))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: ['ECD', '3', '6', '7', '8'].map((value) => ({ value, label: value })) }) }))
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({
    isLoading: false,
    data: studentId === '267'
      ? { ...students[0], hasLogin: false, guardians: [{ firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father', isPrimary: true, phone: '+977 9801112223' }, { firstName: 'Gita', lastName: 'Adhikari', relationship: 'mother' }] }
      : studentId === '081'
        ? { ...students[6], isTestRecord: true }
        : undefined,
  }),
  useStudentSearchIds: (_school: string, term: string) => {
    searchTerms.push(term)
    return term ? phoneMatches : null
  },
}))
vi.mock('../MergePreviewDialog', () => ({
  MergePreviewDialog: ({ students: pair, keep }: { students: { studentId: string }[]; keep: string }) => (
    <div role="dialog" aria-label="Merge preview">{`${pair.map((x) => x.studentId).join(' + ')} keep ${keep}`}</div>
  ),
}))
vi.mock('../TestRecordDialog', () => ({
  TestRecordDialog: ({ studentId, name, isTestRecord }: { studentId: string; name: string; isTestRecord: boolean }) => (
    <div role="dialog" aria-label="Test record">{`${studentId} ${name} ${isTestRecord ? 'is a test record' : 'counts'}`}</div>
  ),
}))
vi.mock('../ReEnrollDialog', () => ({
  ReEnrollStudentDialog: ({ student: s, schoolId }: { student: { studentId: string; fullName: string }; schoolId: string }) => (
    <div role="dialog" aria-label="Re-enroll">{`${s.studentId} ${s.fullName} ${schoolId}`}</div>
  ),
}))
vi.mock('../MoveStudentDialogs', () => ({
  movingStudent: (s: { studentId: string; fullName: string }) => ({ studentId: s.studentId, name: s.fullName }),
  TransferSchoolDialog: ({ student: s }: { student: { studentId: string; name: string } }) => <div role="dialog" aria-label="Move school">{`${s.studentId} ${s.name}`}</div>,
  NoShowDialog: ({ student: s }: { student: { studentId: string; name: string } }) => <div role="dialog" aria-label="No-show">{`${s.studentId} ${s.name}`}</div>,
}))
vi.mock('../../../students/GiveLoginDialog', () => ({
  GiveLoginDialog: ({ studentId, name }: { studentId: string; name: string }) => <div role="dialog" aria-label="Give login">{`${studentId} ${name}`}</div>,
}))
vi.mock('../../../../hooks/useEnrollments', () => ({
  useWithdrawStudent: () => ({ mutate: withdraw, isPending: false }),
  useUpdateStudentEnrollment: () => ({ mutate: updateEnrollment, isPending: false }),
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
const groups: DuplicateCandidateGroup[] = [
  {
    confidence: 'high',
    students: [
      { studentId: '257', firstName: 'Priya', lastName: 'Adhikari', studentNumber: 'DPPSW-257', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status: 'inactive' },
      { studentId: '267', firstName: 'Priya', lastName: 'Adhikari', studentNumber: 'DPPSW-267', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status: 'active' },
    ],
    pairs: [{ studentIds: ['257', '267'], confidence: 'high', reasonCodes: ['name_dob_exact', 'guardian_phone'] }],
  },
]
const duplicates = duplicateIndex(groups)
let dupState = { loading: false, failed: false }
const retryDuplicates = vi.fn()
const familyOf = new Map([['081', { familyId: 'f1', name: 'Gupta family' }], ['102', { familyId: 'f1', name: 'Gupta family' }]])

const ENROLLED = { total: 261, byGrade: { ECD: 30, '3': 40, '6': 100, '7': 50, '8': 41 }, yearId: 'y83', loading: false, allowed: true }
let enrolled: Record<string, unknown> = ENROLLED
let roster: { total: number | null; loading: boolean } = { total: 8, loading: false }
let rosterStudents: StudentLike[] = students
let attendanceOn = true
let rosterError: unknown = null
const retryRoster = vi.fn()

vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useEnrolledThisYear: () => enrolled }))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    students: rosterStudents,
    total: roster.total,
    today: '2026-11-18',
    yearId: 'y83',
    yearLabel: '२०८३',
    yearFileLabel: '2083',
    rates,
    classrooms,
    duplicates,
    duplicatePairs: duplicatePairs(groups),
    duplicatesFailed: dupState.failed,
    retryDuplicates,
    familyOf,
    familiesOn: true,
    checksOf: (s: StudentLike) => studentChecks(s, { rates, classrooms, duplicates }),
    classroomsOf: new Map([['267', [{ sectionId: 's1', title: 'Maths 6' }, { sectionId: 's2', title: 'Nepali 6' }]]]),
    sections: [{ sectionId: 's1', title: 'Maths 6' }, { sectionId: 's2', title: 'Nepali 6' }],
    attendanceOn,
    rosterError,
    retryRoster,
    todayMarks: { present: 60, absent: 1, late: 1, marked: 62, total: 261 },
    loading: { roster: roster.loading, rates: false, classrooms: false, duplicates: dupState.loading },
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
  retryDuplicates.mockClear()
  perms.create = true
  perms.edit = true
  perms.delete = true
  rosterStudents = students
  attendanceOn = true
  rosterError = null
  retryRoster.mockClear()
  flags.clear()
  phoneMatches = null
  searchTerms.length = 0
  dupState = { loading: false, failed: false }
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
    expect(within(hero).getByText('60')).toBeInTheDocument()
    expect(within(hero).getByText('present · 1 absent · 1 late')).toBeInTheDocument()
    expect(within(hero).getByText('199 of 261 not marked yet')).toBeInTheDocument()
    // The school's enrolled count, as Classrooms › Attendance and Academics show it (#976 QA P0-2).
    expect(within(hero).getByTestId('figure-marked')).toHaveAttribute('data-value', '62/261')
    expect(within(hero).getByRole('button', { name: '2below 90% attendance · this term' })).toBeInTheDocument()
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
    expect(screen.getByText('Showing 1 of 6 active')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quick look at Aahil Ansari' })).toBeInTheDocument()
  })
})

describe('StudentsTab list', () => {
  it('shows 50 rows a page, with a keyboard pager that keeps the group counts whole (NET-4, A11Y-1)', async () => {
    rosterStudents = Array.from({ length: 120 }, (_, i) => st(`p${String(i).padStart(3, '0')}`, `Student${i}`, 'Test', i < 70 ? '6' : '7'))
    roster = { total: 120, loading: false }
    const user = userEvent.setup()
    render(<StudentsTab />)
    const rowsNow = () => screen.getAllByRole('row').filter((r) => r.querySelector('[data-student-open]'))
    expect(rowsNow()).toHaveLength(50)
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Grade 6 · 70 students'])
    expect(screen.getByText('1–50 of 120 students')).toBeInTheDocument()
    const pages = screen.getByRole('navigation', { name: 'Student list pages' })
    await user.click(within(pages).getByRole('button', { name: 'Next page' }))
    expect(rowsNow()).toHaveLength(50)
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Grade 6 · 70 students', 'Grade 7 · 50 students'])
    await user.click(within(pages).getByRole('button', { name: 'Page 3' }))
    expect(rowsNow()).toHaveLength(20)
    expect(within(pages).getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page')
  })

  it('groups by grade in school order, active only by default (S3-04, L-15)', () => {
    render(<StudentsTab />)
    const heads = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(heads).toEqual(['ECD · 1 student', 'Grade 3 · 1 student', 'Grade 6 · 2 students', 'Grade 7 · 1 student', 'Grade 8 · 1 student'])
  })

  it('shows flags, classrooms, siblings, attendance and status on a row', () => {
    search = { status: 'active_pending' }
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

  it("links a student's name to their profile (S-11)", () => {
    render(<StudentsTab />)
    expect(screen.getByRole('link', { name: 'Chandan Gurung' })).toHaveAttribute('href', '/students/207')
  })

  it('groups by linked family, unlinked students last', () => {
    search = { group: 'family' }
    render(<StudentsTab />)
    const heads = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(heads).toEqual(['Gupta family · 2 students', 'Not linked to a family · 4 students'])
  })

  it('grade chips count with other filters, and search finds a guardian', async () => {
    render(<StudentsTab />)
    const chips = within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(['6 active', 'ECD 1', 'Grade 3 1', 'Grade 6 2', 'Grade 7 1', 'Grade 8 1'])
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'mohan')
    expect(screen.getByText('Showing 1 of 6 active')).toBeInTheDocument()
  })

  it('labels the list by its scope, apart from the enrolled count: one active headline (S3-04)', () => {
    const view = render(<StudentsTab />)
    expect(screen.getByText('6 active')).toBeInTheDocument()
    expect(screen.getByText(/Filters count student records, not this year's enrollments/)).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button')[0]).toHaveTextContent('6 active')
    search = { status: 'active_pending' }
    view.rerender(<StudentsTab />)
    expect(screen.getByText('7 active or pending')).toBeInTheDocument()
    search = { status: 'all' }
    view.rerender(<StudentsTab />)
    expect(screen.getByText('8 on file')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button')[0]).toHaveTextContent('8 on file')
  })

  it('says how much of the list has loaded while pages arrive', () => {
    roster = { total: 300, loading: true }
    render(<StudentsTab />)
    expect(screen.getByText('Loading 8 of 300 records on file…')).toBeInTheDocument()
  })

  it('exports what is shown, the file named with the year in ASCII digits while the caption keeps the localised ones', async () => {
    render(<StudentsTab />)
    expect(screen.getByText(/२०८३/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Export' }))
    const [csv, name] = downloadCsv.mock.calls[0] as [string, string]
    expect(name).toBe('students-2083.csv')
    expect(csv.split('\n')).toHaveLength(7)
    expect(csv.split('\n')[0]).toBe('Student,Student ID,Grade,Status,Primary guardian,Relationship,"Attendance, this term"')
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
    }, expect.anything())
  })

  it('a reason outside the exit catalog is refused in place, and the dialog stays open', async () => {
    withdraw.mockImplementationOnce((_vars: unknown, opts: { onError: (err: unknown) => void }) =>
      opts.onError(new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        data: {
          statusCode: 400,
          code: 'EXIT_REASON_UNKNOWN',
          message: 'exitWithdrawTypeDescriptor is not in the ExitWithdrawTypeDescriptor catalog',
          meta: { field: 'exitWithdrawTypeDescriptor', value: 'Moved', allowed: ['Graduated', 'Other'] },
        },
      } as AxiosResponse)),
    )
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Withdraw' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Stopped coming' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This reason for leaving is not accepted. Pick one of the reasons shown and try again.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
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

  it('with no students, offers adding them to someone who may, and tells a teacher their classrooms are empty (T-3)', () => {
    rosterStudents = []
    const view = render(<StudentsTab />)
    expect(screen.getByText('No students yet')).toBeInTheDocument()
    perms.create = false
    view.rerender(<StudentsTab />)
    expect(screen.getByText('You have no students in your classrooms yet')).toBeInTheDocument()
    expect(screen.queryByText(/import a list/)).not.toBeInTheDocument()
  })

  it('offers moving to another school and no-show for a current student, each opening its dialog', async () => {
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Move to another school' }))
    expect(screen.getByRole('dialog', { name: 'Move school' })).toHaveTextContent('207 Chandan Gurung')
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mark no-show' }))
    expect(screen.getByRole('dialog', { name: 'No-show' })).toHaveTextContent('207 Chandan Gurung')
  })

  it('hides the actions without edit permission', () => {
    perms.edit = false
    search = { sel: '207' }
    render(<StudentsTab />)
    expect(screen.queryByRole('button', { name: 'More for Chandan Gurung' })).not.toBeInTheDocument()
  })

  it('a student who left reads Left and offers Re-enroll, which opens the re-enroll dialog', async () => {
    search = { status: 'left', sel: '257' }
    render(<StudentsTab />)
    const ql = screen.getByRole('complementary', { name: 'Priya Adhikari' })
    expect(within(ql).getByText('Left')).toBeInTheDocument()
    await userEvent.click(within(ql).getByRole('button', { name: 'Re-enroll…' }))
    expect(screen.getByRole('dialog', { name: 'Re-enroll' })).toHaveTextContent('257 Priya Adhikari school-1')
  })

  it('offers no Re-enroll to a current student, or without edit permission', () => {
    search = { sel: '207' }
    const view = render(<StudentsTab />)
    expect(within(screen.getByRole('complementary', { name: 'Chandan Gurung' })).queryByRole('button', { name: 'Re-enroll…' })).not.toBeInTheDocument()
    view.unmount()
    perms.edit = false
    search = { status: 'left', sel: '257' }
    render(<StudentsTab />)
    expect(within(screen.getByRole('complementary', { name: 'Priya Adhikari' })).queryByRole('button', { name: 'Re-enroll…' })).not.toBeInTheDocument()
  })
})

describe('StudentsTab search in the URL', () => {
  it('reads ?q= into the search box and filters by it', () => {
    search = { q: 'mohan' }
    render(<StudentsTab />)
    expect(screen.getByRole('searchbox', { name: 'Search students' })).toHaveValue('mohan')
    expect(screen.getByText('Showing 1 of 6 active')).toBeInTheDocument()
  })

  it('writes the search to ?q= once typing settles, and Show all clears it', async () => {
    render(<StudentsTab />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'mohan ')
    await waitFor(() => expect(search.q).toBe('mohan'))
    expect(screen.getByRole('searchbox', { name: 'Search students' })).toHaveValue('mohan ')
    await userEvent.click(screen.getByRole('button', { name: 'Show all' }))
    expect(search.q).toBeUndefined()
    expect(screen.getByRole('searchbox', { name: 'Search students' })).toHaveValue('')
  })
})

describe('StudentsTab duplicates and logins', () => {
  it('with may-be-duplicates picked, lists the server pairs with why they match, and previews a merge', async () => {
    search = { check: 'duplicate' }
    render(<StudentsTab />)
    const review = screen.getByRole('region', { name: 'Records that may be the same child' })
    const pair = within(within(review).getByRole('list', { name: 'Pairs to review' })).getByRole('listitem')
    expect(pair).toHaveTextContent('DPPSW-257 · Grade 6 · Left')
    expect(pair).toHaveTextContent('DPPSW-267 · Grade 6 · Active')
    expect(pair).toHaveTextContent('Very likely the same child')
    expect(pair).toHaveTextContent('Same name and birthday · Same guardian phone')
    await userEvent.click(within(pair).getByRole('button', { name: 'Preview merge' }))
    expect(screen.getByRole('dialog', { name: 'Merge preview' })).toHaveTextContent('257 + 267 keep 267')
  })

  it('shows loading, failed and empty states for the review, and hides the preview without delete permission', async () => {
    search = { check: 'duplicate' }
    dupState = { loading: false, failed: true }
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryDuplicates).toHaveBeenCalled()
    dupState = { loading: true, failed: false }
    view.rerender(<StudentsTab />)
    expect(within(screen.getByRole('region', { name: 'Records that may be the same child' })).queryByRole('list')).not.toBeInTheDocument()
    dupState = { loading: false, failed: false }
    perms.delete = false
    view.rerender(<StudentsTab />)
    expect(screen.queryByRole('button', { name: 'Preview merge' })).not.toBeInTheDocument()
  })

  it('the quick look previews the merge with the matching record and offers Give login when there is none', async () => {
    search = { sel: '267' }
    render(<StudentsTab />)
    const ql = screen.getByRole('complementary', { name: 'Priya Adhikari' })
    expect(within(ql).getByText('No login')).toBeInTheDocument()
    await userEvent.click(within(ql).getByRole('button', { name: 'Preview merge' }))
    expect(screen.getByRole('dialog', { name: 'Merge preview' })).toHaveTextContent('267 + 257 keep 267')
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Priya Adhikari' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Give login' }))
    expect(screen.getByRole('dialog', { name: 'Give login' })).toHaveTextContent('267 Priya Adhikari')
  })

  it('a search with digits also shows the students the server matched by a guardian phone', async () => {
    phoneMatches = new Set(['207'])
    render(<StudentsTab />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), '9841')
    await waitFor(() => expect(searchTerms.at(-1)).toBe('9841'))
    expect(screen.getByRole('button', { name: 'Quick look at Chandan Gurung' })).toBeInTheDocument()
    expect(screen.getByText('Showing 1 of 6 active')).toBeInTheDocument()
  })
})

describe('StudentsTab test records', () => {
  it('keeps the test-record control hidden while acadTestRecords is off', async () => {
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    expect(await screen.findByRole('menuitem', { name: 'Withdraw' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mark as a test record' })).not.toBeInTheDocument()
  })

  it('with acadTestRecords on, marks a record from the quick look', async () => {
    flags.add('acadTestRecords')
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Mark as a test record' }))
    expect(screen.getByRole('dialog', { name: 'Test record' })).toHaveTextContent('207 Chandan Gurung counts')
  })

  it('a test record shows so, and offers to count it again', async () => {
    flags.add('acadTestRecords')
    search = { sel: '081' }
    render(<StudentsTab />)
    const ql = screen.getByRole('complementary', { name: 'Aastha Gupta' })
    expect(within(ql).getByText('Test record')).toBeInTheDocument()
    await userEvent.click(within(ql).getByRole('button', { name: 'More for Aastha Gupta' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Not a test record' }))
    expect(screen.getByRole('dialog', { name: 'Test record' })).toHaveTextContent('081 Aastha Gupta is a test record')
  })

  it('needs the permission to remove student records', async () => {
    flags.add('acadTestRecords')
    perms.delete = false
    search = { sel: '207' }
    render(<StudentsTab />)
    await userEvent.click(screen.getByRole('button', { name: 'More for Chandan Gurung' }))
    expect(await screen.findByRole('menuitem', { name: 'Withdraw' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Mark as a test record' })).not.toBeInTheDocument()
  })
})

describe('StudentsTab A1 list read', () => {
  it('shows no attendance column, key or figures for a reader without attendance:view', () => {
    attendanceOn = false
    render(<StudentsTab />)
    const table = screen.getByRole('table', { name: 'Students' })
    expect(within(table).queryByRole('columnheader', { name: 'Attendance, this term' })).not.toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Classrooms' })).toBeInTheDocument()
    expect(screen.queryByText('100%')).not.toBeInTheDocument()
  })

  it('says when the list read failed and reads it again on Try again', async () => {
    rosterError = new AxiosError('Bad Request', '400', undefined, undefined, { status: 400, data: { code: 'STUDENT_LIST_INCLUDE_INVALID', message: 'include' } } as AxiosResponse)
    render(<StudentsTab />)
    expect(screen.getByRole('alert')).toHaveTextContent("The student list didn't load.")
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryRoster).toHaveBeenCalledTimes(1)
  })
})

describe('StudentsTab unrecorded attendance (S1-04)', () => {
  // The hook leaves a student with no recorded day (rate null) out of `rates`; 0 is a real rate.
  const swap = () => {
    rates.set('016', 0)
    rates.delete('098')
  }
  const restore = () => {
    rates.set('016', 100)
    rates.set('098', 100)
  }

  it('reads "—" for an unrecorded rate and "0%" for a real zero, and flags only the zero', () => {
    swap()
    try {
      render(<StudentsTab />)
      const row = (name: string) => screen.getByRole('button', { name: `Quick look at ${name}` }).closest('tr') as HTMLElement
      expect(within(row('Aahil Ansari')).getByText('0%')).toBeInTheDocument()
      expect(within(row('Aatif Ansari')).getByText('—')).toBeInTheDocument()
      expect(within(row('Aatif Ansari')).queryByText('0%')).not.toBeInTheDocument()
      expect(row('Aatif Ansari').querySelector('.rounded-full.h-1\\.5')).toBeNull()
      expect(row('Aahil Ansari').querySelector('.rounded-full.h-1\\.5')).not.toBeNull()
      expect(within(row('Chandan Gurung')).getByText('67%')).toBeInTheDocument()
      // 207 (67 %), 102 (85 %) and 016 (0 %); Aatif, unrecorded, is not counted.
      expect(screen.getByRole('button', { name: '3below 90% attendance · this term' })).toBeInTheDocument()
    } finally {
      restore()
    }
  })

  it('says "—" in the Quick look for an unrecorded rate, with no band', () => {
    swap()
    search = { sel: '098' }
    try {
      render(<StudentsTab />)
      const look = document.getElementById('student-quick-look') as HTMLElement
      expect(look).toBeTruthy()
      expect(within(look).getByText('Attendance, this term').parentElement).toHaveTextContent('Attendance, this term—')
      expect(within(look).queryByText('Below 80%')).not.toBeInTheDocument()
    } finally {
      restore()
    }
  })
})
