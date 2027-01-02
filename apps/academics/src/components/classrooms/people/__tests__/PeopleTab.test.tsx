/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { buildPeopleRows, summarizePeople, type PeopleRow } from '../../../../lib/people-insights'
import { PeopleTab } from '../PeopleTab'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { to?: string; search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const removeStudent = vi.fn()
const toastSuccess = vi.fn()

let rollsOn = false
let canEditClassrooms = true
let mayViewAttendance = true

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('@edforge/abac', () => ({
  useAcadFlag: (flag: string) => flag === 'acadRollNumbers' && rollsOn,
  usePermission: () => mayViewAttendance,
  useResourcePermissions: () => ({ view: true, create: true, edit: canEditClassrooms, delete: false }),
}))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn(), info: vi.fn() } }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  removeStudentFromSection: (...a: unknown[]) => removeStudent(...a),
}))
vi.mock('../RosterWorkspace', () => ({
  RosterWorkspace: ({ selectedIds, onDone }: { selectedIds: string[]; onDone: () => void }) => (
    <div>
      <h2>Roster page</h2>
      <p>Selected for the roster: {selectedIds.join(',') || 'none'}</p>
      <button type="button" onClick={onDone}>Done with roster</button>
    </div>
  ),
}))
vi.mock('../RollNumbersWorkspace', () => ({
  RollNumbersWorkspace: ({ onDone }: { onDone: () => void }) => (
    <div>
      <h2>Exam numbers page</h2>
      <button type="button" onClick={onDone}>Done numbering</button>
    </div>
  ),
}))
vi.mock('../AddStudentsWorkspace', () => ({
  AddStudentsWorkspace: ({ onDone }: { onDone: () => void }) => (
    <div>
      <h2>Add students workspace</h2>
      <button type="button" onClick={onDone}>Done adding</button>
    </div>
  ),
}))
vi.mock('../StudentPanel', () => ({
  StudentPanel: ({ row, onClose, onRemoved }: { row: { name: string }; onClose: () => void; onRemoved?: () => void }) => (
    <aside aria-label={`Panel for ${row.name}`}>
      <button type="button" onClick={onClose}>Close panel</button>
      {onRemoved && <button type="button">Remove from panel</button>}
    </aside>
  ),
}))

