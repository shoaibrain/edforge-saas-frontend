/// <reference types="@testing-library/jest-dom" />
/**
 * A teacher's Students on an upright phone (board A6): a section per class
 * they teach, their class-teacher section first and its subject classes left
 * out; students in roll order with initials and "Absent today" from today's
 * marks, read only for the classes marked today. Class and Status filter the
 * rows with a live count; someone who teaches nothing sees the school's list.
 *
 * The person teaches Class 7 B (they keep its register) and Science in 7 B,
 * and Maths in 8 A, whose class teacher is someone else. 7 B is marked today.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import type { PhoneClassRow, PhoneClasses } from '../../classrooms/usePhoneClasses'
import type { GradeSection } from '../../../../lib/grade-sections'
import { TeacherStudents } from '../phone/TeacherStudents'

const navigate = vi.fn()
let search: Record<string, unknown> = {}
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({ buildLocation: (o: { params?: { studentId?: string } }) => ({ publicHref: `/academics/students/${o.params?.studentId}` }) }),
}))

const api = vi.hoisted(() => ({ roster: vi.fn(), marks: vi.fn() }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getSectionRoster: (id: string, school: string) => api.roster(id, school),
  getSectionAttendanceByDate: (id: string, school: string, date: string) => api.marks(id, school, date),
}))

const row = (id: string, grade: string, subject: string, over: Partial<PhoneClassRow> = {}): PhoneClassRow => ({
  id,
  title: `${subject} ${grade}`,
  subject,
  identifier: '',
  grade,
  teacher: 'Teacher Me',
  teacherId: 'staff-me',
  students: 30,
  recorded: 0,
  meetsToday: true,
  due: true,
  register: false,
  mine: true,
  room: null,
  meetings: [],
  days: [],
  ...over,
})
const section = (key: string, classroomIds: string[], classTeacherId: string | null): GradeSection => {
  const [grade = '', letter = ''] = key.split('|')
  return { key, grade, letter, openId: classroomIds[0]!, classTeacher: null, classTeacherId, teachers: [], classroomIds, students: 30, recorded: 0, meetsToday: true, due: true, today: 'notTaken' }
}
const TAUGHT: PhoneClasses = {
  schoolId: 'school-1',
  yearId: 'y1',
  yearLabel: '2026',
  today: '2026-12-01',
  weekday: 2,
  timeZone: 'Asia/Kathmandu',
  rows: [
    row('sci-7b', '7', 'Science'),
    row('reg-7b', '7', 'Class 7', { register: true, recorded: 3 }),
    row('maths-8a', '8', 'Maths'),
    row('eng-8a', '8', 'English', { mine: false, teacherId: 'staff-2' }),
    row('reg-6a', '6', 'Class 6', { mine: false, teacherId: 'staff-3', register: true, recorded: 20 }),
  ],
  sections: [section('6|A', ['reg-6a'], 'staff-3'), section('7|B', ['reg-7b', 'sci-7b'], 'staff-me'), section('8|A', ['maths-8a', 'eng-8a'], null)],
  grades: ['6', '7', '8'],
  dayKnown: true,
  schoolDay: true,
  byGrade: undefined,
  staffId: 'staff-me',
  staffLoading: false,
  loading: false,
  error: false,
  forbidden: false,
  retry: () => {},
  yearsLoading: false,
  hasYear: true,
}
const classes = vi.hoisted(() => ({ current: undefined as unknown }))
vi.mock('../../classrooms/usePhoneClasses', () => ({ usePhoneClasses: () => classes.current }))

const student = (studentId: string, studentName: string, rollNumber?: string) => ({ studentId, studentName, rollNumber, sectionId: 'x', enrolledAt: '2026-04-01' })
const ROSTERS: Record<string, unknown[]> = {
  'reg-7b': [student('s3', 'Student Three', '3'), student('s1', 'Student One', '1'), student('s2', 'Student Two', '2')],
  'maths-8a': [student('s4', 'Student Four', '1')],
}

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TeacherStudents fallback={<p>The school list</p>} />
    </QueryClientProvider>,
  )

describe('A teacher’s Students on an upright phone (A6)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
    classes.current = TAUGHT
    api.roster.mockImplementation(async (id: string) => ({ sectionId: id, students: ROSTERS[id] ?? [], totalCount: (ROSTERS[id] ?? []).length }))
    api.marks.mockResolvedValue({ items: [{ studentId: 's2', status: 'absent' }, { studentId: 's1', status: 'present' }], hasMore: false })
  })
  afterEach(() => resetViewport())

  it('lists a section per class they teach, the class-teacher section first, students in roll order', async () => {
    show()
    const own = await screen.findByRole('region', { name: 'Class 7 B · you are the class teacher' })
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Class 7 B · you are the class teacher', 'Class 8 A · Maths'])
    const names = within(own).getAllByRole('link').map((l) => within(l).getByText(/^Student /).textContent)
    expect(names).toEqual(['Student One', 'Student Two', 'Student Three'])
    const two = within(own).getByRole('link', { name: /Student Two/ })
    expect(two).toHaveTextContent('Roll 2')
    expect(two).toHaveTextContent('Absent today')
    expect(two).toHaveAttribute('href', '/academics/students/s2')
    expect(within(own).getByRole('link', { name: /Student One/ })).not.toHaveTextContent('Absent today')
    // The Science class of 7 B lists the same students: it is not read or shown again.
    expect(api.roster.mock.calls.map((c) => c[0])).toEqual(['reg-7b', 'maths-8a'])
    // Today's marks only for the class the overview says is marked.
    expect(api.marks).toHaveBeenCalledTimes(1)
    expect(api.marks).toHaveBeenCalledWith('reg-7b', 'school-1', '2026-12-01')
    expect(screen.queryByText(/Class 6/)).not.toBeInTheDocument()
  })

  it('filters by Class and Absent today, counting the rows the list then shows', async () => {
    const user = userEvent.setup()
    show()
    await screen.findByRole('region', { name: 'Class 8 A · Maths' })
    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Class' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual([
      'Class 7 B · you are the class teacher',
      'Class 8 A · Maths',
    ])
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Absent today' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
  })

  it('applies a Class filter from the link, and one from the school’s list narrows nothing', async () => {
    search = { filters: 'class:maths-8a' }
    const { unmount } = show()
    expect(await screen.findByRole('region', { name: 'Class 8 A · Maths' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Class 7 B/ })).not.toBeInTheDocument()
    unmount()
    search = { filters: 'class:7,status:suspended' }
    show()
    expect(await screen.findByRole('region', { name: /Class 7 B/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Class 8 A · Maths' })).toBeInTheDocument()
  })

  it('searches names and rolls', async () => {
    search = { q: 'four' }
    show()
    expect(await screen.findByRole('link', { name: /Student Four/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Class 7 B/ })).not.toBeInTheDocument()
  })

  it('says nobody is away before a class is marked', async () => {
    classes.current = { ...TAUGHT, rows: TAUGHT.rows.map((r) => ({ ...r, recorded: r.id === 'reg-7b' ? 0 : r.recorded })) }
    show()
    await screen.findByRole('region', { name: /Class 7 B/ })
    expect(api.marks).not.toHaveBeenCalled()
    expect(screen.queryByText('Absent today')).not.toBeInTheDocument()
  })

  it('shows the school’s list to someone who teaches no class', () => {
    classes.current = { ...TAUGHT, rows: TAUGHT.rows.map((r) => ({ ...r, mine: false })) }
    show()
    expect(screen.getByText('The school list')).toBeInTheDocument()
    expect(api.roster).not.toHaveBeenCalled()
  })
})
