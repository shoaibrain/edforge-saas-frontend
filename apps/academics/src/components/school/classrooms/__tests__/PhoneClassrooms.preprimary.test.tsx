/// <reference types="@testing-library/jest-dom" />
/**
 * Pre-primary grade sections on the Classes list: a section the school wrote
 * with the grade's name ("Nursery A", "एलकेजी B") and one written with its
 * code ("NUR A") are one section, named once ("Nursery A"), in English and
 * in Nepali spellings alike.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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
const room = (sectionId: string, courseId: string, sectionNumber: string) => ({
  sectionId,
  sectionName: '',
  courseName: courseId === 'nur-en' || courseId === 'lkg-en' || courseId === 'ukg-en' ? 'English' : 'Maths',
  courseId,
  sectionNumber,
  isActive: true,
  currentEnrollment: 20,
  primaryTeacherId: `t-${sectionId}`,
  primaryTeacherName: 'Teacher',
  meetings: [{ dayOfWeek: 2, classPeriodId: 'p1' }],
})
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({
    isLoading: false,
    sections: [
      room('n1', 'nur-en', 'Nursery A'),
      room('n2', 'nur-ma', 'NUR A'),
      room('l1', 'lkg-en', 'एलकेजी B'),
      room('l2', 'lkg-ma', 'LKG B'),
      room('u1', 'ukg-en', 'Upper KG A'),
      room('u2', 'ukg-ma', 'UKG A'),
    ],
  }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    isLoading: false,
    courses: [
      { courseId: 'nur-en', gradeLevels: ['NUR'] },
      { courseId: 'nur-ma', gradeLevels: ['NUR'] },
      { courseId: 'lkg-en', gradeLevels: ['LKG'] },
      { courseId: 'lkg-ma', gradeLevels: ['LKG'] },
      { courseId: 'ukg-en', gradeLevels: ['UKG'] },
      { courseId: 'ukg-ma', gradeLevels: ['UKG'] },
    ],
  }),
}))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendanceOverview: () => ({ data: undefined }) }))

const ADMIN = { id: 'user-2', globalRole: 'TenantAdmin' }
const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: ADMIN } as never}>
        <PhoneClassrooms />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

describe('Pre-primary sections on Classes', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => setPhone())
  afterEach(() => resetViewport())

  it('are one section each, named by the grade once, whichever spelling the school used', async () => {
    show()
    const list = await screen.findByRole('region', { name: 'Classrooms' })
    expect(within(list).getAllByRole('link').map((l) => l.querySelector('span span')?.textContent)).toEqual(['Nursery A', 'Lower KG B', 'Upper KG A'])
    expect(screen.queryByText(/NURSERY|LOWER|UPPER|एलकेजी/)).not.toBeInTheDocument()
  })
})
