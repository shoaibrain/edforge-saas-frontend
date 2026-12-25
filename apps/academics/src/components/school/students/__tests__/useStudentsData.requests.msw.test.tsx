/**
 * A1 (S1-03, #808): the Students list over MSW with the real hooks. The rows
 * carry their classrooms and attendance rate, so loading the list makes no
 * per-classroom roster read and no chunked student-trends read.
 *
 * S4-04 (#868): the families come with their member ids in one list read
 * (`includeMembers=true`), over the real family hooks; no family is read on
 * its own, even one the list gives without member ids.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'

// The workspace MSW server (started by the root vitest setup), loaded by a
// non-literal path so the academics typecheck does not pull in test-utils.
const SERVER_MODULE = '../../../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

// A well-formed (unsigned) token, so the API client reads its tenant without a warning.
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'ten-1' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
const denied = vi.hoisted(() => new Set<string>())
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: (_action: string, resource: string) => !denied.has(resource),
    useResourcePermissions: () => ({ create: false }),
    // A principal: the family list is open to this role.
    ABACContext: createContext({ user: { globalRole: 'User', assignments: { 'sch-1': 'Principal' } }, isFullAccess: false }),
  }
})
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => ({ todayAttendanceSummary: null }) }))
vi.mock('../../../../hooks/useYearLabel', () => ({ useYearLabel: () => () => '2083', useYearFileLabel: () => () => '2083' }))

import { useStudentsData } from '../useStudentsData'

const SCHOOL = 'sch-1'
const rows = Array.from({ length: 120 }, (_, i) => ({
  studentId: `stu-${i}`,
  firstName: `First${i}`,
  lastName: 'Last',
  currentGradeLevel: String((i % 10) + 1),
  status: 'active',
  guardians: [],
  sections: [{ sectionId: `sec-${i % 10}`, sectionName: `Grade ${(i % 10) + 1} A`, sectionNumber: 'A' }],
  attendanceRate: { studentId: `stu-${i}`, presentDays: 50, recordedDays: 60, rate: 83.3 },
}))
const sections = Array.from({ length: 10 }, (_, i) => ({ sectionId: `sec-${i}`, sectionName: `Grade ${i + 1} A`, sectionNumber: 'A' }))
// 40 families of three; the last is listed without member ids, the way an older server listed every family.
let families: Record<string, unknown>[]
const familyRows = () =>
  Array.from({ length: 40 }, (_, i) => ({
    id: `fam-${i}`,
    name: `Family ${i}`,
    primaryContact: { name: `Guardian ${i}`, phone: '9841000000' },
    ...(i < 39 ? { memberStudentIds: [`stu-${i * 3}`, `stu-${i * 3 + 1}`, `stu-${i * 3 + 2}`] } : {}),
  }))

let asked: string[]
const log = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  // Whatever the API base, keep the path from the service root on.
  asked.push(url.pathname.replace(/^.*?(?=\/(academics|schools)\/)/, '') + url.search)
}

beforeEach(() => {
  denied.clear()
  asked = []
  families = familyRows()
  server.events.on('request:start', log)
  server.use(
    http.get('*/schools/:schoolId/academic-years/current', () => HttpResponse.json({ yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13' })),
    http.get('*/schools/:schoolId/academic-years/:yearId/grading-periods', () =>
      HttpResponse.json([{ termId: 't2', name: 'Second term', startDate: '2026-08-16', endDate: '2026-12-31', sequence: 2, isCurrent: true }]),
    ),
    http.get('*/academics/students', () => HttpResponse.json({ items: rows, hasMore: false, total: rows.length })),
    http.get('*/academics/sections', () => HttpResponse.json({ items: sections, hasMore: false })),
    http.get('*/academics/sections/:sectionId/students', () => HttpResponse.json({ students: [] })),
    http.get('*/academics/attendance/student-trends', () => HttpResponse.json({ trends: {} })),
    http.get('*/academics/attendance/alerts', () => HttpResponse.json({ alerts: [], totalAtRiskCount: 0 })),
    http.get('*/academics/schools/:schoolId/families', () => HttpResponse.json({ items: families, hasMore: false })),
    http.get('*/academics/schools/:schoolId/families/:familyId/members', () => HttpResponse.json({ items: [] })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', log)
  cleanup()
  server.resetHandlers()
})

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('Students list requests (A1)', () => {
  it('fills both columns from one students read: no roster, trend or alert-summary read', async () => {
    const { result } = renderHook(() => useStudentsData(SCHOOL), { wrapper })
    await waitFor(() => expect(result.current.loading.roster).toBe(false))
    await waitFor(() => expect(result.current.classrooms?.size).toBe(120))

    expect(result.current.rates.get('stu-7')).toBe(83.3)
    expect(result.current.classroomsOf.get('stu-7')).toEqual([{ sectionId: 'sec-7', title: 'Grade 8 A' }])

    const lists = asked.filter((u) => u.startsWith('/academics/students?'))
    expect(lists).toHaveLength(1)
    expect(decodeURIComponent(lists[0])).toContain('include=sections,attendanceRate')
    expect(lists[0]).toContain('termId=t2')
    expect(asked.filter((u) => /\/academics\/sections\/[^/?]+\/students/.test(u))).toEqual([])
    expect(asked.filter((u) => u.startsWith('/academics/attendance/student-trends'))).toEqual([])
    expect(asked.filter((u) => u.startsWith('/academics/attendance/alerts'))).toEqual([])
  })

  it('reads the families once with their member ids, and no family on its own (S4-04)', async () => {
    const { result } = renderHook(() => useStudentsData(SCHOOL), { wrapper })
    await waitFor(() => expect(result.current.loading.roster).toBe(false))
    await waitFor(() => expect(result.current.loading.families).toBe(false))
    await waitFor(() => expect(result.current.families).toHaveLength(40))

    expect(result.current.familiesOn).toBe(true)
    expect(result.current.familyOf.get('stu-4')).toEqual({ familyId: 'fam-1', name: 'Family 1' })
    // The family listed without member ids shows none; nothing reads them.
    expect(result.current.families.at(-1)).toMatchObject({ familyId: 'fam-39', studentIds: [] })
    expect(result.current.familyOf.has('stu-117')).toBe(false)

    const familyReads = asked.filter((u) => u.startsWith(`/academics/schools/${SCHOOL}/families`))
    expect(familyReads).toEqual([`/academics/schools/${SCHOOL}/families?limit=200&includeMembers=true&include=members`])
    expect(asked.filter((u) => /\/families\/[^/?]+\/members/.test(u))).toEqual([])
  })

  it('an accountant (no scheduling or attendance) asks for neither enrichment, no sections, and shows no today figure', async () => {
    denied.add('scheduling')
    denied.add('attendance')
    const { result } = renderHook(() => useStudentsData(SCHOOL), { wrapper })
    await waitFor(() => expect(result.current.loading.roster).toBe(false))

    expect(result.current.attendanceOn).toBe(false)
    expect(result.current.todayMarks).toBeNull()
    expect(result.current.classrooms).toBeNull()
    expect(result.current.loading.classrooms).toBe(false)
    expect(result.current.students).toHaveLength(120)
    const lists = asked.filter((u) => u.startsWith('/academics/students?'))
    expect(lists).toHaveLength(1)
    expect(decodeURIComponent(lists[0])).not.toContain('include=')
    expect(asked.filter((u) => u.startsWith('/academics/sections'))).toEqual([])
  })
})
