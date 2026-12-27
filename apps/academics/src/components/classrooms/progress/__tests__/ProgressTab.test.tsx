/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { buildPeopleRows, summarizePeople } from '../../../../lib/people-insights'
import {
  buildColumns,
  buildMarkRows,
  buildRegisterDays,
  registerCodes,
  summarizeMarks,
  type ProgressGrade,
} from '../../../../lib/progress'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { ProgressTab } from '../ProgressTab'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { to?: string; search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const recordGrade = vi.fn()

vi.mock('@tanstack/react-router', () => ({ Navigate: (p: { to: string; search: object }) => <output data-testid="to">{p.to} {JSON.stringify(p.search)}</output>, useNavigate: () => navigate, useSearch: () => search, useRouter: () => ({ history: { back: vi.fn(), canGoBack: () => false }, navigate, buildLocation: () => ({ href: '/', pathname: '/', search: {}, hash: '' }), subscribe: () => () => {}, state: { location: { pathname: '/' } } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
const gradePerms = { view: true, create: true, edit: true, delete: false }
let staffOf: string | null = null
let attendancePage = false
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => gradePerms,
  usePermission: () => true,
  useAcadFlag: () => attendancePage,
}))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({
  useClassroomStaffWrite: () => (c: { teacherId: string; coTeacherIds: string[] }) => !!staffOf && (c.teacherId === staffOf || c.coTeacherIds.includes(staffOf)),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  recordGrade: (...a: unknown[]) => recordGrade(...a),
}))
let policyMode: string | undefined
vi.mock('../../../../hooks/useAttendance', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useAttendance')),
  useAttendancePolicy: () => ({ data: policyMode ? { effectiveMode: policyMode } : undefined }),
}))
vi.mock('../steps/TakeAttendanceStep', () => ({
  TakeAttendanceStep: ({ day, onBack, closed, leaveOf }: { day: string; onBack: () => void; closed?: boolean; leaveOf?: (id: string) => string | undefined }) => (
    <div>
      {leaveOf?.('away') && <p>{leaveOf('away')}</p>}
      <p>Attendance for {day}{closed ? ', read-only' : ''}</p>
      <button type="button" onClick={onBack}>Back to progress</button>
    </div>
  ),
}))
/** The day the leave was asked about, and who has some. */
const leaveRead = vi.hoisted(() => ({ day: '' }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({
  ...(await orig<object>()),
  useStudentLeaveToday: (_school: string, day: string) => {
    leaveRead.day = day
    return { loading: false, certain: true, by: new Map([['away', { state: 'approved' }]]) }
  },
}))
vi.mock('../steps/RecordMarksStep', () => ({
  RecordMarksStep: ({ assessment }: { assessment?: string }) => <p>Record marks step: {assessment ?? 'choose'}</p>,
}))
vi.mock('../steps/FinalizeStep', () => ({
  FinalizeStep: ({ termName, onRecordMarks }: { termName: string; onRecordMarks?: () => void }) => (
    <div>
      <p>Finalize step: {termName}</p>
      {onRecordMarks && <button type="button" onClick={onRecordMarks}>Record the blanks</button>}
    </div>
  ),
}))
vi.mock('../../people/StudentPanel', () => ({
  StudentPanel: ({ row }: { row: { name: string } }) => <aside aria-label={`Panel for ${row.name}`} />,
}))

const TODAY = '2026-11-17'
const DAYS = ['2026-11-16', TODAY]
let todayTaken = false
let final = false
let unjudged = false

vi.mock('../useProgressData', () => ({
  REGISTER_DAYS: 10,
  useProgressData: () => {
    const roster = [
      { studentId: 's1', studentName: 'Abby Kent', studentNumber: 'ARS-2026-00141', currentGradeLevel: 'ECD', enrolledAt: '2026-05-17' },
      { studentId: 's2', studentName: 'Ben Garner', studentNumber: 'ARS-2026-00174', currentGradeLevel: 'ECD', enrolledAt: '2026-05-17' },
      { studentId: 's3', studentName: 'Cole Garner', studentNumber: 'ARS-2026-00169', currentGradeLevel: 'ECD', enrolledAt: '2026-05-17' },
    ]
    const grades: ProgressGrade[] = [
      {
        studentId: 's1', numericGrade: 95, letterGrade: 'A+', isFinal: final, updatedAt: '2026-06-01',
        assignments: [
          { assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 20, earnedPoints: 19, dueDate: '2026-05-01' },
          { assignmentId: 'q2', assignmentName: 'Quiz 2', possiblePoints: 20, earnedPoints: 19, dueDate: '2026-05-10' },
        ],
      },
      {
        studentId: 's2', numericGrade: 10, letterGrade: 'E', isFinal: final, updatedAt: '2026-06-01',
        assignments: [{ assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 20, earnedPoints: 2, dueDate: '2026-05-01' }],
      },
      {
        studentId: 's3', numericGrade: 80, letterGrade: 'A', isFinal: final, updatedAt: '2026-06-01',
        assignments: [
          { assignmentId: 'q1', assignmentName: 'Quiz 1', possiblePoints: 20, earnedPoints: 16, dueDate: '2026-05-01' },
          { assignmentId: 'q2', assignmentName: 'Quiz 2', possiblePoints: 20, earnedPoints: 16, dueDate: '2026-05-10' },
        ],
      },
    ]
    const thresholds = { atRiskPct: 90, passMark: unjudged ? null : 35, minDays: 5 }
    const rows = buildPeopleRows({
      roster,
      trends: {
        s1: { rate: 100, series: [100], trend: 'stable', totalDays: 22, absentDays: 0 },
        s2: { rate: 80, series: [80], trend: 'declining', totalDays: 22, absentDays: 4 },
      },
      today: todayTaken ? [{ studentId: 's1', status: 'present' }] : [],
      grades: [],
      courseGrades: [],
      thresholds,
    })
    const columns = buildColumns(grades, new Set(['q2']))
    const markRows = buildMarkRows({ roster, grades, columns, passMark: thresholds.passMark })
    const records = { '2026-11-16': [{ studentId: 's1', status: 'present' }, { studentId: 's2', status: 'late' }], [TODAY]: todayTaken ? [{ studentId: 's1', status: 'present' }] : [] }
    return {
      today: TODAY,
      calendarSystem: 'gregorian',
      people: { rows, summary: summarizePeople(rows, todayTaken), thresholds, teachers: [], courseGrades: [], unjudged, isLoading: false },
      yearId: 'y1',
      hasYear: true,
      yearLoading: false,
      periods: [{ termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2026-12-31', sequence: 1, isCurrent: true, gradesDueDate: '2027-01-14' }],
      term: { termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2026-12-31', sequence: 1, isCurrent: true, gradesDueDate: '2027-01-14' },
      termId: 't1',
      columns,
      markRows,
      marks: summarizeMarks(markRows, columns),
      categories: [],
      gradable: [],
      policy: null,
      gradesLoading: false,
      registerDays: buildRegisterDays(DAYS, records, TODAY, 90),
      codes: registerCodes(roster.map((s) => s.studentId), DAYS, records),
      daysLoading: false,
      calendarMissing: false,
      rate30: 90,
      roster,
    }
  },
}))

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  courseId: 'c-ecd',
  courseName: 'ECD program',
  primaryTeacherId: 'staff-1',
  maxEnrollment: 30,
  currentEnrollment: 3,
} as SectionResponseDto

function renderTab(closed = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui = () => (
    <QueryClientProvider client={client}>
      <ProgressTab section={section} closed={closed} />
    </QueryClientProvider>
  )
  const view = render(ui())
  return { ...view, again: () => view.rerender(ui()) }
}

describe('ProgressTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    policyMode = undefined
    search = {}
    todayTaken = false
    final = false
    unjudged = false
    staffOf = null
    Object.assign(gradePerms, { create: true, edit: true })
    recordGrade.mockResolvedValue(undefined)
  })

  it('sends the attendance step to the Take attendance page where that page is on', () => {
    attendancePage = true
    search = { mode: 'attendance', date: '2026-11-17' }
    renderTab()
    expect(screen.getByTestId('to')).toHaveTextContent('/classrooms/$sectionId/attendance {"day":"2026-11-17"}')
    attendancePage = false
    search = {}
  })

  it('shows only the ribbon tiles with something to show, and filters on click', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    const ribbon = screen.getByRole('group', { name: 'Needs a look' })
    expect(within(ribbon).getByText('Not marked yet')).toBeInTheDocument()
    expect(within(ribbon).getByText('1 blank mark')).toBeInTheDocument()
    expect(within(ribbon).getByText('Below the 35% pass mark this term')).toBeInTheDocument()
    expect(within(ribbon).getByText('Under the 90% attendance line, at school, 30 days')).toBeInTheDocument()

    await user.click(within(ribbon).getByRole('button', { name: /blank mark/ }))
    again()
    expect(search).toMatchObject({ focus: 'blank' })
    expect(screen.getByText('Showing 1 of 3 · with a blank mark')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Open Ben Garner/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Open Abby Kent/ })).not.toBeInTheDocument()
  })

  it('one heading per section (L-18): the Progress heading on wide screens, none under the phone frame title', () => {
    const wide = renderTab()
    expect(screen.getByRole('heading', { level: 2, name: 'Progress' })).toBeInTheDocument()
    wide.unmount()
    const before = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      renderTab()
      expect(screen.queryByRole('heading', { level: 2, name: 'Progress' })).not.toBeInTheDocument()
    } finally {
      window.matchMedia = before
    }
  })

  it('shows the term, the marks card and the policy pass mark', () => {
    renderTab()
    expect(screen.getByRole('button', { name: /First term/, pressed: true })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Marks · First term' })).toBeInTheDocument()
    expect(screen.getByText('2 pass · 1 below the 35% pass mark')).toBeInTheDocument()
    expect(screen.getByText('5 of 6 · 1 blank')).toBeInTheDocument()
  })

  it('edits a mark in place: refuses one above the maximum, then saves by id', async () => {
    const user = userEvent.setup()
    renderTab()
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    await user.click(within(table).getByRole('button', { name: 'Ben Garner, Quiz 2: blank, not counted' }))
    const input = within(table).getByRole('textbox', { name: 'Mark for Ben Garner, Quiz 2, out of 20' })
    await user.type(input, '25{Enter}')
    expect(within(table).getByText('Higher than 20')).toBeInTheDocument()
    expect(recordGrade).not.toHaveBeenCalled()

    await user.clear(input)
    await user.type(input, '15{Enter}')
    await waitFor(() => expect(recordGrade).toHaveBeenCalledTimes(1))
    expect(recordGrade.mock.calls[0][0]).toMatchObject({
      studentId: 's2',
      termId: 't1',
      academicYearId: 'y1',
      teacherId: 'staff-1',
      assignment: { assignmentId: 'q2', assignmentName: 'Quiz 2', possiblePoints: 20, earnedPoints: 15 },
    })
  })

  it('opens the next mark at once and shows the last one while it saves', async () => {
    const user = userEvent.setup()
    recordGrade.mockReturnValue(new Promise(() => {}))
    renderTab()
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    await user.click(within(table).getByRole('button', { name: 'Ben Garner, Quiz 2: blank, not counted' }))
    await user.type(within(table).getByRole('textbox', { name: 'Mark for Ben Garner, Quiz 2, out of 20' }), '15{Enter}')
    expect(within(table).getByRole('textbox', { name: 'Mark for Cole Garner, Quiz 2, out of 20' })).toHaveValue('16')
    expect(within(table).getByRole('button', { name: 'Ben Garner, Quiz 2: 15 / 20' })).toHaveAttribute('aria-busy', 'true')
    expect(recordGrade).toHaveBeenCalledTimes(1)
  })

  it('reads only on a finalized term', () => {
    final = true
    renderTab()
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assessment' })).not.toBeInTheDocument()
    expect(screen.queryByText('1 blank mark')).not.toBeInTheDocument()
    expect(screen.getByText('Finalized')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    expect(within(table).queryAllByRole('button', { name: /, Quiz \d: / })).toHaveLength(0)
  })

  it('offers Unfinalize on a finalized term, and its confirm says what reopens', async () => {
    const user = userEvent.setup()
    final = true
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Unfinalize…' }))
    const dialog = await screen.findByRole('dialog', { name: 'Unfinalize First term?' })
    expect(dialog).toHaveTextContent('Reopens 3 finalized grades in')
  })

  it('puts the edit and delete menu on term assessments only, never on classwork or a finalized term', () => {
    const { unmount } = renderTab()
    expect(screen.getByRole('button', { name: 'Actions for Quiz 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Quiz 2' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Unfinalize…' })).not.toBeInTheDocument()
    unmount()
    final = true
    renderTab()
    expect(screen.queryByRole('button', { name: 'Actions for Quiz 1' })).not.toBeInTheDocument()
  })

  it('writes the weekday labels in the UI language, not the school locale', () => {
    broadcastSchoolChange(SCHOOL, 'active', { locale: 'ne-NP' } as never)
    try {
      renderTab()
      expect(screen.getAllByText('Mon').length).toBeGreaterThan(0)
      expect(screen.queryByText('सोम')).not.toBeInTheDocument()
    } finally {
      resetSchoolContext()
    }
  })

  it('does not show the register count as missing for a class that is not the daily register while the school takes attendance once a day', () => {
    policyMode = 'daily_presence'
    renderTab()
    expect(screen.getByText('This school takes attendance once a day, in the homeroom class.')).toBeInTheDocument()
    expect(screen.queryByText(/^Taken on \d+ of \d+/)).not.toBeInTheDocument()
  })

  it('keeps the register count for the class that keeps the daily register', () => {
    policyMode = 'daily_presence'
    ;(section as { keepsDailyRegister?: boolean }).keepsDailyRegister = true
    try {
      renderTab()
      expect(screen.getByText(/^Taken on \d+ of \d+/)).toBeInTheDocument()
      expect(screen.queryByText('This school takes attendance once a day, in the homeroom class.')).not.toBeInTheDocument()
    } finally {
      delete (section as { keepsDailyRegister?: boolean }).keepsDailyRegister
    }
  })

  it('switches to the Register lens with the last school days', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('radio', { name: 'Register' }))
    again()
    expect(search).toMatchObject({ lens: 'register' })
    const table = screen.getByRole('table', { name: /Attendance in this classroom/ })
    const ben = within(table).getByRole('row', { name: /Ben Garner/ })
    expect(within(ben).getByText('Tardy')).toBeInTheDocument()
    expect(within(ben).getByText(/^80%/)).toBeInTheDocument()
  })

  it('opens Record marks and Finalize as page steps', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getByRole('button', { name: 'Enter marks' }))
    again()
    expect(search).toMatchObject({ mode: 'marks' })
    expect(screen.getByText('Record marks step: choose')).toBeInTheDocument()
    search = { mode: 'marks', assessment: 'new' }
    again()
    expect(screen.getByText('Record marks step: new')).toBeInTheDocument()
    search = {}
    again()
    await user.click(screen.getByRole('button', { name: 'Finalize' }))
    again()
    expect(search).toMatchObject({ mode: 'finalize' })
    expect(screen.getByText('Finalize step: First term')).toBeInTheDocument()
  })

  it('opens Take attendance as a page step', async () => {
    const user = userEvent.setup()
    const { again } = renderTab()
    await user.click(screen.getAllByRole('button', { name: 'Take attendance' })[0])
    again()
    expect(search).toMatchObject({ mode: 'attendance' })
    expect(screen.getByText('Attendance for 2026-11-17')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to progress' }))
    expect(search.mode).toBeUndefined()
  })

  it('reads only for a closed classroom: no attendance, marks, assessment changes or finalizing', () => {
    renderTab(true)
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).not.toBeInTheDocument()
    expect(screen.queryByText('Not marked yet')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalize' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Quiz 1' })).not.toBeInTheDocument()
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    expect(within(table).queryAllByRole('button', { name: /, Quiz \d: / })).toHaveLength(0)
  })

  it('with grades:edit alone, marks read only: the server saves a mark on grades:create', () => {
    Object.assign(gradePerms, { create: false, edit: true })
    const { again } = renderTab()
    const editable = () => within(screen.getByRole('table', { name: /Marks for each student/ })).queryAllByRole('button', { name: /, Quiz \d: / })
    expect(editable()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assessment' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Actions for Quiz 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finalize' })).toBeInTheDocument()

    search = { mode: 'finalize' }
    again()
    expect(screen.getByText('Finalize step: First term')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record the blanks' })).not.toBeInTheDocument()
  })

  it('with grades:create, marks are entered in place and recorded, with no assessment menu or Finalize without grades:edit', async () => {
    Object.assign(gradePerms, { create: true, edit: false })
    const user = userEvent.setup()
    const { again } = renderTab()
    const table = screen.getByRole('table', { name: /Marks for each student/ })
    expect(screen.getByRole('button', { name: 'Enter marks' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Actions for Quiz 1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalize' })).not.toBeInTheDocument()
    await user.click(within(table).getByRole('button', { name: 'Ben Garner, Quiz 2: blank, not counted' }))
    await user.type(within(table).getByRole('textbox', { name: 'Mark for Ben Garner, Quiz 2, out of 20' }), '15{Enter}')
    await waitFor(() => expect(recordGrade).toHaveBeenCalledTimes(1))

    Object.assign(gradePerms, { create: true, edit: true })
    search = { mode: 'finalize' }
    again()
    await user.click(screen.getByRole('button', { name: 'Record the blanks' }))
    again()
    expect(search).toMatchObject({ mode: 'marks' })
  })

  it('without the grades permission, staff on this classroom record and edit marks while staff writes are on', () => {
    Object.assign(gradePerms, { create: false, edit: false })
    const { again } = renderTab()
    const editable = () => within(screen.getByRole('table', { name: /Marks for each student/ })).queryAllByRole('button', { name: /, Quiz \d: / })
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()
    expect(editable()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Actions for Quiz 1' })).not.toBeInTheDocument()

    staffOf = 'someone-else'
    again()
    expect(screen.queryByRole('button', { name: 'Enter marks' })).not.toBeInTheDocument()

    staffOf = 'staff-1'
    again()
    expect(screen.getByRole('button', { name: 'Enter marks' })).toBeInTheDocument()
    expect(editable().length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Actions for Quiz 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalize' })).not.toBeInTheDocument()
  })

  it('a pre-primary classroom shows "Not judged" instead of letters and pass or fail', () => {
    const { again } = renderTab()
    const table = () => screen.getByRole('table', { name: /Marks for each student/ })
    expect(within(table()).getByText('A+')).toBeInTheDocument()
    expect(within(table()).queryByText('Not judged')).not.toBeInTheDocument()

    unjudged = true
    again()
    expect(within(table()).queryByText('A+')).not.toBeInTheDocument()
    expect(within(table()).getAllByText('Not judged')).toHaveLength(3)
    expect(screen.queryByText(/below the 35% pass mark/)).not.toBeInTheDocument()
    expect(screen.getByText("Pre-primary isn't judged: marks show without letters, pass or fail.")).toBeInTheDocument()
  })

  it('hands the attendance step the leave for the day being marked', () => {
    search = { mode: 'attendance' }
    renderTab()
    expect(leaveRead.day).toBe('2026-11-17')
    expect(screen.getByText('Leave approved')).toBeInTheDocument()
  })

  it('opens a closed classroom’s day read-only, and never the marks or finalize steps', () => {
    search = { mode: 'attendance' }
    const { again } = renderTab(true)
    expect(screen.getByText('Attendance for 2026-11-17, read-only')).toBeInTheDocument()
    search = { mode: 'marks' }
    again()
    expect(screen.queryByText(/Record marks step/)).not.toBeInTheDocument()
    search = { mode: 'finalize' }
    again()
    expect(screen.queryByText(/Finalize step/)).not.toBeInTheDocument()
  })
})
