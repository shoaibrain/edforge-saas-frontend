/**
 * S-10: the roster read lags a write, so after adding students the roster is
 * left stale once its refetch lands, and the Students list reads it afresh
 * instead of keeping the old classroom count. Mocked at the API boundary.
 */
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { sectionKeys, useEnrollSectionStudents, useSectionRoster } from '../useSections'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(async () => ({ sectionId: 'sec-1', students: [{ studentId: 'a' }], totalCount: 1 })),
  apiPost: vi.fn(async () => ({ results: [{ studentId: 'b', status: 'enrolled' }] })),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPost } from '../../lib/api'

describe('useEnrollSectionStudents', () => {
  it('leaves the open roster stale after its refetch, so the next reader reads it again', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(
      () => ({ roster: useSectionRoster({ sectionId: 'sec-1', schoolId: 'school-1' }), enroll: useEnrollSectionStudents() }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.roster.isSuccess).toBe(true))

    await act(() => result.current.enroll.mutateAsync({ sectionId: 'sec-1', schoolId: 'school-1', studentIds: ['b'] }))

    expect(apiPost).toHaveBeenCalledWith('/academics/sections/sec-1/students/batch?schoolId=school-1', { studentIds: ['b'] })
    await waitFor(() => expect(apiGet).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(client.getQueryState(sectionKeys.roster('sec-1'))?.isInvalidated).toBe(true))
  })
})
