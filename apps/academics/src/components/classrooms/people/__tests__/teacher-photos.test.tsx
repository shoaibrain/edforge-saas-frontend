/// <reference types="@testing-library/jest-dom" />
/**
 * The classroom's teachers strip shows each teacher's own photo from the
 * staff record (A-1), read in its 96px copy (FS-10), else the generated
 * picture.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { initI18n } from '@edforge/i18n'
import { usePeopleData } from '../usePeopleData'
import { TeachersStrip } from '../PeopleViews'

const read = vi.hoisted(() => vi.fn((path: string | null | undefined) => (path ? `blob:${path}` : null)))
vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => read(path),
}))
const courseGrades = ['5']
const LEAD = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'
const CO = '1a2b3c4d-1111-4222-8333-444455556666'
const staffList = [
  { staffId: LEAD, firstName: 'Ramesh', lastSurname: 'Adhikari', photoUrl: `/staff/${LEAD}/photo?v=2` },
  { staffId: CO, firstName: 'Sita', lastSurname: 'Rai' },
]
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu' } }) }))
vi.mock('../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({ data: { students: [{ studentId: 's1', studentName: 'Asha', enrolledAt: '2026-05-01' }] }, isLoading: false }),
}))
vi.mock('../../../../hooks/useCourses', () => ({ useCourse: () => ({ data: { gradeLevels: courseGrades } }) }))
vi.mock('../../../../hooks/useStaff', () => ({
  useSchoolStaff: () => ({ data: staffList }),
  flattenStaffData: (d: unknown) => d ?? [],
  getStaffDisplayName: (s: { firstName: string; lastSurname: string }) => `${s.firstName} ${s.lastSurname}`,
}))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendancePolicy: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useSectionAttendance', () => ({ useSectionAttendanceRecords: () => ({ data: [] }) }))
vi.mock('../../../../hooks/useGrades', () => ({
  useGradingPolicies: () => ({ data: [{ isDefault: true, minimumPassingGrade: 35 }] }),
  useSectionGrades: () => ({ data: { grades: [{ studentId: 's1', numericGrade: 20, letterGrade: 'E', isFinal: false, updatedAt: '2026-11-01', assignments: [] }] } }),
}))
vi.mock('../../../../services/academics.service', () => ({ getAttendanceStudentTrends: async () => ({}) }))

const section = { sectionId: 'sec-1', schoolId: 'school-1', courseId: 'c-5', primaryTeacherId: LEAD, coTeacherIds: [CO] } as SectionResponseDto

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('classroom teachers', () => {
  it('carry the photo from the staff record', () => {
    const { teachers } = renderHook(() => usePeopleData(section, 'school-1'), { wrapper }).result.current
    expect(teachers).toEqual([
      { staffId: LEAD, name: 'Ramesh Adhikari', role: 'lead', photoUrl: `/staff/${LEAD}/photo?v=2` },
      { staffId: CO, name: 'Sita Rai', role: 'co', photoUrl: undefined },
    ])
  })

  it('show the 96px copy of a photo, and initials without one (I-7)', () => {
    const { teachers } = renderHook(() => usePeopleData(section, 'school-1'), { wrapper }).result.current
    const { container } = render(<TeachersStrip teachers={teachers} t={(k) => k} />)
    expect(read).toHaveBeenCalledWith(`/staff/${LEAD}/photo?v=2&size=96`)
    expect(read).toHaveBeenCalledTimes(1)
    const srcs = Array.from(container.querySelectorAll('img')).map((img) => img.getAttribute('src'))
    expect(srcs).toContain(`blob:/staff/${LEAD}/photo?v=2&size=96`)
    expect(srcs).toHaveLength(1)
    expect(container.querySelectorAll('[data-avatar="initials"]')).toHaveLength(1)
  })
})