let taken = true
vi.mock('../usePeopleData', () => ({
  usePeopleData: () => {
    const rows: PeopleRow[] = buildPeopleRows({
      roster: [
        { studentId: 's1', studentName: 'Abby Kent', studentNumber: 'ARS-2026-00141', currentGradeLevel: '1', enrolledAt: '2026-05-17' },
        { studentId: 's2', studentName: 'Alice Kent', studentNumber: 'ARS-2026-00152', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
        { studentId: 's3', studentName: 'Andy Ansel', studentNumber: 'ARS-2026-00163', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
        { studentId: 's4', studentName: 'Ben Garner', studentNumber: 'ARS-2026-00174', currentGradeLevel: '7', enrolledAt: '2026-05-17' },
      ],
      trends: {
        s1: { rate: 97, series: [96, 98], trend: 'stable', totalDays: 22, absentDays: 1 },
        s2: { rate: 84, series: [80, 88], trend: 'declining', totalDays: 22, absentDays: 4 },
        s3: { rate: 100, series: [100, 100], trend: 'stable', totalDays: 22, absentDays: 0 },
      },
      today: taken ? [
        { studentId: 's1', status: 'present' },
        { studentId: 's2', status: 'absent' },
        { studentId: 's3', status: 'present' },
        { studentId: 's4', status: 'late' },
      ] : [],
      grades: [
        { studentId: 's1', numericGrade: 74, letterGrade: 'B+', updatedAt: '2026-06-01' },
        { studentId: 's2', numericGrade: 30, letterGrade: 'E', updatedAt: '2026-06-01' },
      ],
      courseGrades: ['ECD'],
      thresholds: { atRiskPct: 90, passMark: 40, minDays: 5 },
    })
    return {
      showAttendance: mayViewAttendance,
      rows,
      summary: summarizePeople(rows, taken),
      thresholds: { atRiskPct: 90, passMark: 40, minDays: 5 },
      teachers: [{ staffId: 't1', name: 'John Smith', role: 'lead' }],
      courseGrades: ['ECD'],
      isLoading: false,
    }
  },
}))

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  courseId: 'c-ecd',
  courseName: 'ECD program',
  maxEnrollment: 30,
  currentEnrollment: 4,
} as SectionResponseDto

function renderTab(closed = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = () => (
    <QueryClientProvider client={client}>
      <PeopleTab section={section} closed={closed} />
    </QueryClientProvider>
  )
  const view = render(ui())
  return { ...view, again: () => view.rerender(ui()) }
}

describe('PeopleTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = {}
    taken = true
    rollsOn = false
    canEditClassrooms = true
    mayViewAttendance = true
  })

  it('shows teachers, seats and one banner for students outside the course grades', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    expect(screen.getByText('John Smith')).toBeInTheDocument()
    expect(screen.getByText('Teacher of record')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a co-teacher' })).toBeInTheDocument()
    expect(screen.getByText('4 of 30 seats')).toBeInTheDocument()
    expect(screen.getByText("Students not in ECD program's grades: 2.")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Review them (2)' }))
    again()
    expect(search).toMatchObject({ focus: 'grade', roster: 'list' })
    expect(screen.getByText("Not in the course's grades · 2 · move them to a classroom for their grade")).toBeInTheDocument()
    expect(screen.getByText('Showing 2 of 4 · not in the course\'s grades')).toBeInTheDocument()
  })

  it('says so when more are enrolled than the seats, in the words the Classes list uses', () => {
    section.maxEnrollment = 3
    renderTab()
    expect(screen.getByText('4 of 3 seats')).toBeInTheDocument()
    expect(screen.getByText('over capacity')).toBeInTheDocument()
    section.maxEnrollment = 30
  })

  it('counts who needs a look from school policy, and filters on click', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    const ribbon = screen.getByRole('group', { name: 'Needs a look' })
    expect(within(ribbon).getByText('2 of 4 here')).toBeInTheDocument()
    expect(within(ribbon).getByText("Under the school's 90% attendance line, last 30 days")).toBeInTheDocument()
    expect(within(ribbon).getByText('Below the 40% pass mark here')).toBeInTheDocument()

    await user.click(within(ribbon).getByRole('button', { name: /pass mark/ }))
    again()
    expect(search).toMatchObject({ focus: 'marks' })
    expect(screen.getAllByRole('button', { name: /^Alice Kent/ })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^Abby Kent/ })).toBeNull()
  })

  it('offers Take attendance when today is not marked yet', () => {
    taken = false
    renderTab()
    expect(screen.getByText('Not marked yet')).toBeInTheDocument()
    expect(screen.getByText('Take attendance')).toBeInTheDocument()
  })

  it('names each tile with the student ID and today, and opens the student panel', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    const tile = screen.getByRole('button', { name: /^Alice Kent, ARS-2026-00152, ECD, Absent, attendance 84 percent, under the line, E · 30% · below pass$/ })
    expect(tile).toHaveAttribute('aria-expanded', 'false')
    await user.click(tile)
    again()
    expect(search).toMatchObject({ student: 's2' })
    expect(screen.getByRole('complementary', { name: 'Panel for Alice Kent' })).toBeInTheDocument()
    expect(tile).toHaveAttribute('aria-expanded', 'true')
    expect(tile).toHaveAttribute('aria-controls', 'student-panel')
  })

  it('closes the panel back to the student who opened it', async () => {
    search = { student: 's2' }
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Close panel' }))
    again()
    expect(search.student).toBeUndefined()
    expect(screen.queryByRole('complementary')).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: /^Alice Kent/ })).toHaveFocus())
  })

  it('opens the panel from the list view too', async () => {
    search = { roster: 'list' }
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Open Andy Ansel, ARS-2026-00163' }))
    again()
    expect(search).toMatchObject({ roster: 'list', student: 's3' })
    expect(screen.getByRole('button', { name: 'Open Andy Ansel, ARS-2026-00163' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('ignores a student in the URL who is not on the roster', () => {
    search = { student: 'gone' }
    renderTab()
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('selects students in the class view and removes them together', async () => {
    removeStudent.mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Select' }))
    await user.click(screen.getByRole('button', { name: /^Abby Kent/ }))
    await user.click(screen.getByRole('button', { name: /^Ben Garner/ }))
    expect(screen.getByText('Selected: 2')).toBeInTheDocument()
    expect(search.student).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Remove from classroom' }))
    expect(await screen.findByText('Remove the selected students (2)?')).toBeInTheDocument()
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Remove from classroom' }))
    await waitFor(() => expect(removeStudent).toHaveBeenCalledTimes(2))
    expect(removeStudent).toHaveBeenCalledWith('sec-1', SCHOOL, 's1')
    expect(removeStudent).toHaveBeenCalledWith('sec-1', SCHOOL, 's4')
    expect(toastSuccess).toHaveBeenCalledWith('Removed from this classroom: 2')
  })

  it('filters by grade and search, and says how many are shown', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: /^ECD 2$/ }))
    again()
    expect(screen.getByText('Showing 2 of 4')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), '00163')
    expect(screen.getByText('Showing 1 of 4')).toBeInTheDocument()
  })

  it('opens the add workspace in place of the roster, and comes back', async () => {
    search = { student: 's2' }
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Add students' }))
    again()
    expect(search).toMatchObject({ mode: 'add', student: undefined })
    expect(screen.getByRole('heading', { name: 'Add students workspace' })).toBeInTheDocument()
    expect(screen.queryByText('John Smith')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Done adding' }))
    again()
    expect(search.mode).toBeUndefined()
    expect(screen.getByText('John Smith')).toBeInTheDocument()
  })

  it('opens the roster page, carrying the selected students', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Select' }))
    await user.click(screen.getByRole('button', { name: /^Abby Kent/ }))
    await user.click(screen.getByRole('button', { name: 'Roster PDF for these' }))
    again()
    expect(search).toMatchObject({ mode: 'roster' })
    expect(screen.getByText('Selected for the roster: s1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done with roster' }))
    again()
    expect(search.mode).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Roster PDF' }))
    again()
    expect(screen.getByRole('heading', { name: 'Roster page' })).toBeInTheDocument()
  })

  it('keeps Exam numbers hidden while acadRollNumbers is off, even at ?mode=rolls', () => {
    search = { mode: 'rolls' }
    renderTab()
    expect(screen.queryByRole('button', { name: 'Exam numbers' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Exam numbers page' })).toBeNull()
    expect(screen.getByText('John Smith')).toBeInTheDocument()
  })

  it('keeps Exam numbers hidden from someone who cannot edit classrooms', () => {
    rollsOn = true
    canEditClassrooms = false
    renderTab()
    expect(screen.queryByRole('button', { name: 'Exam numbers' })).toBeNull()
  })

  it('with acadRollNumbers on, Exam numbers opens the exam-number page in place of the roster', async () => {
    rollsOn = true
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Exam numbers' }))
    again()
    expect(search).toMatchObject({ mode: 'rolls', student: undefined })
    expect(screen.getByRole('heading', { name: 'Exam numbers page' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done numbering' }))
    again()
    expect(search.mode).toBeUndefined()
    expect(screen.getByText('John Smith')).toBeInTheDocument()
  })

  it('reads only for a closed classroom: no Add students, no Remove, and never the add workspace', async () => {
    search = { mode: 'add' }
    const user = userEvent.setup()
    const { again } = renderTab(true)
    expect(screen.queryByRole('heading', { name: 'Add students workspace' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add students' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Roster PDF/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Select' }))
    await user.click(screen.getByRole('button', { name: /^Abby Kent/ }))
    expect(screen.getByText('Selected: 1')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove from classroom' })).not.toBeInTheDocument()
    search = { student: 's2' }
    again()
    const panel = screen.getByRole('complementary', { name: 'Panel for Alice Kent' })
    expect(within(panel).queryByRole('button', { name: 'Remove from panel' })).not.toBeInTheDocument()
  })

  it('shows no attendance to someone who may not view it, and offers no way to sort or narrow by it', () => {
    mayViewAttendance = false
    search = { roster: 'list', focus: 'attendance' }
    renderTab()
    expect(screen.queryByRole('columnheader', { name: 'Attendance' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Today' })).not.toBeInTheDocument()
    expect(screen.queryByText('Take attendance')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Present|^Absent|Not marked/)).not.toBeInTheDocument()
    expect(screen.getByText('Abby Kent')).toBeInTheDocument()
    expect(screen.getByText('Ben Garner')).toBeInTheDocument()
  })
})
