/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MonthlyReport } from '../MonthlyReport'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const exportMonth = vi.fn()
const backendPending = vi.fn()
const downloadCsv = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../lib/school/classrooms', async () => ({ ...(await vi.importActual<object>('../../../../lib/school/classrooms')), downloadCsv: (...a: unknown[]) => downloadCsv(...a) }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  exportIemisAttendance: (...a: unknown[]) => exportMonth(...a),
  getCalendarDays: async () => [{ date: '2026-11-02', isInstructionalDay: false }],
}))

const rows = [
  { studentId: 's1', studentName: 'Asha', gradeLevel: '5', presentDays: 14, absentDays: 1, excusedDays: 0, totalSchoolDays: 15 },
  { studentId: 's2', studentName: 'Bina', gradeLevel: '5', presentDays: 10, absentDays: 3, excusedDays: 2, totalSchoolDays: 15 },
  { studentId: 's3', studentName: 'Chet', gradeLevel: 'UKG', presentDays: 15, absentDays: 0, excusedDays: 0, totalSchoolDays: 15 },
]

const year = { yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }
const wrap = (calendarSystem = 'gregorian') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MonthlyReport schoolId="school-1" years={[year]} year={year} today="2026-11-18" calendarSystem={calendarSystem} onYear={() => undefined} onBack={() => undefined} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  search = {}
  ;[navigate, exportMonth, backendPending, downloadCsv].forEach((f) => f.mockReset())
  navigate.mockImplementation((opts: { search?: unknown }) => {
    if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
  })
  exportMonth.mockResolvedValue({ schoolId: 'school-1', yearMonth: '2026-11', generatedAt: 'x', rowCount: 3, rows })
})

describe('MonthlyReport', () => {
  it('opens on the current month and future months cannot be picked', () => {
    wrap()
    expect(screen.getByRole('button', { name: /November 2026/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /December 2026/ })).toBeDisabled()
    expect(exportMonth).toHaveBeenCalledWith('school-1', '2026-11', 'y')
  })

  it('shows grade rows with student-day totals and the all-grades row', async () => {
    wrap()
    const table = await screen.findByRole('table', { name: '2 · Grades and students' })
    expect(within(table).getByText('All grades · 3 students')).toBeInTheDocument()
    expect(within(table).getByText('86.7%')).toBeInTheDocument()
    expect(within(table).queryByText('Asha')).not.toBeInTheDocument()
  })

  it('With students lists each student under their grade', async () => {
    search = { rview: 'students' }
    wrap()
    const table = await screen.findByRole('table', { name: '2 · Grades and students' })
    expect(within(table).getByText('Asha')).toBeInTheDocument()
  })

  it('counts the month\'s school days from the calendar and downloads every row', async () => {
    wrap()
    expect(screen.getByText(/school days in November 2026 on the school calendar/)).toBeInTheDocument()
    await screen.findByRole('table', { name: '2 · Grades and students' })
    await userEvent.click(screen.getByRole('button', { name: 'Download report' }))
    expect(downloadCsv).toHaveBeenCalled()
    expect(String(downloadCsv.mock.calls[0][0]).split('\n')).toHaveLength(4)
    expect(downloadCsv.mock.calls[0][1]).toBe('attendance-2026-11.csv')
  })

  it('a school on the Bikram Sambat calendar hears that school-month reports wait on the backend', () => {
    wrap('bikram_sambat')
    expect(backendPending).toHaveBeenCalledWith('Monthly report by school month', ['GET /academics/attendance/reports/monthly · school-calendar month'])
  })

  it('never names a reporting body', () => {
    const { container } = wrap()
    expect(container.textContent).not.toMatch(/IEMIS|Flash/i)
  })
})
