/// <reference types="@testing-library/jest-dom" />
/**
 * Classes on a phone, by persona, the same upright and on its side.
 * - A lead (board A2): grade sections, not subject classrooms (C-2), "Not
 *   marked yet" first, then "Marked today · N classrooms", each with its class
 *   teacher, students and one pill.
 * - A teacher (board A5): their own classes, "Today" in timetable order with
 *   what each still needs, then "Rest of the week" with its days.
 *
 * The school's today is a Tuesday, 11:15 in Kathmandu. Science 7A and
 * Maths 7A are one grade section (7 A); Science 7A has marks. Class 6 B keeps
 * the register. Science 9B meets on Mondays and Wednesdays.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneClassrooms } from '../PhoneClassrooms'

const navigate = vi.fn()
let search: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({ buildLocation: (o: { params?: { sectionId?: string } }) => ({ publicHref: `/academics/classrooms/${o.params?.sectionId}` }) }),
}))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-01' }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }), appLinkClick: () => () => undefined }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, data: [{ yearId: 'y', isCurrent: true }] }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolClassPeriods: () => ({
    data: {
      items: [
        { periodId: 'p1', startTime: '10:00', endTime: '10:45' },
        { periodId: 'p5', startTime: '14:00', endTime: '14:45' },
      ],
    },
  }),
}))
const room = (sectionId: string, courseId: string, sectionName: string, courseName: string, sectionNumber: string, teacher: [string, string], meetings: Array<[number, string]>, extra: object = {}) => ({
  sectionId,
  courseId,
  sectionName,
  courseName,
  sectionNumber,
  isActive: true,
  currentEnrollment: 35,
  primaryTeacherId: teacher[0],
  primaryTeacherName: teacher[1],
  meetings: meetings.map(([dayOfWeek, classPeriodId]) => ({ dayOfWeek, classPeriodId })),
  ...extra,
})
// Classrooms a test adds to the school's.
const more = vi.hoisted(() => ({ rooms: [] as object[] }))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({
    isLoading: false,
    sections: [
      ...more.rooms,
      room('sci-7a', 'sci7', 'Science 7A', 'Science', '7A', ['staff-1', 'Teacher One'], [[2, 'p1']], { currentEnrollment: 34 }),
      room('math-7a', 'math7', 'Maths 7A', 'Maths', 'A', ['staff-me', 'Teacher Me'], [[2, 'p1']], { roomNumber: '12' }),
      room('reg-6b', 'c6', 'Class 6 B', 'Class 6', 'B', ['staff-3', 'Teacher Three'], [[2, 'p1']], { keepsDailyRegister: true }),
      room('sci-9b', 'sci9', 'Science 9B', 'Science', '9B', ['staff-me', 'Teacher Me'], [[1, 'p5'], [3, 'p5']]),
      room('maths-8a', 'm8', 'Maths 8A', 'Maths', 'A', ['staff-me', 'Teacher Me'], [[2, 'p5']]),
    ],
  }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    isLoading: false,
    courses: [
      { courseId: 'sci7', gradeLevels: ['7'] },
      { courseId: 'math7', gradeLevels: ['7'] },
      { courseId: 'c6', gradeLevels: ['6'] },
      { courseId: 'sci9', gradeLevels: ['9'] },
      { courseId: 'm8', gradeLevels: ['8'] },
      { courseId: 'en10', gradeLevels: ['10'] },
    ],
  }),
}))
// The school's day: an instructional Tuesday unless a test closes it.
const day = vi.hoisted(() => ({ instructional: true, sections: null as object[] | null }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useAttendanceOverview: () => ({
    data: {
      ...(day.instructional ? {} : { isInstructionalDay: false }),
      todaySummary: {},
      sectionCompletion: { sections: day.sections ?? (day.instructional ? [{ sectionId: 'sci-7a', studentCount: 34, recordedCount: 34 }] : []) },
    },
  }),
}))

const TEACHER = { id: 'user-1', assignments: { 'school-1': 'Teacher' } }
const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
const show = (user: object) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user } as never}>
        <PhoneClassrooms />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
const rowOf = (name: RegExp) => screen.getByRole('link', { name })

describe('Classes on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
    vi.useFakeTimers({ toFake: ['Date'] })
    // 11:15 in Kathmandu.
    vi.setSystemTime(new Date('2026-12-01T05:30:00Z'))
  })
  afterAll(() => vi.useRealTimers())
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
    day.instructional = true
    day.sections = null
    more.rooms = []
  })
  afterEach(() => resetViewport())

  it('a lead sees grade sections, not marked first, each with its class teacher, students and one pill (A2)', async () => {
    show(ADMIN)
    const notMarked = await screen.findByRole('region', { name: 'Not marked yet' })
    const six = within(notMarked).getByRole('link', { name: /6 B/ })
    expect(six).toHaveTextContent('Class teacher Teacher Three · 35 students')
    expect(six).toHaveTextContent('Not marked')
    // One teacher takes every classroom of 8 A: they are its class teacher.
    expect(within(notMarked).getByRole('link', { name: /8 A/ })).toHaveTextContent('Class teacher Teacher Me')
    const marked = screen.getByRole('region', { name: 'Marked today · 1 classroom' })
    // The rows counted above them (S8-06, P-4 board): "N classrooms · 1 marked today · M not yet".
    const notYet = within(notMarked).getAllByRole('link').length
    const total = notYet + 1 + within(screen.getByRole('region', { name: 'Not meeting today' })).getAllByRole('link').length
    expect(screen.getByTestId('classes-day-summary')).toHaveTextContent(`${total} classrooms · 1 marked today · ${notYet} not yet`)
    // Science 7A and Maths 7A are one row; its students are not summed, and it opens the classroom holding the marks.
    const seven = within(marked).getByRole('link', { name: /7 A/ })
    expect(seven).toHaveTextContent('35 students')
    expect(seven).not.toHaveTextContent('Class teacher')
    expect(seven).toHaveTextContent('Taken')
    expect(seven).toHaveAttribute('href', '/academics/classrooms/sci-7a')
    expect(within(screen.getByRole('region', { name: 'Not meeting today' })).getByRole('link', { name: /9 B/ })).not.toHaveTextContent('Not marked')
    expect(screen.queryByText('Science 7A')).not.toBeInTheDocument()
  })

  it('is titled "Classrooms", as the dock names it (P-4, S7-10; was "Classes", #777 QA 7a)', async () => {
    show(ADMIN)
    await screen.findByRole('region', { name: 'Not marked yet' })
    // A root screen's title is the one the shell's bar shows.
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Classrooms' })
  })

  it('on a day the school is closed, a lead sees every section under "Not meeting today", never headerless (#777 QA 7b)', async () => {
    day.instructional = false
    show(ADMIN)
    const closed = await screen.findByRole('region', { name: 'Not meeting today' })
    expect(within(closed).getAllByRole('link').map((r) => r.querySelector('span span')?.textContent)).toEqual(['6 B', '7 A', '8 A', '9 B'])
    expect(screen.queryByRole('region', { name: 'Not marked yet' })).not.toBeInTheDocument()
    expect(screen.queryByText('Not marked')).not.toBeInTheDocument()
  })

  it('writes its counts and section names in Nepali digits in Nepali, whatever digits the browser gives the locale (#777 QA 5)', async () => {
    // The QA phone's number data wrote Latin digits for ne-NP: so must this one.
    const RealNumberFormat = Intl.NumberFormat
    const latin = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (locale?: string | string[], options?: Intl.NumberFormatOptions) {
      return new RealNumberFormat(String(locale).startsWith('ne') ? 'en-US' : locale, options)
    } as never)
    const i18n = initI18n()
    await i18n.changeLanguage('ne')
    try {
      show(ADMIN)
      const six = await screen.findByRole('link', { name: /६ B/ })
      expect(six).toHaveTextContent('३५ विद्यार्थी')
      expect(screen.getByRole('region', { name: 'आज हाजिरी लिइयो · १ कक्षाकोठा' })).toBeInTheDocument()
      // Section letters and the teachers' names are the school's own; every figure is Nepali.
      expect(document.body.textContent).not.toMatch(/[0-9]/)
    } finally {
      latin.mockRestore()
      await i18n.changeLanguage('en')
    }
  })

  it('a lead filters grade sections by Attendance, and searches by section or teacher', async () => {
    const user = userEvent.setup()
    show(ADMIN)
    await user.click(await screen.findByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Not marked' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
  })

  it('a lead’s search keeps the sections a teacher takes', async () => {
    search = { q: 'teacher one' }
    show(ADMIN)
    expect(await screen.findByRole('link', { name: /7 A/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /6 B/ })).not.toBeInTheDocument()
  })

  it('a teacher sees their day in timetable order with what each class needs, then the rest of the week (A5)', async () => {
    show(TEACHER)
    const today = await screen.findByRole('region', { name: 'Today' })
    const rows = within(today).getAllByRole('link')
    expect(rows.map((r) => r.querySelector('span span')?.textContent)).toEqual(['Class 7 A · Maths', 'Class 8 A · Maths'])
    // Started at 10:00 with no marks.
    expect(rowOf(/Class 7 A · Maths/)).toHaveTextContent('10:00 AM · Room 12')
    expect(rowOf(/Class 7 A · Maths/)).toHaveTextContent('Not marked')
    // At 2:00, not started yet: nothing to say. They are 8 A's class teacher.
    expect(rowOf(/Class 8 A · Maths/)).toHaveTextContent('2:00 PM · class teacher')
    expect(rowOf(/Class 8 A · Maths/)).toHaveTextContent('Not marked')
    const week = screen.getByRole('region', { name: 'Rest of the week' })
    expect(within(week).getByRole('link', { name: /Class 9 B · Science/ })).toHaveTextContent('Mon, Wed')
    // Only their own classes.
    expect(screen.queryByText(/6 B/)).not.toBeInTheDocument()
  })

  it.each([
    ['upright', setPhone],
    ['on its side', setLandscapePhone],
  ])('%s, a lead and a teacher get the same screens', async (_how, size) => {
    size()
    const { unmount } = show(ADMIN)
    expect(await screen.findByRole('region', { name: 'Not marked yet' })).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root' })
    unmount()
    show(TEACHER)
    expect(await screen.findByRole('region', { name: 'Today' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Rest of the week' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your classrooms' })).not.toBeInTheDocument()
  })

  it('a teacher’s Rest of the week shows only that group: a class that meets every day stays under Today (#777 T-1)', async () => {
    // English 10A meets every school day, today included.
    more.rooms = [room('en-10a', 'en10', 'English 10A', 'English', '10A', ['staff-me', 'Teacher Me'], [0, 1, 2, 3, 4, 5].map((d) => [d, 'p1'] as [number, string]))]
    search = { filters: 'when:week' }
    show(TEACHER)
    const week = await screen.findByRole('region', { name: 'Rest of the week' })
    expect(within(week).getAllByRole('link').map((r) => r.querySelector('span span')?.textContent)).toEqual(['Class 9 B · Science'])
    expect(screen.queryByRole('region', { name: 'Today' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Class 10 A/)).not.toBeInTheDocument()
  })

  it('gives a teacher one way to Exams, and a lead none: theirs is among Academics\' places', async () => {
    show(TEACHER)
    await screen.findByRole('region', { name: 'Today' })
    expect(screen.getByRole('link', { name: 'Exams' })).toHaveAttribute('href', '/academics/exams')
    cleanup()
    show(ADMIN)
    expect(screen.queryByRole('link', { name: 'Exams' })).toBeNull()
  })

  it('is titled "Classrooms" for a teacher too: one name for every role (P-4, S7-10)', async () => {
    show(TEACHER)
    await screen.findByRole('region', { name: 'Today' })
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Classrooms' })
  })

  it('a teacher’s class says what its section still needs when the server expects the register elsewhere or nowhere (#777 T-2)', async () => {
    // Once a day: the overview expects no register in these classrooms, as the classroom page would still say "Not marked".
    more.rooms = [
      // They alone teach 10 A: its class teacher. Started at 10:00.
      room('en-10a', 'en10', 'English 10A', 'English', '10A', ['staff-me', 'Teacher Me'], [[2, 'p1']]),
      // 6 B: another teacher's register has marks; theirs is a subject class.
      room('art-6b', 'c6', 'Art 6B', 'Art', 'B', ['staff-me', 'Teacher Me'], [[2, 'p1']]),
    ]
    day.sections = [
      { sectionId: 'en-10a', studentCount: 30, recordedCount: 0, expected: false },
      { sectionId: 'art-6b', studentCount: 35, recordedCount: 0, expected: false },
      { sectionId: 'reg-6b', studentCount: 35, recordedCount: 34, expected: true },
      { sectionId: 'math-7a', studentCount: 35, recordedCount: 0, expected: false },
      { sectionId: 'sci-7a', studentCount: 34, recordedCount: 0, expected: false },
    ]
    show(TEACHER)
    const today = await screen.findByRole('region', { name: 'Today' })
    expect(within(today).getByRole('link', { name: /Class 10 A · English/ })).toHaveTextContent('class teacher')
    expect(within(today).getByRole('link', { name: /Class 10 A · English/ })).not.toHaveTextContent('Not marked')
    expect(within(today).getByRole('link', { name: /Class 6 B · Art/ })).not.toHaveTextContent(/taken/i)
    // Not their register, and 7 A has no marks: nothing to say.
    expect(within(today).getByRole('link', { name: /Class 7 A · Maths/ })).not.toHaveTextContent(/taken/i)
  })

  it('a teacher filters by When and Needs', async () => {
    const user = userEvent.setup()
    show(TEACHER)
    await user.click(await screen.findByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByRole('button', { name: 'Show 3 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Today' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Attendance not marked' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
  })
})
