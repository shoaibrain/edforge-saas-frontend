/// <reference types="@testing-library/jest-dom" />
/**
 * Classrooms on a phone: one row per open classroom from the loaded pages and
 * one overview read, and the one data view (#756 §6.5, P4). A lead filters by
 * Attendance and Grade, a teacher by When and Needs; the sheet counts the rows
 * the list then shows (OR within a group, AND across).
 *
 * The school's today is fixed to a Tuesday: Class 5 A meets on Tuesdays, Class
 * 5 B has one period on every school day (Sunday to Friday), Class 6 A meets
 * on Thursdays, and Class 6 B has no timetable yet.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneClassrooms } from '../PhoneClassrooms'

const getSectionRoster = vi.fn()
const getSectionAttendanceByDate = vi.fn()
const navigate = vi.fn()
let search: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({ buildLocation: (o: { params?: { sectionId?: string } }) => ({ publicHref: `/academics/classrooms/${o.params?.sectionId}` }) }),
}))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-01' }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getSectionRoster: (...a: unknown[]) => getSectionRoster(...a),
  getSectionAttendanceByDate: (...a: unknown[]) => getSectionAttendanceByDate(...a),
}))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')) }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, data: [{ yearId: 'y', isCurrent: true }] }) }))
const page = <T,>(items: T[], key: string) => ({ isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), data: { pages: [{ [key]: items }] } })
vi.mock('../../../../hooks/useSections', () => ({
  useSections: () =>
    page(
      [
        { sectionId: 'a', sectionName: 'Class 5 A', courseId: 'c5', sectionNumber: 'A', isActive: true, currentEnrollment: 41, primaryTeacherName: 'Teacher One', primaryTeacherId: 'staff-1', meetings: [{ dayOfWeek: 2, classPeriodId: 'p1' }] },
        { sectionId: 'b', sectionName: 'Class 5 B', courseId: 'c5', sectionNumber: 'B', isActive: true, currentEnrollment: 30, primaryTeacherName: 'Teacher Two', primaryTeacherId: 'staff-me', meetings: [], classPeriodId: 'p1' },
        { sectionId: 'c', sectionName: 'Class 6 A', courseId: 'c6', sectionNumber: 'A', isActive: true, currentEnrollment: 20, meetings: [{ dayOfWeek: 4, classPeriodId: 'p1' }] },
        { sectionId: 'd', sectionName: 'Class 6 B', courseId: 'c6', sectionNumber: 'B', isActive: true, currentEnrollment: 22, meetings: [] },
      ],
      'sections',
    ),
  flattenSectionPages: (data: { pages: Array<{ sections: unknown[] }> } | undefined) => data?.pages.flatMap((p) => p.sections) ?? [],
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useCourses: () => page([{ courseId: 'c5', gradeLevels: ['5'] }, { courseId: 'c6', gradeLevels: ['6'] }], 'courses'),
  flattenCoursePages: (data: { pages: Array<{ courses: unknown[] }> } | undefined) => data?.pages.flatMap((p) => p.courses) ?? [],
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useAttendanceOverview: () => ({
    data: { sectionCompletion: { sections: [{ sectionId: 'a', studentCount: 41, recordedCount: 41 }, { sectionId: 'b', studentCount: 30, recordedCount: 0 }] } },
  }),
}))

const TEACHER = { id: 'user-1' }
const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
const show = (user: object) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user } as never}>
        <PhoneClassrooms />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
/** The search a navigate call wrote, from the page's current search. */
const wrote = () => (navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search(search)
const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Filters/ }))
  return screen.findByRole('dialog', { name: 'Filters' })
}

describe('Classrooms on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
  })
  afterEach(() => resetViewport())

  it('lists the teacher’s own classrooms first, then by grade, from one overview read', async () => {
    show(TEACHER)
    const mine = await screen.findByRole('region', { name: 'Your classrooms' })
    expect(within(mine).getByText('Class 5 B')).toBeInTheDocument()
    expect(within(mine).getByText('Not taken')).toBeInTheDocument()
    const five = screen.getByRole('region', { name: 'Grade 5' })
    expect(within(five).getByText('Teacher One · 41 students')).toBeInTheDocument()
    expect(within(five).getByText('41 of 41')).toBeInTheDocument()
    // Class 6 A does not meet today, and Class 6 B has no timetable: neither owes a register.
    const six = screen.getByRole('region', { name: 'Grade 6' })
    expect(within(six).getByText('Class 6 B')).toBeInTheDocument()
    expect(within(six).queryByText('Not taken')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Class 6 A/ })).toHaveAttribute('href', '/academics/classrooms/c')
    expect(screen.getByPlaceholderText('Search classes')).toBeInTheDocument()
    expect(getSectionRoster).not.toHaveBeenCalled()
    expect(getSectionAttendanceByDate).not.toHaveBeenCalled()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('a lead filters by Attendance and Grade, and the count is the rows: OR within, AND across', async () => {
    const user = userEvent.setup()
    show(ADMIN)
    const sheet = await openSheet(user)
    expect(within(sheet).queryByText('When')).not.toBeInTheDocument()
    const attendance = within(within(sheet).getByRole('group', { name: 'Attendance' })).getAllByRole('checkbox')
    expect(attendance.map((c) => c.textContent)).toEqual(['Not taken', 'Taken'])
    const grade = within(within(sheet).getByRole('group', { name: 'Grade' })).getAllByRole('checkbox')
    expect(grade.map((c) => c.textContent)).toEqual(['Grade 5', 'Grade 6'])
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeInTheDocument()
    await user.click(attendance[0])
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Taken' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Grade 6' }))
    expect(within(sheet).getByRole('button', { name: 'Show 0 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Show 0 results' }))
    expect(wrote()).toEqual({ filters: 'attendance:not,taken;grade:6' })
  })

  it('a teacher filters by When and Needs; applied, the rows and the chips follow', async () => {
    search = { filters: 'when:week' }
    const user = userEvent.setup()
    show(TEACHER)
    await screen.findByRole('region', { name: 'Your classrooms' })
    expect(screen.queryByText('Class 5 A')).not.toBeInTheDocument()
    expect(screen.getByText('Class 6 A')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Rest of the week' })).toBeInTheDocument()
    const sheet = await openSheet(user)
    expect(within(within(sheet).getByRole('group', { name: 'When' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Today', 'Rest of the week'])
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Attendance not taken' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Today' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
  })

  it('searches by class or teacher, and says so when nothing is left', async () => {
    search = { q: 'teacher one' }
    const { unmount } = show(TEACHER)
    expect(await screen.findByText('Class 5 A')).toBeInTheDocument()
    expect(screen.queryByText('Class 6 A')).not.toBeInTheDocument()
    unmount()

    search = { q: 'zzz', filters: 'when:today' }
    const user = userEvent.setup()
    show(TEACHER)
    expect(await screen.findByText('No classes match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(wrote()).toEqual({ q: undefined, filters: undefined })
  })
})
