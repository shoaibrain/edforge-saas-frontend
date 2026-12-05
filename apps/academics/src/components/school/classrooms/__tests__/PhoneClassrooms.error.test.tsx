/**
 * The phone's Classes list when its classrooms cannot be read: it says so and
 * offers the read again. It never shows "No classrooms", which would claim
 * the school has none (#756: an empty state is only for a real empty).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneClassrooms } from '../PhoneClassrooms'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-01' }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: async () => 'staff-me' }))
vi.mock('../../../../hooks/useSchool', () => ({ useAcademicYears: () => ({ isLoading: false, isError: false, data: [{ yearId: 'y', isCurrent: true }] }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))
vi.mock('../../../../hooks/useScheduleResources', () => ({ useSchoolClassPeriods: () => ({ data: { items: [] } }) }))
const retrySections = vi.hoisted(() => vi.fn())
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({ isLoading: false, isError: true, sections: [], retry: retrySections }),
}))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({ isLoading: false, isError: false, courses: [], retry: vi.fn() }),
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

describe('Classes when the classrooms cannot be read', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    retrySections.mockClear()
    setPhone()
  })
  afterEach(() => resetViewport())

  it.each([
    ['upright', setPhone],
    ['on its side', setLandscapePhone],
  ])('%s, offers the read again instead of an empty list', (_, viewport) => {
    viewport()
    show()
    expect(screen.queryByText('No open classrooms this year.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retrySections).toHaveBeenCalledTimes(1)
  })
})
