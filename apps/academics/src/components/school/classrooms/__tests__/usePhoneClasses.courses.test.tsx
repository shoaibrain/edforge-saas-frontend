/** A classroom that names its grade and subject is drawn without waiting for the course list. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePhoneClasses } from '../usePhoneClasses'

const waitingCourses = { courses: [], isLoading: true, isError: false, retry: () => {} }
const school = vi.hoisted(() => ({ section: {} as Record<string, unknown>, courses: {} as Record<string, unknown> }))

vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext({ user: { id: 'u1' } }) }
})
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y1' }, isLoading: false, isError: false, isPending: false, fetchStatus: 'idle' }) }))
vi.mock('../../../../hooks/useSections', () => ({ useAllSchoolSections: () => ({ sections: [school.section], isLoading: false, isError: false, paused: false, retry: () => {} }) }))
// The course list never answers, unless a test says otherwise.
vi.mock('../../../../hooks/useCourses', () => ({ useAllSchoolCourses: () => school.courses }))
vi.mock('../../../../hooks/useAttendance', () => ({ useAttendanceOverview: () => ({ data: undefined, isError: false }) }))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: [] }) }))
vi.mock('../../../../services/staff.service', () => ({ getOwnStaffId: () => Promise.resolve('staff-1') }))

const read = () => {
  const client = new QueryClient()
  return renderHook(() => usePhoneClasses(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
}
const section = { sectionId: 's1', isActive: true, courseId: 'c1', gradeLevel: '8', courseName: 'Math' }

describe("a teacher's classes while the course list is on its way", () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('are drawn when each names its grade and subject', async () => {
    school.section = section
    school.courses = waitingCourses
    const { result } = read()
    await waitFor(() => expect(result.current.staffId).toBe('staff-1'))
    expect(result.current.loading).toBe(false)
    expect(result.current.rows.map((r) => [r.grade, r.subject])).toEqual([['8', 'Math']])
  })

  it('wait when one has no grade of its own', async () => {
    school.section = { ...section, gradeLevel: undefined }
    school.courses = waitingCourses
    const { result } = read()
    expect(result.current.loading).toBe(true)
  })

  it('are no failure when the course list is not theirs to read', () => {
    school.section = { ...section, gradeLevel: undefined }
    school.courses = { courses: [], isLoading: false, isError: true, refused: true, retry: () => {} }
    expect(read().result.current.error).toBe(false)
    school.courses = { ...school.courses, refused: false }
    expect(read().result.current.error).toBe(true)
  })
})
