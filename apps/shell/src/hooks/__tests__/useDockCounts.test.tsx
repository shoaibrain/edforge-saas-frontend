/**
 * The dock's badges (#756 §4.5, §11): read from what Today already loaded,
 * plus the one staff summary read for a school's leaders. No other request,
 * and never a module remote.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { schoolToday } from '@edforge/date-utils'

const TZ = 'Asia/Kathmandu'
const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  draftCount: undefined as number | undefined,
  policy: 'per_section_granular' as string,
  summaryCalls: [] as Array<{ enabled?: boolean }>,
}))

const service = vi.hoisted(() => ({
  getStaffSummary: vi.fn(async () => ({ schoolId: 'school-1', total: 30, byEmploymentStatus: { active: 30, terminated: 0 }, byAccessStatus: { none: 3, invited: 2, active: 24, disabled: 1 } })),
  getCurrentAcademicYear: vi.fn(),
  getAttendanceOverview: vi.fn(),
  getYearClassrooms: vi.fn(),
  getTeacherSections: vi.fn(),
  getAcademicsOverview: vi.fn(),
  getClosedExams: vi.fn(),
}))
vi.mock('../../services/home.service', async (importOriginal) => ({ ...(await importOriginal<object>()), ...service }))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useDashboardSummary: (_schoolId: string, _filters: unknown, options: { enabled?: boolean } = {}) => {
    state.summaryCalls.push(options)
    return { data: state.draftCount === undefined ? undefined : { draftTotals: { count: state.draftCount } } }
  },
}))
vi.mock('../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: TZ }),
  useSchoolConfiguration: () => ({ attendancePolicy: state.policy }),
  useTenant: () => ({ archetype: null }),
}))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))

import { useDockCounts } from '../useDockCounts'
import { homeKeys } from '../useHomeData'
import { currentAcademicYearKey } from '../../services/home.service'
import type { PhonePersona } from '../../lib/phone-persona'

const ADMIN = { userId: 'u-1', globalRole: 'TenantAdmin', assignments: {} }
const TEACHER = { userId: 'u-2', globalRole: 'StandardUser', assignments: { 'school-1': 'Teacher' } }
const ACCOUNTANT = { userId: 'u-3', globalRole: 'StandardUser', assignments: { 'school-1': 'Accountant' } }
const EVERYTHING = new Set(['home', 'academics', 'people', 'finance', 'people:staff', 'finance:invoices', 'academics:exams'])

/** What Today left in the cache: three classrooms due, one marked, one not expected today. */
function todayLoaded(client: QueryClient) {
  const today = schoolToday(TZ)
  client.setQueryData(currentAcademicYearKey('school-1'), { yearId: 'y-1', name: '2083' })
  client.setQueryData(homeKeys.attendanceOverview('school-1', 'y-1', today), {
    isInstructionalDay: true,
    sectionCompletion: {
      sections: [
        { sectionId: 's-1', name: '5 A', isComplete: true },
        { sectionId: 's-2', name: '5 B', isComplete: false },
        { sectionId: 's-3', name: '6 A', isComplete: false },
        { sectionId: 's-4', name: '6 B', isComplete: false, expected: false },
      ],
    },
  })
  client.setQueryData(homeKeys.classrooms('school-1', 'y-1'), [{ sectionId: 's-1' }, { sectionId: 's-2' }, { sectionId: 's-3' }, { sectionId: 's-4' }])
  client.setQueryData(homeKeys.teacherSections('school-1', 'y-1'), { items: [{ sectionId: 's-1' }, { sectionId: 's-3' }] })
  // Two closed exams with results built; one whose build failed; one published.
  client.setQueryData(homeKeys.closedExams('school-1', 'y-1'), {
    items: [
      { examName: 'Term 3', status: 'closed', resultGenerationStatus: 'generated' },
      { examName: 'Term 3', status: 'closed', resultGenerationStatus: 'generated' },
      { examName: 'Unit test', status: 'closed', resultGenerationStatus: 'failed' },
      { examName: 'Term 2', status: 'published', resultGenerationStatus: 'generated' },
    ],
  })
}

function setup(persona: PhonePersona, user: Record<string, unknown>, allowed: ReadonlySet<string> = EVERYTHING, seed = true) {
  state.user = user
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (seed) todayLoaded(client)
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useDockCounts(persona, allowed), { wrapper })
}

afterEach(() => {
  vi.clearAllMocks()
  state.draftCount = undefined
  state.summaryCalls = []
  state.policy = 'per_section_granular'
})

