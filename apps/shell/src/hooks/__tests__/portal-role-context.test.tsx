/**
 * The portal reads act in the portal's role: each request leaves the real API client with
 * `X-Role-Context`, and staff pages (no portal) send none.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { InternalAxiosRequestConfig } from 'axios'
import type { ReactNode } from 'react'

const SCHOOL = '22222222-2222-4222-8222-222222222222'
const STUDENT = '33333333-3333-4333-8333-333333333333'

let schoolRole = 'Parent'
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => null,
}))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { assignments: { [SCHOOL]: schoolRole } } }),
}))
vi.mock('../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }),
}))

import { api } from '../../lib/api'
import { PortalRoleProvider } from '../../lib/portal-role'
import type { RoleContext } from '@edforge/api-client'
import { useParentChildren } from '../useParentChildren'
import { useStudentIdentity } from '../useStudentIdentity'
import { usePortalStudentGrades } from '../usePortalStudentGrades'
import { usePortalAttendanceSummary, usePortalStudentAttendance } from '../usePortalStudentAttendance'
import { useStudentSections } from '../useStudentSections'
import { usePortalGradingPolicy } from '../usePortalGradingPolicy'
import { useStudentClasswork } from '../useStudentClasswork'
import { usePortalStudentFamily } from '../usePortalStudentFamily'

const sent: InternalAxiosRequestConfig[] = []

function wrapperFor(role?: RoleContext) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      {role ? <PortalRoleProvider value={role}>{children}</PortalRoleProvider> : children}
    </QueryClientProvider>
  )
}

function request() {
  expect(sent).toHaveLength(1)
  const [config] = sent
  return { url: config.url, params: config.params, role: config.headers.get('X-Role-Context') }
}

describe('X-Role-Context from the portals', () => {
  beforeEach(() => {
    sent.length = 0
    schoolRole = 'Parent'
    api.defaults.adapter = async (config) => {
      sent.push(config)
      return { data: { items: [] }, status: 200, statusText: 'OK', headers: {}, config }
    }
  })

  it('lists the children as a Parent', async () => {
    const { result } = renderHook(() => useParentChildren(), { wrapper: wrapperFor() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(request()).toEqual({ url: '/academics/students', params: { schoolId: SCHOOL, limit: 50 }, role: 'Parent' })
  })

  it('finds the student record as a Student', async () => {
    schoolRole = 'Student'
    const { result } = renderHook(() => useStudentIdentity(), { wrapper: wrapperFor() })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(request()).toEqual({ url: '/academics/students', params: { schoolId: SCHOOL, limit: 1 }, role: 'Student' })
  })

  const SECTION = '55555555-5555-4555-8555-555555555555'
  const portalReads: Array<[string, () => { isFetched: boolean }, string, Record<string, string>]> = [
    ['grades', () => usePortalStudentGrades(STUDENT, SCHOOL), `/academics/students/${STUDENT}/grades`, { schoolId: SCHOOL }],
    ['attendance summary', () => usePortalAttendanceSummary(STUDENT, SCHOOL), `/academics/students/${STUDENT}/attendance/summary`, { schoolId: SCHOOL }],
    [
      'attendance records',
      () => usePortalStudentAttendance(STUDENT, SCHOOL, '2026-11-01', '2026-11-30'),
      `/academics/students/${STUDENT}/attendance`,
      { schoolId: SCHOOL, startDate: '2026-11-01', endDate: '2026-11-30' },
    ],
    ['classrooms', () => useStudentSections(STUDENT, SCHOOL), `/academics/students/${STUDENT}/sections`, { schoolId: SCHOOL }],
    ['grading policies', () => usePortalGradingPolicy(SCHOOL), '/academics/grading-policies', { schoolId: SCHOOL }],
    [
      'classwork',
      () => ({ isFetched: useStudentClasswork([SECTION], SCHOOL).queries[0].isFetched }),
      '/academics/classwork',
      { sectionId: SECTION, schoolId: SCHOOL },
    ],
  ]

  it.each(portalReads)('reads %s in the role of the portal a page sits in', async (_name, read, url, params) => {
    for (const role of ['Parent', 'Student'] as const) {
      sent.length = 0
      const { result } = renderHook(read, { wrapper: wrapperFor(role) })
      await waitFor(() => expect(result.current.isFetched).toBe(true))
      expect(request()).toEqual({ url, params, role })
    }
  })

  it('sends no role outside a portal, so staff act as their most senior role', async () => {
    const { result } = renderHook(() => usePortalStudentGrades(STUDENT, SCHOOL), { wrapper: wrapperFor() })
    await waitFor(() => expect(result.current.isFetched).toBe(true))
    expect(request().role).toBeUndefined()
  })

  it('reads the own-family view of a child as a Parent', async () => {
    const { result } = renderHook(() => usePortalStudentFamily(STUDENT, SCHOOL), { wrapper: wrapperFor('Parent') })
    await waitFor(() => expect(result.current.isFetched).toBe(true))
    expect(request()).toEqual({ url: `/academics/students/${STUDENT}/family`, params: { schoolId: SCHOOL }, role: 'Parent' })
  })
})
