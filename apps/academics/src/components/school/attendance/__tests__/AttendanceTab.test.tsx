/**
 * The old Classrooms › Attendance tab is a legacy entry (S10-01, #926): the
 * plain link lands on the Academics overview; the monthly report stays, for
 * the current year, and its back link returns to the overview.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const navigate = vi.hoisted(() => vi.fn())
const redirect = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => search.current,
  useNavigate: () => navigate,
  Navigate: (props: Record<string, unknown>) => {
    redirect(props)
    return null
  },
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../MonthlyReport', () => ({
  MonthlyReport: ({ year, onBack }: { year: { name: string }; onBack: () => void }) => (
    <button type="button" onClick={onBack}>
      Report {year.name}
    </button>
  ),
}))
vi.mock('../PhoneMonthlyReport', () => ({ PhoneMonthlyReport: () => null }))

import { AttendanceTab } from '../AttendanceTab'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

beforeEach(() => {
  navigate.mockReset()
  redirect.mockReset()
  apiGet.mockReset()
  apiGet.mockResolvedValue({
    items: [
      { yearId: 'y0', name: '2082', isCurrent: false, startDate: '2025-04-14', endDate: '2026-04-13' },
      { yearId: 'y1', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' },
    ],
  })
})

describe('AttendanceTab (legacy entry)', () => {
  it('lands the plain link on the Academics overview', () => {
    search.current = { tab: 'attendance' }
    render(<AttendanceTab />, { wrapper })
    expect(redirect).toHaveBeenCalledWith(expect.objectContaining({ to: '/', replace: true }))
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('keeps the monthly report for the current year, and goes back to the overview', async () => {
    search.current = { tab: 'attendance', mode: 'report' }
    render(<AttendanceTab />, { wrapper })
    fireEvent.click(await screen.findByRole('button', { name: 'Report 2083' }))
    expect(redirect).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith({ to: '/', search: {} })
  })
})
