/**
 * The dock's badges (#756 §4.5, §11): read from what Today already loaded,
 * plus the staff summary for a school's leaders, and the day's timetable once
 * there is a class to count. No other request, and never a module remote.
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
  overdue30: undefined as number | undefined,
  policy: 'per_section_granular' as string,
  summaryCalls: [] as Array<{ enabled?: boolean }>,
  firstPeriodEnd: '00:00',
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
// The school also lists a period no class meets in today, over by midnight.
vi.mock('../../services/class-period.service', async (importOriginal) => ({ ...(await importOriginal<object>()), getClassPeriods: async () => ({ items: [{ endTime: '00:00', isAcademic: true }] }) }))
vi.mock('@edforge/api-client/hooks', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSchoolTimetable: (_schoolId: string, _date: string, { canRead }: { canRead?: boolean } = {}) => ({ state: canRead ? 'ready' : 'refused', data: canRead ? { periods: [{ endTime: state.firstPeriodEnd }] } : undefined }),
}))
vi.mock('../../services/home.service', async (importOriginal) => ({ ...(await importOriginal<object>()), ...service }))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useDashboardSummary: (_schoolId: string, _filters: unknown, options: { enabled?: boolean } = {}) => {
    state.summaryCalls.push(options)
    if (state.draftCount === undefined && state.overdue30 === undefined) return { data: undefined }
    return {
      data: {
        draftTotals: { count: state.draftCount },
        ...(state.overdue30 === undefined ? {} : { overdueAccounts: { over30: state.overdue30, asOf: '2026-12-05' } }),
      },
    }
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
const EVERYTHING = new Set(['home', 'academics', 'people', 'finance', 'people:staff', 'finance:invoices', 'finance:accounts', 'academics:exams'])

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
  state.overdue30 = undefined
  state.summaryCalls = []
  state.policy = 'per_section_granular'
  state.firstPeriodEnd = '00:00'
})

describe('useDockCounts', () => {
  it('a leader: the school’s classes not marked, staff who can’t sign in, draft invoices', async () => {
    state.draftCount = 7
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(result.current.staffCantSignIn).toBe(6))
    await waitFor(() => expect(result.current.classesNotMarked).toBe(2))
    expect(result.current.invoicesToIssue).toBe(7)
    expect(result.current.examsToPublish).toBe(2)
    expect(service.getStaffSummary).toHaveBeenCalledTimes(1)
    expect(service.getStaffSummary).toHaveBeenCalledWith('school-1')
  })

  it('says nothing about a school’s classes before its first period has ended', async () => {
    state.firstPeriodEnd = '24:00'
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(result.current.staffCantSignIn).toBe(6))
    expect(result.current.classesNotMarked).toBeUndefined()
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

  it('the staff badge is back when the summary counts people on staff only, whoever has left (#1612)', async () => {
    service.getStaffSummary.mockResolvedValueOnce({
      schoolId: 'school-1', total: 25,
      byEmploymentStatus: { active: 19, terminated: 6 },
      byAccessStatus: { none: 3, invited: 11, active: 5, disabled: 0 },
      byAccessStatusScope: 'on_staff',
    } as never)
    const { result } = setup('admin', ADMIN)
    await waitFor(() => expect(result.current.staffCantSignIn).toBe(14))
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

  it('a teacher: only their own classrooms not marked, and no staff summary', async () => {
    state.draftCount = 7
    const { result } = setup('teacher', TEACHER)
    await waitFor(() => expect(result.current.classesNotMarked).toBe(1))
    expect(result.current.staffCantSignIn).toBeUndefined()
    expect(result.current.invoicesToIssue).toBeUndefined()
    expect(result.current.examsToPublish).toBeUndefined()
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  it('an accountant: before the summary is cached, no counts the shell holds, and no request', () => {
    const { result } = setup('accountant', ACCOUNTANT)
    expect(result.current).toEqual({ classesNotMarked: undefined, staffCantSignIn: undefined, invoicesToIssue: undefined, examsToPublish: undefined, accountsOverdue30: undefined })
    expect(service.getStaffSummary).not.toHaveBeenCalled()
  })

  it('accounts overdue more than 30 days, from the cached dashboard summary: the accountant and a leader who may open Accounts (#1610)', () => {
    state.overdue30 = 9
    expect(setup('accountant', ACCOUNTANT).result.current.accountsOverdue30).toBe(9)
    expect(setup('admin', ADMIN).result.current.accountsOverdue30).toBe(9)
    expect(setup('admin', ADMIN, new Set(['home', 'finance', 'finance:invoices'])).result.current.accountsOverdue30).toBeUndefined()
    expect(setup('teacher', TEACHER).result.current.accountsOverdue30).toBeUndefined()
    expect(state.summaryCalls.every((options) => options.enabled === false)).toBe(true)
  })

  it('accounts overdue stays unknown when the summary has no overdueAccounts (an older server)', () => {
    state.draftCount = 7
    const { result } = setup('accountant', ACCOUNTANT)
    expect(result.current.accountsOverdue30).toBeUndefined()
    expect(setup('admin', ADMIN).result.current.accountsOverdue30).toBeUndefined()
  })

  it('a leader who may not open People, Invoices or Exams asks for none of them', () => {
    state.draftCount = 7
    state.overdue30 = 9
    const { result } = setup('admin', ADMIN, new Set(['home', 'academics']))
    expect(result.current.staffCantSignIn).toBeUndefined()
    expect(result.current.invoicesToIssue).toBeUndefined()
    expect(result.current.accountsOverdue30).toBeUndefined()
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
      await waitFor(() => expect(result.current.classesNotMarked).toBe(1))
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

    /** The overview as Today cached it, with the server's mode on it. */
    function serverMode(client: QueryClient, effectiveMode: string, expectedAll = false) {
      const key = homeKeys.attendanceOverview('school-1', 'y-1', schoolToday(TZ))
      const overview = client.getQueryData<{ sectionCompletion: { sections: Array<Record<string, unknown>> } }>(key)!
      const sections = expectedAll ? overview.sectionCompletion.sections.map((s) => ({ ...s, expected: s.expected ?? true })) : overview.sectionCompletion.sections
      client.setQueryData(key, { ...overview, effectiveMode, sectionCompletion: { ...overview.sectionCompletion, sections } })
    }

    function leader(effectiveMode: string | null, flagged: string[], expectedAll = false) {
      state.user = ADMIN
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      todayLoaded(client)
      registers(client, flagged)
      if (effectiveMode) serverMode(client, effectiveMode, expectedAll)
      const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
      return renderHook(() => useDockCounts('admin', EVERYTHING), { wrapper }).result
    }

    it("the overview's effectiveMode wins over the school's setting (#1611 T-1)", async () => {
      // The setting says per-period; the server counted the day once a day.
      const r173 = leader('daily_presence', ['s-1', 's-3'])
      await waitFor(() => expect(r173.current.classesNotMarked).toBe(1))
      state.policy = 'daily_presence'
      const r299 = leader('per_section_granular', ['s-1', 's-3'])
      await waitFor(() => expect(r299.current.classesNotMarked).toBe(2))
    })

    it("under the server's daily_presence with no register flagged, unknown even though every classroom is expected", () => {
      expect(leader('daily_presence', [], true).current.classesNotMarked).toBeUndefined()
    })

    it('without effectiveMode the inferred policy stands', async () => {
      const r692 = leader(null, ['s-1', 's-3'])
      await waitFor(() => expect(r692.current.classesNotMarked).toBe(2))
      state.policy = 'daily_presence'
      const r806 = leader(null, ['s-1', 's-3'])
      await waitFor(() => expect(r806.current.classesNotMarked).toBe(1))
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
