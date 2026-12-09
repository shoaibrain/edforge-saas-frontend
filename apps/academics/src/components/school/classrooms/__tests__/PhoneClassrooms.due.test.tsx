/// <reference types="@testing-library/jest-dom" />
/**
 * What is due today on the Classes list agrees with Today: when the day's
 * attendance overview says whether a classroom is expected to take attendance,
 * that wins over its saved timetable; only when it says nothing does the
 * timetable decide. Upright and on its side alike.
 *
 * The school's today is a Tuesday. Class 5 A and Class 5 B have no saved days;
 * the server expects 5 A today and not 5 B. Class 6 A meets on Tuesdays and the
 * overview says nothing about whether it is expected. Class 6 B is marked.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneClassrooms } from '../PhoneClassrooms'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: (o: { params?: { sectionId?: string } }) => ({ publicHref: `/academics/classrooms/${o.params?.sectionId}` }) }),
}))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-01' }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, data: [{ yearId: 'y', isCurrent: true }] }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))
vi.mock('../../../../hooks/useScheduleResources', () => ({ useSchoolClassPeriods: () => ({ data: { items: [] } }) }))
const room = (sectionId: string, sectionName: string, courseId: string, sectionNumber: string, meetings: Array<{ dayOfWeek: number; classPeriodId: string }>) => ({
  sectionId,
  sectionName,
  courseId,
  sectionNumber,
  isActive: true,
  currentEnrollment: 30,
  primaryTeacherId: `t-${sectionId}`,
  primaryTeacherName: 'Teacher',
  keepsDailyRegister: true,
  meetings,
})
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({
    isLoading: false,
    sections: [
      room('reg-5a', 'Class 5 A', 'c5', 'A', []),
      room('reg-5b', 'Class 5 B', 'c5', 'B', []),
      room('reg-6a', 'Class 6 A', 'c6', 'A', [{ dayOfWeek: 2, classPeriodId: 'p1' }]),
      room('reg-6b', 'Class 6 B', 'c6', 'B', [{ dayOfWeek: 2, classPeriodId: 'p1' }]),
    ],
  }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({ isLoading: false, courses: [{ courseId: 'c5', gradeLevels: ['5'] }, { courseId: 'c6', gradeLevels: ['6'] }] }),
}))
interface Completion {
  sectionId: string
  studentCount: number
  recordedCount: number
  isComplete: boolean
  expected?: boolean
}
const OVERVIEW = vi.hoisted(() => {
  const sections: Completion[] = [
    { sectionId: 'reg-5a', studentCount: 30, recordedCount: 0, isComplete: false, expected: true },
    { sectionId: 'reg-5b', studentCount: 30, recordedCount: 0, isComplete: false, expected: false },
    { sectionId: 'reg-6a', studentCount: 30, recordedCount: 0, isComplete: false },
    { sectionId: 'reg-6b', studentCount: 30, recordedCount: 30, isComplete: true, expected: true },
  ]
  return { isInstructionalDay: true, todaySummary: {}, sectionCompletion: { sections } }
})
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendanceOverview: () => ({ data: OVERVIEW }) }))

/** Today's count of classrooms not marked: those the overview expects (or says nothing about) with marks still to take (`classroomsDueToday` in the shell). */
const todayNotMarked = () => OVERVIEW.sectionCompletion.sections.filter((s) => s.expected !== false && !s.isComplete).length

const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: ADMIN } as never}>
        <PhoneClassrooms />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

describe('Classes and Today agree on what is due', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => setPhone())
  afterEach(() => resetViewport())

  it('upright, a classroom the server expects is due even with no saved days, and the count is Today’s', async () => {
    show()
    const notMarked = await screen.findByRole('region', { name: 'Not marked yet' })
    const rows = within(notMarked).getAllByRole('link')
    expect(rows).toHaveLength(todayNotMarked())
    expect(within(notMarked).getByRole('link', { name: /5 A/ })).toHaveTextContent('Not marked')
    // The overview says nothing about 6 A: its Tuesday timetable decides.
    expect(within(notMarked).getByRole('link', { name: /6 A/ })).toHaveTextContent('Not marked')
    // Not expected today: nothing owed.
    expect(within(notMarked).queryByRole('link', { name: /5 B/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /5 B/ })).not.toHaveTextContent('Not marked')
  })

  it('on its side, the same classroom says Not marked', async () => {
    setLandscapePhone()
    show()
    expect(await screen.findByRole('link', { name: /Class 5 A/ })).toHaveTextContent('Not marked')
    expect(screen.getByRole('link', { name: /Class 5 B/ })).not.toHaveTextContent('Not marked')
    expect(screen.getAllByText('Not marked')).toHaveLength(todayNotMarked())
  })
})
