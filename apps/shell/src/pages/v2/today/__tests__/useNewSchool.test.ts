import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useNewSchool } from '../useNewSchool'

const read = vi.hoisted(() => ({ students: 'known' as 'known' | 'unavailable', year: null as null | undefined }))

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ refetchQueries: vi.fn() }),
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === 'new-school-years' ? [{ id: 'year', startDate: '2026-08-24', endDate: '2027-06-04' }] : { name: 'Alder Ridge School' },
    isSuccess: true,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('@edforge/api-client/hooks', () => {
  const answered = { state: 'ready', data: { items: [], total: 0 }, refetch: vi.fn() }
  return {
    countKeys: { enrollment: () => [] },
    figureValue: () => undefined,
    useSectionsSummary: () => answered,
    useStaffSummary: () => answered,
    useStudentsEnrolled: () => ({ state: read.students }),
    useFamiliesEnrolled: () => ({ state: 'off' }),
  }
})
const quiet = { periods: [], data: undefined, isLoading: false, isError: false, refetch: vi.fn() }
vi.mock('@edforge/api-client/school-reads', () => ({ schoolConfigurationKey: (id: string) => ['config', id] }))
vi.mock('@edforge/finance-services', () => ({ useFeeStructures: () => quiet }))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => quiet }))
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ ...quiet, data: read.year }) }))
vi.mock('../../../../hooks/useSchoolTimetable', () => ({ useSchoolTimetable: () => quiet }))
vi.mock('../../../../services/tenant.service', () => ({ tenantService: {} }))

const state = () => renderHook(() => useNewSchool('school', '2026-08-01')).result.current.state

describe('useNewSchool', () => {
  it('says the read failed, not that the school has no students, when the count fails', () => {
    read.students = 'known'
    expect(state()).toBe('setup')
    read.students = 'unavailable'
    expect(state()).toBe('failed')
  })

  it('takes a school for new only when its year was read, not when the read failed or waits', () => {
    read.students = 'known'
    read.year = undefined
    expect(state()).toBe('ordinary')
    read.year = null
    expect(state()).toBe('setup')
  })
})
