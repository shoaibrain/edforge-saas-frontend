/// <reference types="@testing-library/jest-dom" />
/**
 * Classes (design v2 `classes/list`): what each role sees. Leaders get the
 * table with the facts line, grade heads and the four presets, and only the
 * admin and the principal get Add a section; the counselor gets no attendance
 * and Export only; a teacher gets a card per class, with Take attendance on a
 * class that isn't marked. Search keeps the counts and says when nothing
 * matches.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { PhoneClasses, PhoneClassRow } from '../../classrooms/usePhoneClasses'
import type { GradeSection } from '../../../../lib/grade-sections'

const SCHOOL = 'school-1'
const who = vi.hoisted(() => ({ role: 'Principal', lead: true, admin: false }))
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const actions = vi.hoisted(() => ({ value: null as unknown }))
const navigate = vi.hoisted(() => vi.fn())
const scoring = vi.hoisted(() => ({ value: [] as object[] }))
const mismatch = vi.hoisted(() => ({ grade: '10' }))
const flags = vi.hoisted(() => ({ on: true }))
const writes = vi.hoisted(() => ({ move: vi.fn(), grade: vi.fn() }))
const sectionApi = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }))
const registers = vi.hoisted(() => ({ due: true }))
vi.mock('../../../../hooks/useAttendanceDue', () => ({ useAttendanceDue: () => ({ due: registers.due, isLoading: false, isError: false }) }))

vi.mock('../../../../services/academics.service', async (orig) => ({ ...(await orig<object>()), getSection: sectionApi.get, updateSection: sectionApi.update }))
vi.mock('../../../../hooks/useStaff', async (orig) => ({
  ...(await orig<object>()),
  useSchoolStaff: () => ({ data: undefined, isLoading: false, isError: false }),
  flattenStaffData: () => [
    { staffId: 't-new', firstName: 'Nina', lastSurname: 'Park' },
    { staffId: 't-claire', firstName: 'Claire', lastSurname: 'Greene' },
  ],
  getStaffDisplayName: (s: { firstName: string; lastSurname: string }) => `${s.firstName} ${s.lastSurname}`,
}))
vi.mock('../../../../services/class-fix.service', () => ({ moveStudentToClass: writes.move, correctStudentGrade: writes.grade }))

const remindMutate = vi.fn()
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ buildLocation: ({ params }: { params: { sectionId: string } }) => ({ publicHref: `/academics/classrooms/${params.sectionId}` }) }),
  useSearch: () => search.value,
  Link: ({ children, to, params, className }: { children: ReactNode; to: string; params?: Record<string, string>; className?: string }) => (
    <a className={className} href={Object.entries(params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), to)}>
      {children}
    </a>
  ),
}))
vi.mock('../useScoresDue', async (orig) => ({ ...(await orig<object>()), useScoring: () => scoring.value }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: () => true,
    useIsSchoolLead: () => who.lead,
    useIsTenantAdmin: () => who.admin,
    useAcadFlag: () => flags.on,
    ABACContext: createContext({
      get user() {
        return { id: 'u1', assignments: { [SCHOOL]: who.role }, schoolRoles: { [SCHOOL]: [who.role] } }
      },
    }),
  }
})
vi.mock('@edforge/ui', async (orig) => ({
  ...(await orig<object>()),
  usePageActions: (a: unknown) => {
    actions.value = a
  },
}))

const row = (id: string, grade: string, identifier: string, o: Partial<PhoneClassRow> = {}): PhoneClassRow => ({
  id,
  title: `Homeroom ${grade} ${identifier}`,
  subject: 'Homeroom',
  identifier,
  grade,
  grades: [grade],
  teacher: '',
  teacherId: '',
  students: 24,
  recorded: 24,
  meetsToday: true,
  due: true,
  register: true,
  mine: false,
  room: `Room 2${grade}`,
  capacity: 26,
  meetings: [],
  days: [],
  ...o,
})
const sec = (r: PhoneClassRow, o: Partial<GradeSection> = {}): GradeSection => ({
  key: `${r.grade}|${r.identifier}`,
  grade: r.grade,
  letter: r.identifier,
  openId: r.id,
  classTeacher: r.teacher || null,
  classTeacherId: r.teacherId || null,
  teachers: [],
  classroomIds: [r.id],
  students: r.students,
  recorded: r.recorded,
  present: 22,
  meetsToday: true,
  due: true,
  today: 'taken',
  ...o,
})
const ROWS = [
  row('k', 'K', 'A', { teacher: 'Ana Ruiz', teacherId: 't-ana', students: 18 }),
  row('g1', '1', 'A', { teacher: 'Ben Lee', teacherId: 't-ben', students: 20 }),
  row('g2', '2', 'A', { teacher: 'Cara Diaz', teacherId: 't-cara', students: 21 }),
  row('8a', '8', 'A', { teacher: 'Dan Fox', teacherId: 't-dan' }),
  row('8b', '8', 'B', { teacher: 'Claire Greene', teacherId: 't-claire', mine: true }),
  row('9b', '9', 'B', { teacher: 'Bella Rivera', teacherId: 't-bella', recorded: 0, students: 25 }),
  row('9a', '9', 'A', { students: 24 }),
  row('9b-math', '9', 'B', { register: false, subject: 'Math', title: 'Math 9 B', teacher: 'Claire Greene', teacherId: 't-claire', mine: true, room: 'Room 206' }),
]
const SECTIONS: GradeSection[] = [
  sec(ROWS[0]!),
  sec(ROWS[1]!),
  sec(ROWS[2]!),
  sec(ROWS[3]!),
  sec(ROWS[4]!),
  sec(ROWS[5]!, { today: 'notTaken', recorded: 0, present: undefined, classroomIds: ['9b', '9b-math'] }),
  sec(ROWS[6]!),
]
const data: PhoneClasses = {
  schoolId: SCHOOL,
  yearId: 'y1',
  yearLabel: '2026–27',
  today: '2027-02-10',
  weekday: 3,
  timeZone: 'America/Denver',
  rows: ROWS,
  sections: SECTIONS,
  grades: ['K', '1', '2', '8', '9'],
  dayKnown: true,
  schoolDay: true,
  byGrade: undefined,
  staffId: 't-claire',
  staffLoading: false,
  loading: false,
  error: false,
  forbidden: false,
  retry: () => undefined,
  yearsLoading: false,
  hasYear: true,
  dayReadAt: Date.UTC(2027, 1, 10, 17, 20),
}

vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../classrooms/usePhoneClasses', () => ({ usePhoneClasses: () => data }))
vi.mock('../../../../hooks/useSchool', () => ({ useGradingPeriods: () => ({ data: [{ gradingPeriodId: 'w', name: 'Winter term', beginDate: '2027-01-04', endDate: '2027-03-19' }] }) }))
vi.mock('../../../../hooks/useSectionRules', () => ({
  sectionRuleKeys: { all: ['sectionRules'] },
  useSectionGradeMismatches: (schoolId: string) => ({
    data: schoolId
      ? { sections: [{ sectionId: '9b-math', sectionName: 'Math 9 B', courseId: 'm9', academicYearId: 'y1', courseGrades: ['9'], students: [{ studentId: 'st-abby', studentName: 'Abigail Snyder', studentNumber: '2025-2891', gradeLevel: mismatch.grade }] }] }
      : undefined,
  }),
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['MON', 'TUE', 'WED', 'THU', 'FRI'], hours: null, isLoading: false }), useWeekend: () => ({ weekend: [0, 6], isLoading: false }) }))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolClassPeriods: () => ({ data: { items: [] } }),
}))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeature: (key: string) => key === 'acadAttendanceNudge' }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), useRemindAttendance: () => ({ mutate: remindMutate }) }))
// Which classrooms the server says have had classwork this term; one left out is unknown.
const classwork: Record<string, boolean> = {}
vi.mock('../../../../hooks/useSections', () => ({
  sectionKeys: { all: ['sections'] },
  useDownloadRosterPdf: () => ({ mutateAsync: vi.fn() }),
  useSectionsSummary: (_q: unknown, enabled: boolean) => ({
    data: enabled ? { items: Object.entries(classwork).map(([sectionId, hasAnyThisTerm]) => ({ sectionId, courseName: sectionId.endsWith('-math') ? 'Math' : 'Art', classwork: { hasAnyThisTerm } })) } : undefined,
  }),
}))

import { ClassesPage } from '../ClassesPage'

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClassesPage />
    </QueryClientProvider>,
  )
}

describe('Classes', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    scoring.value = []
    Object.assign(who, { role: 'Principal', lead: true, admin: false })
    search.value = {}
    actions.value = null
    mismatch.grade = '10'
    flags.on = true
    // Fewer than the rosters add up to: a student sits in a class for each subject.
    Object.assign(data, { enrolled: 36, byGrade: { K: { total: 6 }, '1': { total: 7 }, '2': { total: 5 }, '9': { total: 12 }, '10': { total: 6 } } })
    for (const id of Object.keys(classwork)) delete classwork[id]
  })

  it('gives a leader the facts line, the grade heads and the four presets', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Classes' })).toBeInTheDocument()
    expect(screen.getByText('Winter term')).toBeInTheDocument()
    const facts = screen.getByText(/not marked today/).closest('p')!
    expect(facts).toHaveTextContent('5 grades · 7 classes · 36 students · 1 not marked today')
    expect(screen.getByText('Kindergarten to Grade 2')).toBeInTheDocument()
    expect(screen.getByText('3 classes · 18 students')).toBeInTheDocument()
    expect(screen.getByText('2 sections · 12 students · 1 not marked')).toBeInTheDocument()
    for (const name of [/^All/, /^Attendance in/, /^Not marked/, /^To fix/]) expect(screen.getAllByRole('button', { name }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('No homeroom teacher').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Remind Bella Rivera about Grade 9 B' })).toBeInTheDocument()
  })

  it('adds up rosters only where every class keeps a daily register, else says no count', () => {
    Object.assign(data, { enrolled: undefined, byGrade: undefined })
    renderPage()
    expect(screen.getByText(/not marked today/).closest('p')).toHaveTextContent('5 grades · 7 classes · 156 students · 1 not marked today')
  })

  it('Remind sends one nudge, then the row says when the teacher was reminded', async () => {
    remindMutate.mockImplementation((body: { sectionIds: string[] }, o: { onSuccess: (r: unknown) => void }) =>
      o.onSuccess({ results: body.sectionIds.map((sectionId) => ({ sectionId, status: 'queued' })) }),
    )
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Remind Bella Rivera about Grade 9 B' }))
    expect(remindMutate).toHaveBeenCalledWith(expect.objectContaining({ sectionIds: [expect.any(String)] }), expect.anything())
    expect(await screen.findByText(/^Reminded /)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remind Bella Rivera about Grade 9 B' })).toBeNull()
  })

  it('offers Open class on an unmarked class, before Remind', () => {
    search.value = { sel: '9b' }
    renderPage()
    const sheet = screen.getByRole('complementary', { name: 'Quick look' })
    const names = within(sheet).getAllByRole('button').map((b) => b.textContent)
    expect(names.indexOf('Open class')).toBeGreaterThan(-1)
    expect(names.indexOf('Open class')).toBeLessThan(names.indexOf('Remind Bella'))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Open class' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: '9b' } })
  })

  it('gives the principal Add a section, and the vice-principal none', () => {
    renderPage()
    expect(actions.value).toEqual([expect.objectContaining({ label: 'Add a section' })])
    Object.assign(who, { role: 'VicePrincipal' })
    actions.value = null
    renderPage()
    expect(actions.value).toBeNull()
  })

  it('opens the one-save page from Add a section when its switch is on and a class can be copied', () => {
    renderPage()
    ;(actions.value as { onPress: () => void }[])[0]!.onPress()
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/create', search: { add: 'section' } })
  })

  it('lists every class holding a classroom with no classwork, and says both numbers', () => {
    Object.assign(classwork, { k: false, g1: true, '9b': true, '9b-math': false })
    search.value = { today: 'nowork' }
    renderPage()
    expect(screen.getAllByRole('button', { name: /No classwork yet\s*2/ }).length).toBeGreaterThan(0)
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === '2 classrooms have no classwork this term · in 2 classes')).toBeInTheDocument()
    expect(screen.getByText('Classwork this term')).toBeInTheDocument()
    expect(screen.getByText('None in Math')).toBeInTheDocument()
    expect(screen.getByText('Ana Ruiz')).toBeInTheDocument()
    expect(screen.getByText('Bella Rivera')).toBeInTheDocument()
    expect(screen.queryByText('Ben Lee')).not.toBeInTheDocument()
  })

  it('leaves No classwork yet out when no class is without it', () => {
    Object.assign(classwork, { k: true })
    renderPage()
    expect(screen.queryByRole('button', { name: /No classwork yet/ })).not.toBeInTheDocument()
  })

  it('shows under To fix who is enrolled in another grade', () => {
    search.value = { today: 'tofix' }
    renderPage()
    expect(screen.getByText('Abigail Snyder is enrolled in Grade 10')).toBeInTheDocument()
    expect(screen.queryByText('Kindergarten to Grade 2')).not.toBeInTheDocument()
  })

  it('says a class owes no attendance today, without counting it as not marked', () => {
    const k = data.sections[0]!
    const before = k.today
    k.today = null
    try {
      renderPage()
      expect(screen.getByText('No attendance today')).toBeInTheDocument()
    } finally {
      k.today = before
    }
  })

  it('says when nothing matches a search, and keeps the counts', () => {
    search.value = { q: 'Hendricks' }
    renderPage()
    expect(screen.getByText('No class or teacher matches “Hendricks”.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Clear search' }).length).toBeGreaterThan(0)
  })

  it('calls no class unmarked before the first period has ended', () => {
    registers.due = false
    try {
      renderPage()
      expect(screen.queryByText(/not marked/i)).not.toBeInTheDocument()
    } finally {
      registers.due = true
    }
  })

  it('gives the counselor no attendance', () => {
    Object.assign(who, { role: 'Counselor', lead: false })
    renderPage()
    expect(screen.queryByText(/not marked today/)).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Attendance today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^To fix/ })).not.toBeInTheDocument()
    expect(actions.value).toBeNull()
  })

  it('tells a teacher which of their own classes still lacks scores, and opens that paper', () => {
    Object.assign(who, { role: 'Teacher', lead: false })
    const sheet = (sectionId: string, entered: number) => ({ examCourseId: 'paper-1', sectionId, part: 'theory', state: 'entering', allowed: ['edit'], progress: { students: 19, entered, notTaking: 1, missing: 18 - entered } })
    // 9 B Math is this teacher's; 8 A is somebody else's.
    scoring.value = [{ examId: 'e1', examName: 'Unit test 2', items: [sheet('8a', 3), sheet('9b-math', 12)] }]
    renderPage()
    expect(screen.getByText('12 of 18')).toBeInTheDocument()
    expect(screen.queryByText('3 of 18')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Enter scores' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId/marks', params: { sectionId: '9b-math' }, search: { exam: 'e1' } })
  })

  it('keeps a teacher a way to Exams and Grading policies, which no place of theirs holds', () => {
    Object.assign(who, { role: 'Teacher', lead: false })
    renderPage()
    expect(screen.getByRole('link', { name: 'Exams' })).toHaveAttribute('href', '/exams')
    expect(screen.queryByRole('link', { name: 'Gradebook' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Grading policies' })).toBeInTheDocument()
  })

  it('gives the principal neither link, since Academics has Exams and Settings has the policies', () => {
    renderPage()
    expect(screen.queryByRole('link', { name: 'Exams' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Grading policies' })).toBeNull()
  })

  it('lets the vice-principal read the grading policies from here', () => {
    Object.assign(who, { role: 'VicePrincipal' })
    renderPage()
    expect(screen.getByRole('link', { name: 'Grading policies' })).toBeInTheDocument()
  })

  it("gives a teacher a card per class, with Take attendance where the roll isn't in", () => {
    Object.assign(who, { role: 'Teacher', lead: false })
    renderPage()
    expect(screen.getByRole('heading', { name: 'Your classes' })).toBeInTheDocument()
    expect(screen.getByText('Homeroom teacher of 8 B · 2 classes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Take attendance/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId/attendance', params: { sectionId: '9b-math' } })
    const own = screen.getByRole('link', { name: /Your class/ }).closest('article')!
    expect(within(own).getByText('22 of 24 present today')).toBeInTheDocument()
  })

  it('keeps Take attendance on a class with no timetable and no register when its roll is due', () => {
    Object.assign(who, { role: 'Teacher', lead: false })
    const whole = data.rows
    Object.assign(data, { rows: whole.map((r) => (r.id === '9b-math' ? { ...r, meetsToday: false, due: true } : r)) })
    try {
      renderPage()
      expect(screen.getByRole('button', { name: /Take attendance/ })).toBeInTheDocument()
    } finally {
      Object.assign(data, { rows: whole })
    }
  })

  it('names the section and claims no homeroom from a teacher list of their own classrooms only', () => {
    Object.assign(who, { role: 'Teacher', lead: false })
    const whole = { rows: data.rows, sections: data.sections }
    const math = ROWS.find((r) => r.id === '9b-math')!
    Object.assign(data, { rows: [math], sections: [sec(math, { letter: 'B', classTeacher: 'Claire Greene', classTeacherId: 't-claire' })] })
    try {
      renderPage()
      const card = screen.getByRole('link', { name: /Math/ }).closest('article')!
      expect(within(card).getByText('9 B')).toBeInTheDocument()
      expect(screen.queryByText(/Your class$/)).not.toBeInTheDocument()
      expect(screen.queryByText(/Homeroom teacher of/)).not.toBeInTheDocument()
    } finally {
      Object.assign(data, whole)
    }
  })

  describe('To fix, the two answers', () => {
    beforeEach(() => {
      search.value = { today: 'tofix', sel: '9b' }
      mismatch.grade = '8'
    })
    const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

    it('moves the student to the picked class in one write and says when courses start', async () => {
      writes.move.mockResolvedValue({ effectiveDate: '2027-02-11' })
      renderPage()
      open('Move to a Grade 8 class')
      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('Move Abigail Snyder to a Grade 8 class?')
      expect(dialog).toHaveTextContent("Abigail Snyder's Grade 9 courses end and the new class's Grade 8 courses start on the next school day.")
      expect(within(dialog).getByRole('radio', { name: /Grade 8 A/ })).toBeChecked()
      fireEvent.click(within(dialog).getByRole('radio', { name: /Grade 8 B/ }))
      fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Grade 8 B' }))
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Abigail Snyder is in Grade 8 B now\. Courses start .*11.*\.$/)))
      expect(writes.move).toHaveBeenCalledTimes(1)
      expect(writes.move).toHaveBeenCalledWith(SCHOOL, 'st-abby', { academicYearId: 'y1', fromSectionId: '9b', toSectionId: '8b', requestId: expect.any(String) })
    })

    it('asks again with the same id after a lost answer, so it is never done twice', async () => {
      writes.grade.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue(undefined)
      renderPage()
      open('Change enrollment to Grade 9')
      const dialog = await screen.findByRole('alertdialog')
      const confirm = () => fireEvent.click(within(dialog).getByRole('button', { name: 'Change to Grade 9' }))
      confirm()
      expect(await within(dialog).findByRole('alert')).toHaveTextContent("Couldn't confirm that. Try again; it won't be done twice.")
      confirm()
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Abigail Snyder is enrolled in Grade 9 now'))
      const [first, second] = writes.grade.mock.calls
      expect(first![2]).toEqual({ academicYearId: 'y1', gradeLevel: '9', expectedGradeLevel: '8', requestId: expect.any(String) })
      expect(second![2].requestId).toBe(first![2].requestId)
    })

    it('says why the server refused, and that nothing changed', async () => {
      writes.move.mockRejectedValue({ response: { status: 409, data: { code: 'SECTION_AT_CAPACITY', message: 'full' } } })
      renderPage()
      open('Move to a Grade 8 class')
      const dialog = await screen.findByRole('alertdialog')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Move to Grade 8 A' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Grade 8 A is full. Nothing changed.')
      expect(toast.success).not.toHaveBeenCalled()
    })

    it('offers no move when the enrolled grade has no class', () => {
      mismatch.grade = '10'
      renderPage()
      expect(screen.getByRole('button', { name: 'Change enrollment to Grade 9' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Move to a/ })).not.toBeInTheDocument()
    })

    it('offers neither answer while the switch is off', () => {
      flags.on = false
      renderPage()
      expect(screen.getByText('Grade mismatch')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^(Move to a|Change enrollment)/ })).not.toBeInTheDocument()
    })
  })

  describe('Choose a homeroom teacher', () => {
    async function choose(classCode: string, teacher: string) {
      sectionApi.get.mockResolvedValue({ version: 4 })
      sectionApi.update.mockResolvedValue({})
      search.value = { sel: classCode }
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Choose a homeroom teacher' }))
      const dialog = await screen.findByRole('alertdialog')
      fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: teacher } })
      return dialog
    }

    it('saves the teacher on the register classroom without leaving the list', async () => {
      const dialog = await choose('9a', 't-new')
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(sectionApi.update).toHaveBeenCalledWith('9a', SCHOOL, { primaryTeacherId: 't-new', expectedVersion: 4 }))
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Nina Park is now the homeroom teacher of Grade 9 A.'))
      expect(navigate).not.toHaveBeenCalledWith(expect.objectContaining({ to: '/classrooms/$sectionId/edit' }))
    })

    it('makes the chosen teacher’s own classroom the register where the class has none', async () => {
      const before = ROWS[6]!.register
      ROWS[6]!.register = false
      try {
        const dialog = await choose('9a', 't-new')
        expect(within(dialog).getByRole('status')).toHaveTextContent('Nina Park will also teach Homeroom in this class.')
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
        await waitFor(() => expect(sectionApi.update).toHaveBeenCalledWith('9a', SCHOOL, { primaryTeacherId: 't-new', keepsDailyRegister: true, expectedVersion: 4 }))
      } finally {
        ROWS[6]!.register = before
      }
    })

    it('keeps the question open and says why when the server refuses', async () => {
      const dialog = await choose('9a', 't-new')
      sectionApi.update.mockRejectedValue({ response: { status: 409, data: { message: 'Nina Park already teaches then' } } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nina Park already teaches then')
      expect(toast.success).not.toHaveBeenCalled()
    })
  })

  describe('Open class, on every class card', () => {
    const buttons = () => within(screen.getByRole('complementary', { name: 'Quick look' })).getAllByRole('button').map((b) => b.textContent)
    const opens = (sectionId: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'Open class' }))
      expect(navigate).toHaveBeenLastCalledWith({ to: '/classrooms/$sectionId', params: { sectionId } })
    }

    it('comes before Choose a homeroom teacher on a class without one', () => {
      search.value = { sel: '9a' }
      renderPage()
      expect(buttons().slice(-2)).toEqual(['Open class', 'Choose a homeroom teacher'])
      opens('9a')
    })

    it('comes before Remind on a class not marked yet, and stays once the teacher is reminded', async () => {
      remindMutate.mockImplementation((body: { sectionIds: string[] }, o: { onSuccess: (r: unknown) => void }) =>
        o.onSuccess({ results: body.sectionIds.map((sectionId) => ({ sectionId, status: 'queued' })) }),
      )
      search.value = { sel: '9b' }
      renderPage()
      expect(buttons().slice(-2)).toEqual(['Open class', 'Remind Bella'])
      fireEvent.click(screen.getByRole('button', { name: 'Remind Bella' }))
      expect(await screen.findByRole('button', { name: /^Reminded at/ })).toBeDisabled()
      opens('9b')
    })

    it('stands alone on a class with its attendance in', () => {
      search.value = { sel: '8a' }
      renderPage()
      expect(buttons().at(-1)).toBe('Open class')
      opens('8a')
    })

    it('is on a class under To fix beside the two answers', () => {
      search.value = { today: 'tofix', sel: '9b' }
      renderPage()
      expect(screen.getByText('Grade mismatch')).toBeInTheDocument()
      opens('9b')
    })
  })

  describe('on a phone', () => {
    const before = window.matchMedia
    beforeEach(() => {
      window.matchMedia = vi.fn((query: string) => ({
        matches: query.includes('max-width: 767px'),
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })) as unknown as typeof window.matchMedia
    })
    afterEach(() => {
      window.matchMedia = before
    })

    it('opens the class from its row', () => {
      renderPage()
      fireEvent.click(screen.getByRole('link', { name: /Grade 9 A/ }))
      expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: '9a' } })
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('under To fix, gives a class without a homeroom teacher one', async () => {
      sectionApi.get.mockResolvedValue({ version: 4 })
      sectionApi.update.mockResolvedValue({})
      search.value = { today: 'tofix' }
      renderPage()
      fireEvent.click(screen.getByRole('link', { name: /Grade 9 A/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Grade 9 A' })
      expect(navigate).not.toHaveBeenCalled()
      fireEvent.click(within(sheet).getByRole('button', { name: 'Choose a homeroom teacher' }))
      const question = await screen.findByRole('alertdialog')
      fireEvent.change(within(question).getByRole('combobox'), { target: { value: 't-new' } })
      fireEvent.click(within(question).getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(sectionApi.update).toHaveBeenCalledWith('9a', SCHOOL, { primaryTeacherId: 't-new', expectedVersion: 4 }))
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Nina Park is now the homeroom teacher of Grade 9 A.'))
    })

    it('under To fix, the sheet still opens the class', async () => {
      search.value = { today: 'tofix' }
      renderPage()
      fireEvent.click(screen.getByRole('link', { name: /Grade 9 A/ }))
      fireEvent.click(within(await screen.findByRole('dialog', { name: 'Grade 9 A' })).getByRole('button', { name: 'Open class' }))
      expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/classrooms/$sectionId', params: { sectionId: '9a' } }))
    })

    it('under To fix, asks the two answers to a grade mismatch', async () => {
      search.value = { today: 'tofix' }
      mismatch.grade = '8'
      renderPage()
      fireEvent.click(screen.getByRole('link', { name: /Grade 9 B/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Grade 9 B' })
      fireEvent.click(within(sheet).getByRole('button', { name: 'Move to a Grade 8 class' }))
      expect(await screen.findByRole('alertdialog')).toHaveTextContent('Move Abigail Snyder to a Grade 8 class?')
    })

    it('under To fix, offers no homeroom teacher to someone who may not change the class', async () => {
      Object.assign(who, { role: 'VicePrincipal' })
      search.value = { today: 'tofix' }
      renderPage()
      fireEvent.click(screen.getByRole('link', { name: /Grade 9 A/ }))
      const sheet = await screen.findByRole('dialog', { name: 'Grade 9 A' })
      expect(within(sheet).getByRole('button', { name: 'Open class' })).toBeInTheDocument()
      expect(within(sheet).queryByRole('button', { name: 'Choose a homeroom teacher' })).toBeNull()
    })
  })
})
