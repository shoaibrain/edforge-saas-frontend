/**
 * Every staff mutation refreshes what the People screens read: the roster
 * (profile header, Overview, Staff list), the accounts, the record and the
 * school's leave. The roster sits at ['staff','roster',schoolId], outside
 * staffKeys.lists(), so a lists-only refresh left those screens stale.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../../services/staff.service', () => ({
  staffService: {
    giveLogin: vi.fn().mockResolvedValue({}),
    updateEmploymentStatus: vi.fn().mockResolvedValue({}),
    archiveStaff: vi.fn().mockResolvedValue(undefined),
    updateStaff: vi.fn().mockResolvedValue({}),
    createStaff: vi.fn().mockResolvedValue({}),
    createLeaveRequest: vi.fn().mockResolvedValue({}),
    approveLeaveRequest: vi.fn().mockResolvedValue({}),
    rejectLeaveRequest: vi.fn().mockResolvedValue({}),
  },
}))

import {
  staffKeys,
  useApproveLeave,
  useArchiveStaff,
  useCreateLeaveRequest,
  useCreateStaff,
  useGiveLogin,
  useRejectLeave,
  useUpdateEmploymentStatus,
  useUpdateStaff,
} from '../useStaff'

const SCHOOL = 'school-1'
const roster = [...staffKeys.all, 'roster', SCHOOL]
const accounts = ['people', 'accounts', SCHOOL]
const leave = [...staffKeys.all, 'school-leave', SCHOOL, '2026-10-01', '2026-12-31']
const detail = staffKeys.detail('s1')

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  for (const key of [roster, accounts, leave, detail]) qc.setQueryData(key, { seeded: true })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const stale = () => [roster, accounts, leave, detail].map((key) => qc.getQueryState(key)?.isInvalidated)
  return { wrapper, stale }
}

const cases: Array<[string, () => { mutateAsync: (v: never) => Promise<unknown> }, unknown]> = [
  ['give login', useGiveLogin as never, 's1'],
  ['employment status', useUpdateEmploymentStatus as never, { staffId: 's1', data: { employmentStatus: 'resigned', effectiveDate: '2026-11-27' } }],
  ['archive', useArchiveStaff as never, { staffId: 's1' }],
  ['edit', useUpdateStaff as never, { staffId: 's1', data: {} }],
  ['create', useCreateStaff as never, {}],
  ['record leave', useCreateLeaveRequest as never, { staffId: 's1', data: {} }],
  ['approve leave', useApproveLeave as never, { staffId: 's1', leaveId: 'l1', data: {} }],
  ['reject leave', useRejectLeave as never, { staffId: 's1', leaveId: 'l1', data: {} }],
]

describe('staff mutations refresh the People reads', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(cases)('%s invalidates the roster, accounts, school leave and detail', async (_, hook, vars) => {
    const { wrapper, stale } = setup()
    const { result } = renderHook(() => hook(), { wrapper })
    await result.current.mutateAsync(vars as never)
    await waitFor(() => expect(stale()).toEqual([true, true, true, true]))
  })
})
