/// <reference types="@testing-library/jest-dom" />
/**
 * The admin's Classes upright (board A2) reads the day's policy from the
 * attendance overview (`effectiveMode`, #1611 T-1). Grade 7 A has Science
 * and Maths classrooms, both due today; Science is marked, Maths is not.
 * Grade 7 B's one classroom is marked.
 *
 * Under a once-a-day policy, or when the overview names none, the first
 * classroom to mark sets the section's day: 7 A is marked. Under a
 * per-classroom policy Maths still owes its own register: 7 A is not.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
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
const room = (sectionId: string, sectionName: string, courseId: string, sectionNumber: string) => ({
  sectionId,
  sectionName,
  courseId,
  sectionNumber,
  isActive: true,
  currentEnrollment: 30,
  primaryTeacherId: `t-${sectionId}`,
  primaryTeacherName: 'Teacher',
  meetings: [{ dayOfWeek: 2, classPeriodId: 'p1' }],
})
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({
    isLoading: false,
    sections: [room('sci-7a', 'Science 7 A', 'sci', '7A'), room('math-7a', 'Maths 7 A', 'math', '7A'), room('sci-7b', 'Science 7 B', 'sci', '7B')],
  }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    isLoading: false,
    courses: [
      { courseId: 'sci', courseName: 'Science', gradeLevels: ['7'] },
      { courseId: 'math', courseName: 'Maths', gradeLevels: ['7'] },
    ],
  }),
}))
const OVERVIEW = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
}))
const day = (effectiveMode?: string, present?: Record<string, number>) => ({
  isInstructionalDay: true,
  ...(effectiveMode && { effectiveMode }),
  todaySummary: {},
  sectionCompletion: {
    sections: [
      { sectionId: 'sci-7a', ...(present?.['sci-7a'] !== undefined && { presentCount: present['sci-7a'] }), studentCount: 30, recordedCount: 30, isComplete: true, expected: true },
      { sectionId: 'math-7a', ...(present?.['math-7a'] !== undefined && { presentCount: present['math-7a'] }), studentCount: 30, recordedCount: 0, isComplete: false, expected: true },
      { sectionId: 'sci-7b', ...(present?.['sci-7b'] !== undefined && { presentCount: present['sci-7b'] }), studentCount: 30, recordedCount: 30, isComplete: true, expected: true },
    ],
  },
})
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendanceOverview: () => ({ data: OVERVIEW.current }) }))

const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: ADMIN } as never}>
        <PhoneClassrooms />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

describe('Classes upright follow the day’s policy', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => setPhone())
  afterEach(() => resetViewport())

  it.each([[undefined], ['daily_presence']])('with policy %s, the first classroom to mark sets the section’s day', async (mode) => {
    OVERVIEW.current = day(mode)
    show()
    const marked = await screen.findByRole('region', { name: /Marked today/ })
    expect(within(marked).getByRole('link', { name: /7 A/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Not marked yet' })).not.toBeInTheDocument()
  })

  it('under a per-classroom policy, a section with a classroom still to mark is not marked yet', async () => {
    OVERVIEW.current = day('per_section_granular')
    show()
    const notMarked = await screen.findByRole('region', { name: 'Not marked yet' })
    expect(within(notMarked).getByRole('link', { name: /7 A/ })).toHaveTextContent('Not marked')
    expect(within(screen.getByRole('region', { name: /Marked today/ })).getByRole('link', { name: /7 B/ })).toBeInTheDocument()
  })
})

describe('a marked section says who attended (#1612 B5)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => setPhone())
  afterEach(() => resetViewport())

  it('says "N present" from the classroom holding its marks', async () => {
    OVERVIEW.current = day('daily_presence', { 'sci-7a': 28, 'math-7a': 0, 'sci-7b': 27 })
    show()
    const marked = await screen.findByRole('region', { name: /Marked today/ })
    expect(within(marked).getByRole('link', { name: /7 A/ })).toHaveTextContent('28 present')
    expect(within(marked).getByRole('link', { name: /7 B/ })).toHaveTextContent('27 present')
    expect(within(marked).queryByText('Taken')).not.toBeInTheDocument()
  })

  it('says "Taken" when the overview does not count who attended', async () => {
    OVERVIEW.current = day('daily_presence')
    show()
    const marked = await screen.findByRole('region', { name: /Marked today/ })
    expect(within(marked).getByRole('link', { name: /7 B/ })).toHaveTextContent('Taken')
    expect(within(marked).queryByText(/present/)).not.toBeInTheDocument()
  })

  it('in Nepali, in Nepali digits', async () => {
    await initI18n().changeLanguage('ne')
    try {
      OVERVIEW.current = day('daily_presence', { 'sci-7a': 28, 'math-7a': 0, 'sci-7b': 27 })
      show()
      expect(await screen.findByText('२७ उपस्थित')).toBeInTheDocument()
    } finally {
      cleanup()
      await initI18n().changeLanguage('en')
    }
  })
})
