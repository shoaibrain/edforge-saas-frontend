/**
 * Test helpers for the People phone screens: a phone-width matchMedia stub
 * (replaced by `setPhone()` from test-utils once F0b lands) and a roster built
 * the way the app builds it.
 */
import { vi } from 'vitest'
import type { LeaveRequestResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { buildRoster, rosterCounts, type SectionLite } from '../../../lib/people'

export function stubPhone(phone = true) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: phone && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

export const TODAY = '2026-12-01'

export function staff(over: Partial<StaffResponseDto> & { staffId: string; firstName: string }): StaffResponseDto {
  return {
    staffUniqueId: over.staffId.toUpperCase(),
    lastSurname: 'Rai',
    email: `${over.staffId}@school.example`,
    role: 'teacher',
    employmentType: 'full_time',
    employmentStatus: 'active',
    hireDate: '2022-04-14',
    primarySchoolId: 'school-1',
    schoolAssignments: [{ schoolId: 'school-1', role: 'teacher' }],
    accessStatus: 'active',
    phone: '9851000000',
    birthDate: '1990-01-01',
    userId: `user-${over.staffId}`,
    ...over,
  } as unknown as StaffResponseDto
}

export function leave(over: Partial<LeaveRequestResponseDto> & { leaveId: string; staffId: string }): LeaveRequestResponseDto {
  return {
    staffName: 'Someone Rai',
    leaveType: 'sick',
    startDate: TODAY,
    endDate: TODAY,
    durationType: 'full_day',
    totalDays: 1,
    status: 'approved',
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T09:00:00Z',
    ...over,
  } as LeaveRequestResponseDto
}

export function roster(people: StaffResponseDto[], leaves: LeaveRequestResponseDto[] = [], sections: SectionLite[] = []) {
  const rows = buildRoster({ staff: people, schoolId: 'school-1', leaves, sections, today: TODAY, yearStart: '2026-04-14' })
  return {
    rows,
    counts: rosterCounts(rows, '2026-04-14'),
    leaves,
    today: TODAY,
    yearStart: '2026-04-14',
    yearName: '2083',
    ready: true,
    leaveMissing: false,
    classroomsReady: true,
    truncated: false,
    error: null,
    refetch: vi.fn(),
  }
}

export const routerMock = (navigate: ReturnType<typeof vi.fn>, search: () => Record<string, unknown>, params: Record<string, string> = {}) => ({
  useNavigate: () => navigate,
  useSearch: () => search(),
  useParams: () => params,
  useRouter: () => ({
    buildLocation: (o: { to: string; params?: Record<string, string>; search?: Record<string, unknown> }) => {
      const path = o.to.replace('$staffId', o.params?.staffId ?? '')
      const q = new URLSearchParams(Object.entries(o.search ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()
      return { publicHref: `/people${path === '/' ? '' : path}${q ? `?${q}` : ''}` }
    },
  }),
})
