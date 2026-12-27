import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePortalAttendanceSummary } from '../usePortalStudentAttendance'

const apiGet = vi.fn()
vi.mock('../../lib/api', () => ({ apiGet: (...args: unknown[]) => apiGet(...args) }))
vi.mock('../../lib/portal-role', () => ({ usePortalRequest: () => undefined }))

const sent = {
  studentId: 'stu-1', studentName: 'Maya', schoolId: 'sch-1', totalDays: 20,
  present: 17, absent: 1, late: 2, excused: 0, halfDay: 0, attendanceRate: 95,
  dateRange: { start: '2026-08-01', end: '2026-12-14' },
}

function read() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => usePortalAttendanceSummary('stu-1', 'sch-1'), { wrapper })
}

describe('usePortalAttendanceSummary', () => {
  it('reads the counts as the server names them', async () => {
    apiGet.mockResolvedValue(sent)
    const { result } = read()
    await waitFor(() => expect(result.current.data).toMatchObject({ presentDays: 17, absentDays: 1, lateDays: 2, excusedDays: 0 }))
  })

  it.each(['totalDays', 'present', 'absent', 'late', 'excused'])('fails the read when %s does not arrive', async (count) => {
    apiGet.mockResolvedValue({ ...sent, [count]: undefined })
    const { result } = read()
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })
})