describe('useDockCounts', () => {
  it('a leader: the school’s classes not marked, staff who can’t sign in, draft invoices', async () => {
    state.draftCount = 7
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(result.current.staffCantSignIn).toBe(6))
    expect(result.current.classesNotMarked).toBe(2)
    expect(result.current.invoicesToIssue).toBe(7)
    expect(result.current.examsToPublish).toBe(2)
    expect(service.getStaffSummary).toHaveBeenCalledTimes(1)
    expect(service.getStaffSummary).toHaveBeenCalledWith('school-1')
  })

  it('no staff badge while the summary counts people who have left: its access counts can’t say who on staff can’t sign in (#777 QA 2)', async () => {
    service.getStaffSummary.mockResolvedValueOnce({
      schoolId: 'school-1', total: 25,
      byEmploymentStatus: { active: 19, terminated: 6 },
      byAccessStatus: { none: 3, invited: 12, active: 6, disabled: 4 },
    } as never)
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(service.getStaffSummary).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current.classesNotMarked).toBe(2))
    expect(result.current.staffCantSignIn).toBeUndefined()
  })

  it('adds no request but the staff summary: every other count is read from the cache', async () => {
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(result.current.staffCantSignIn).toBe(6))
    for (const read of [service.getCurrentAcademicYear, service.getAttendanceOverview, service.getYearClassrooms, service.getTeacherSections, service.getAcademicsOverview, service.getClosedExams]) {
      expect(read).not.toHaveBeenCalled()
    }
    expect(state.summaryCalls.length).toBeGreaterThan(0)
    expect(state.summaryCalls.every((options) => options.enabled === false)).toBe(true)
  })

  it('before Today has loaded, the cached counts are unknown and nothing is fetched for them', () => {
    const { result } = setup('principal', { ...ADMIN, globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }, EVERYTHING, false)
    expect(result.current.classesNotMarked).toBeUndefined()
    expect(result.current.invoicesToIssue).toBeUndefined()
    expect(result.current.examsToPublish).toBeUndefined()
    expect(service.getAttendanceOverview).not.toHaveBeenCalled()
    expect(service.getClosedExams).not.toHaveBeenCalled()
    expect(service.getCurrentAcademicYear).not.toHaveBeenCalled()
  })

  it('a teacher: only their own classrooms not marked, and no staff summary', () => {
    state.draftCount = 7
    const { result } = setup('teacher', TEACHER)
    expect(result.current.classesNotMarked).toBe(1)
    expect(result.current.staffCantSignIn).toBeUndefined()
    expect(result.current.invoicesToIssue).toBeUndefined()
    expect(result.current.examsToPublish).toBeUndefined()
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  it('an accountant: no counts the shell holds, and no request', () => {
    const { result } = setup('accountant', ACCOUNTANT)
    expect(result.current).toEqual({ classesNotMarked: undefined, staffCantSignIn: undefined, invoicesToIssue: undefined, examsToPublish: undefined })
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  it('a leader who may not open People, Invoices or Exams asks for none of them', () => {
    state.draftCount = 7
    const { result } = setup('admin', ADMIN, new Set(['home', 'academics']))
    expect(result.current.staffCantSignIn).toBeUndefined()
    expect(result.current.invoicesToIssue).toBeUndefined()
    expect(result.current.examsToPublish).toBeUndefined()
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  it('a principal persona the server would refuse (school Staff role) never asks for the summary', () => {
    const { result } = setup('principal', { userId: 'u-4', globalRole: 'StandardUser', assignments: { 'school-1': 'Staff' } })
    expect(result.current.staffCantSignIn).toBeUndefined()
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  describe('a once-a-day school counts its register classrooms, as Today does (T-1, #777 QA P-1)', () => {
    /** 5 A and 6 A keep the register; 5 B is a subject classroom. */
    function registers(client: QueryClient, flagged: string[]) {
      client.setQueryData(homeKeys.classrooms('school-1', 'y-1'), ['s-1', 's-2', 's-3', 's-4'].map((sectionId) => ({ sectionId, keepsDailyRegister: flagged.includes(sectionId) })))
    }

    it('a leader: register classrooms only, from the classroom reads Today made', async () => {
      state.policy = 'daily_presence'
      state.user = ADMIN
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      todayLoaded(client)
      registers(client, ['s-1', 's-3'])
      const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
      const { result } = renderHook(() => useDockCounts('admin', EVERYTHING), { wrapper })
      expect(result.current.classesNotMarked).toBe(1)
    })

    it('a leader: unknown when no classroom keeps the register, as Today leaves its class count out', () => {
      state.policy = 'daily_presence'
      state.user = ADMIN
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      todayLoaded(client)
      registers(client, [])
      const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
      const { result } = renderHook(() => useDockCounts('admin', EVERYTHING), { wrapper })
      expect(result.current.classesNotMarked).toBeUndefined()
      expect(result.current.examsToPublish).toBe(2)
    })

    it('a teacher: their own register classrooms; with none flagged, their classrooms on the overview', () => {
      state.policy = 'daily_presence'
      state.user = TEACHER
      for (const [flagged, expected] of [[['s-1'], 0], [[], 1]] as const) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        todayLoaded(client)
        registers(client, [...flagged])
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useDockCounts('teacher', EVERYTHING), { wrapper })
        expect(result.current.classesNotMarked).toBe(expected)
      }
    })
  })
})
