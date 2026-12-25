/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: ['ECD', '3', '6', '7', '8'].map((value) => ({ value, label: value })) }) }))
let recordGuardians: object[] | null = null
vi.mock('../../../../hooks/useStudents', () => ({
  useStudent: ({ studentId }: { studentId: string }) => ({
    isLoading: false,
    data: studentId === '267'
      ? { ...students[0], hasLogin: false, guardians: recordGuardians ?? [{ firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father', isPrimary: true, phone: '+977 9801112223' }, { firstName: 'Gita', lastName: 'Adhikari', relationship: 'mother' }] }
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
    expect(within(hero).getByText('· 2 classrooms')).toBeInTheDocument()
    // Today: the one attendance sentence, marked of all, then present and absent (S8-02).
    expect(within(hero).getByText('62')).toBeInTheDocument()
    expect(within(hero).getByText('of 261 marked')).toBeInTheDocument()
    expect(within(hero).getByText('60 present · 1 absent')).toBeInTheDocument()
    // The school's enrolled count, as Academics shows it (#976 QA P0-2).
    expect(within(hero).getByTestId('figure-marked')).toHaveAttribute('data-value', '62/261')
    // To fix: one item per check, in the board's order, each a count and a short label.
    const fix = within(hero).getByRole('group', { name: 'To fix' })
    expect(within(fix).getAllByRole('button').map((b) => b.textContent)).toEqual(['2 Below 90%', '1 Not in a classroom', '1 No guardian phone', '1 Possible duplicates', '1 Look like test records'])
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
    await userEvent.click(screen.getByRole('button', { name: '1 Not in a classroom' }))
    expect(search.check).toBe('no_classroom')
    view.rerender(<StudentsTab />)
    expect(screen.getByText('Showing 1 of 6 those not in a classroom')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1 Not in a classroom' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: 'Quick look at Aahil Ansari' })).toBeInTheDocument()
  })
})

describe('StudentsTab list', () => {
  it('shows 25 rows a page, the page and its size in the URL, the group counts whole (S8-02, NET-4)', async () => {
    rosterStudents = Array.from({ length: 120 }, (_, i) => st(`p${String(i).padStart(3, '0')}`, `Student${i}`, 'Test', i < 70 ? '6' : '7'))
    roster = { total: 120, loading: false }
    const user = userEvent.setup()
    const view = render(<StudentsTab />)
    const rowsNow = () => screen.getAllByRole('row').filter((r) => r.querySelector('[data-row-id]'))
    expect(rowsNow()).toHaveLength(25)
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Grade 6 · 70 students · continues on page 2'])
    expect(screen.getByText('1–25 of 120 students')).toBeInTheDocument()
    expect(screen.getByText('Showing 1–25 of 120 active')).toBeInTheDocument()
    const pages = () => screen.getByRole('navigation', { name: 'Student list pages' })
    await user.click(within(pages()).getByRole('button', { name: 'Next page' }))
    expect(search.page).toBe('2')
    view.rerender(<StudentsTab />)
    expect(rowsNow()).toHaveLength(25)
    await user.click(within(pages()).getByRole('button', { name: 'Page 3' }))
    view.rerender(<StudentsTab />)
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Grade 6 · 70 students', 'Grade 7 · 50 students · continues on page 4'])
    expect(within(pages()).getByRole('button', { name: 'Page 3' })).toHaveAttribute('aria-current', 'page')
    // Rows per page: 50 goes back to page 1 and lands in the URL.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rows per page' }), '50')
    expect(search).toMatchObject({ size: '50', page: undefined })
    view.rerender(<StudentsTab />)
    expect(rowsNow()).toHaveLength(50)
  })

  it('groups by grade in school order from a page of 25, active only by default (S3-04, L-15)', () => {
    rosterStudents = [...students, ...Array.from({ length: 24 }, (_, i) => st(`q${i}`, `Kid${i}`, 'Test', '7'))]
    render(<StudentsTab />)
    const heads = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(heads).toEqual(['ECD · 1 student', 'Grade 3 · 1 student', 'Grade 6 · 2 students', 'Grade 7 · 25 students · continues on page 2'])
  })

  it('drops the grade group rows under a page of 25 (P-2)', () => {
    render(<StudentsTab />)
    expect(screen.queryAllByRole('rowheader')).toHaveLength(0)
    expect(screen.getAllByRole('row').filter((r) => r.querySelector('[data-row-id]'))).toHaveLength(6)
  })

  it('shows flags, classrooms, siblings, attendance and status on a row', () => {
    search = { status: 'active_pending' }
    render(<StudentsTab />)
    const priya = screen.getByRole('link', { name: 'Quick look at Priya Adhikari' }).closest('tr') as HTMLElement
    expect(within(priya).getByText('May be re-admitted')).toBeInTheDocument()
    expect(within(priya).getByText('4 classrooms')).toBeInTheDocument()
    expect(within(priya).getByText('100%')).toBeInTheDocument()
    const aastha = screen.getByRole('link', { name: 'Quick look at Aastha Gupta' }).closest('tr') as HTMLElement
    expect(within(aastha).getByText('1 sibling')).toBeInTheDocument()
    const liam = screen.getByRole('link', { name: 'Quick look at Liam Import_49159' }).closest('tr') as HTMLElement
    expect(within(liam).getByText('Looks like a test record')).toBeInTheDocument()
    expect(within(liam).getByText('Pending')).toBeInTheDocument()
  })

  it('a row is a real link to its quick look, and the open row links back to the list (S8-02)', async () => {
    const view = render(<StudentsTab />)
    const link = screen.getByRole('link', { name: 'Quick look at Chandan Gurung' })
    expect(link).toHaveAttribute('href', '/?sel=207')
    expect(link).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(link)
    expect(search.sel).toBe('207')
    view.rerender(<StudentsTab />)
    expect(screen.getByRole('link', { name: 'Quick look at Chandan Gurung' })).toHaveAttribute('aria-expanded', 'true')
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
    expect(chips).toEqual(['All enrolled this year261', 'ECD30', 'Grade 340', 'Grade 6100', 'Grade 750', 'Grade 841'])
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search students' }), 'mohan')
    expect(screen.getByText('Showing 1 of 6 active')).toBeInTheDocument()
  })

  it('labels the list by its scope, apart from the enrolled count: one active headline (S3-04)', () => {
    const view = render(<StudentsTab />)
    expect(screen.getByText('6 active')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button')[0]).toHaveTextContent('All enrolled this year261')
    search = { status: 'active_pending' }
    view.rerender(<StudentsTab />)
    expect(screen.getByText('7 active or pending')).toBeInTheDocument()
    search = { status: 'all' }
    view.rerender(<StudentsTab />)
    expect(screen.getByText('8 on file')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Grade' })).getAllByRole('button')[0]).toHaveTextContent('All8')
  })

  it('the Status pill shows each scope with its count and writes ?status= (P-2 "Filters")', async () => {
    const user = userEvent.setup()
    render(<StudentsTab />)
    await user.click(screen.getByRole('button', { name: 'Status: Active' }))
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['Active6', 'Pending1', 'Suspended0', 'Left1', 'Active and pending7', 'All8'])
    await user.click(screen.getByRole('option', { name: /^Left/ }))
    expect(search.status).toBe('left')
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
    // The checkbox selects without opening Quick look; the dark bar carries the bulk actions.
    expect(search.sel).toBeUndefined()
    const bar = screen.getByRole('toolbar', { name: 'Selected students' })
    expect(bar).toHaveTextContent('1 selected')
    await userEvent.click(within(bar).getByRole('button', { name: 'Message guardians' }))
    expect(backendPending).toHaveBeenCalledWith('Message guardians', ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })
    await userEvent.click(within(bar).getByRole('button', { name: 'Export' }))
    expect((downloadCsv.mock.calls[0] as [string])[0].split('\n')).toHaveLength(2)
    await userEvent.click(within(bar).getByRole('button', { name: 'Add to a classroom' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Nepali 6' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: 's2' }, search: { tab: 'people', mode: 'add' } })
  })

  it('the chevron opens the quick look with family, re-admission and this year', async () => {
    const view = render(<StudentsTab />)
    await userEvent.click(screen.getByRole('link', { name: 'Quick look at Priya Adhikari' }))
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

  describe('a contact-restricted guardian in the quick look', () => {
    const father = { firstName: 'Mohan', lastName: 'Adhikari', relationship: 'father', isPrimary: true, phone: '+977 9801112223', contactRestricted: true }
    const mother = { firstName: 'Gita', lastName: 'Adhikari', relationship: 'mother', phone: '+977 9801112224' }
    afterEach(() => {
      recordGuardians = null
    })
    const open = async () => {
      const view = render(<StudentsTab />)
      await userEvent.click(screen.getByRole('link', { name: 'Quick look at Priya Adhikari' }))
      view.rerender(<StudentsTab />)
      return screen.getByRole('complementary', { name: 'Priya Adhikari' })
    }

    it('gives way to a guardian who may be contacted', async () => {
      recordGuardians = [father, mother]
      const ql = await open()
      expect(within(ql).getByRole('link', { name: 'Call Gita Adhikari' })).toHaveAttribute('href', 'tel:+9779801112224')
      expect(within(ql).getByRole('button', { name: /Gita Adhikari/ })).toBeInTheDocument()
      expect(within(ql).queryByText(/9801112223/)).not.toBeInTheDocument()
      expect(within(ql).queryByText('Mohan Adhikari')).not.toBeInTheDocument()
    })

    it('is only a name and the mark when nobody else may be', async () => {
      recordGuardians = [father]
      const ql = await open()
      expect(within(ql).getByText('Mohan Adhikari')).toBeInTheDocument()
      expect(ql).toHaveTextContent(/restricted/i)
      expect(within(ql).queryByRole('link', { name: /^Call/ })).not.toBeInTheDocument()
      expect(within(ql).queryByRole('button', { name: /Mohan Adhikari/ })).not.toBeInTheDocument()
      expect(within(ql).queryByText(/9801112223/)).not.toBeInTheDocument()
      expect(within(ql).queryByText(/no phone/i)).not.toBeInTheDocument()
    })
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
    expect(screen.getByRole('link', { name: 'Quick look at Chandan Gurung' })).toBeInTheDocument()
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
      const row = (name: string) => screen.getByRole('link', { name: `Quick look at ${name}` }).closest('tr') as HTMLElement
      expect(within(row('Aahil Ansari')).getByText('0%')).toBeInTheDocument()
      expect(within(row('Aatif Ansari')).getByText('—')).toBeInTheDocument()
      expect(within(row('Aatif Ansari')).queryByText('0%')).not.toBeInTheDocument()
      expect(row('Aatif Ansari').querySelector('.rounded-full.h-1\\.5')).toBeNull()
      expect(row('Aahil Ansari').querySelector('.rounded-full.h-1\\.5')).not.toBeNull()
      expect(within(row('Chandan Gurung')).getByText('67%')).toBeInTheDocument()
      // 207 (67 %), 102 (85 %) and 016 (0 %); Aatif, unrecorded, is not counted.
      expect(screen.getByRole('button', { name: '3 Below 90%' })).toBeInTheDocument()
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

describe('StudentsTab on the list board (S8-02)', () => {
  const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent).filter(Boolean)

  it('desktop shows every column, no Family column (siblings sit under the guardian); a tablet drops Classrooms by CSS (priority 3)', () => {
    render(<StudentsTab />)
    expect(heads()).toEqual(['Student', 'Classrooms', 'Primary guardian', 'Attendance, this term', 'Status', 'Open'])
    expect(screen.getByRole('columnheader', { name: 'Classrooms' })).toHaveClass('md:max-lg:hidden')
    expect(screen.getByRole('columnheader', { name: 'Primary guardian' })).not.toHaveClass('md:max-lg:hidden')
  })

  it('with Quick look open the table keeps Student, Guardian and Status, beside a 384 px card', () => {
    search = { sel: '207' }
    const { container } = render(<StudentsTab />)
    expect(heads()).toEqual(['Student', 'Primary guardian', 'Status', 'Open'])
    expect(container.querySelector('[data-quick-look="open"]')).toHaveClass('xl:grid-cols-[minmax(0,1fr)_24rem]')
  })

  it('loading: skeleton rows, never a blank table', () => {
    rosterStudents = []
    roster = { total: null, loading: true }
    const { container } = render(<StudentsTab />)
    expect(container.querySelector('[data-list-state="loading"]')).not.toBeNull()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('error with no rows: says the list did not load, and Try again reads it again', async () => {
    rosterStudents = []
    rosterError = new Error('boom')
    render(<StudentsTab />)
    expect(screen.getByRole('alert')).toHaveTextContent('This list did not load')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retryRoster).toHaveBeenCalled()
  })

  it('a refused list read (403) says the role has no access, never a connection error', () => {
    rosterStudents = []
    rosterError = new AxiosError('Forbidden', '403', undefined, undefined, { status: 403, data: { message: 'Permission denied: scheduling:view' } } as AxiosResponse)
    const { container } = render(<StudentsTab />)
    expect(container.querySelector('[data-list-state="denied"]')).not.toBeNull()
    expect(screen.queryByText(/check your connection/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('without attendance access the Today figure is not rendered', () => {
    attendanceOn = false
    const { container } = render(<StudentsTab />)
    expect(container.textContent).not.toMatch(/62\s*of\s*261|marked/i)
  })

  it('filtered to nothing: names the search and the pressed item, with Clear search and Show all', async () => {
    search = { q: 'zzz', check: 'no_classroom' }
    const { container } = render(<StudentsTab />)
    expect(container.querySelector('[data-list-state="filtered"]')).toHaveTextContent('No students match “zzz” among those not in a classroom')
    const clears = screen.getAllByRole('button', { name: 'Show all' })
    await userEvent.click(clears[clears.length - 1]!)
    expect(search).toMatchObject({ q: undefined, check: undefined })
  })
})
