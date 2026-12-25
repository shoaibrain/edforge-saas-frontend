/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MonthlyReport } from '../MonthlyReport'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const getReport = vi.fn()
const downloadCsv = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('../../../../lib/school/classrooms', async () => ({ ...(await vi.importActual<object>('../../../../lib/school/classrooms')), downloadCsv: (...a: unknown[]) => downloadCsv(...a) }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  getMonthlyAttendanceReport: (...a: unknown[]) => getReport(...a),
  getCalendarDays: async () => [{ date: '2026-11-02', isInstructionalDay: false }],
}))

const rows = [
  { studentId: 's1', studentName: 'Asha', gradeLevel: '5', presentDays: 14, absentDays: 1, excusedDays: 0, totalSchoolDays: 15, schoolDays: 18, reportingId: 'R1' },
  { studentId: 's2', studentName: 'Bina', gradeLevel: '5', presentDays: 10, absentDays: 3, excusedDays: 2, totalSchoolDays: 15, schoolDays: 18, reportingId: '' },
  { studentId: 's3', studentName: 'Chet', gradeLevel: 'UKG', presentDays: 15, absentDays: 0, excusedDays: 0, totalSchoolDays: 15, schoolDays: 18, reportingId: 'R3' },
]

const report = (calendarMonth: string, format?: string) => ({
  schoolId: 'school-1', academicYearId: 'y', calendarSystem: 'gregorian', calendarMonth, startDate: '2026-11-01', endDate: '2026-11-30', generatedAt: 'x',
  throughDate: '2026-11-18', schoolDays: 18, missingClassroomDays: [{ date: '2026-11-03', sectionIds: ['a'] }, { date: '2026-11-04', sectionIds: ['a'] }],
  excludedTestRecords: 0, reportingIdMissingCount: 1, reportingGradeUnmappedCount: 0, rowCount: 3, rows,
  ...(format === 'auto' ? { file: { templateId: 't', fileName: `return-${calendarMonth}.csv`, contentType: 'text/csv', content: 'a,b\n1,2' } } : {}),
})

const year = { yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }
const wrap = (calendarSystem = 'gregorian') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MonthlyReport schoolId="school-1" years={[year]} year={year} today="2026-11-18" calendarSystem={calendarSystem} onYear={() => undefined} onBack={() => undefined} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  search = {}
  ;[navigate, getReport, downloadCsv].forEach((f) => f.mockReset())
  navigate.mockImplementation((opts: { search?: unknown }) => {
    if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
  })
  getReport.mockImplementation(async (_s: string, _y: string, calendarMonth: string, format?: string) => report(calendarMonth, format))
})

describe('MonthlyReport', () => {
  it('opens on the current month and future months cannot be picked', () => {
    wrap()
    expect(screen.getByRole('button', { name: /November 2026/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /December 2026/ })).toBeDisabled()
    expect(getReport).toHaveBeenCalledWith('school-1', 'y', '2026-11')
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

  it('uses the server\'s school days and downloads the file the platform picks', async () => {
    wrap()
    await screen.findByRole('table', { name: '2 · Grades and students' })
    expect(screen.getByText(/18 school days in November 2026 on the school calendar/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Download report' }))
    expect(getReport).toHaveBeenLastCalledWith('school-1', 'y', '2026-11', 'auto')
    expect(downloadCsv).toHaveBeenCalledWith('a,b\n1,2', 'return-2026-11.csv')
  })

  it('a Bikram Sambat school picks school-calendar months and asks for them by their BS key', async () => {
    wrap('bikram_sambat')
    expect(screen.getByRole('button', { name: /Mangsir 2083/, pressed: true })).toBeInTheDocument()
    expect(getReport).toHaveBeenCalledWith('school-1', 'y', '2083-08')
  })

  it('says the report is not ready, with a retry, instead of showing zeros', async () => {
    getReport.mockRejectedValue({ response: { status: 503, data: { statusCode: 503, code: 'MONTHLY_REPORT_INCOMPLETE', message: 'x' } } })
    wrap()
    expect(await screen.findByText('The report isn\'t ready yet. Try again shortly.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('lists what to check: missing registers, reporting IDs and unmapped grades', async () => {
    wrap()
    const list = await screen.findByRole('list', { name: 'To check before you send it' })
    expect(within(list).getByText('School days with a classroom register not marked: 2')).toBeInTheDocument()
    expect(within(list).getByText('No reporting ID: 1 students')).toBeInTheDocument()
  })

  it('warns that the month is incomplete and lists the anomalies (edforge#1769)', async () => {
    getReport.mockImplementation(async (_s: string, _y: string, calendarMonth: string) => ({
      ...report(calendarMonth),
      complete: false,
      anomalies: { orphanRecords: 2, outOfSpanRecords: 0, offCalendarRecords: 1, pendingStudents: 0, undatedExitStudents: 0 },
      totals: { attendedDays: 39, expectedRate: 72.2, markedRate: 86.7, coveragePct: 83.3 },
    }))
    wrap()
    expect(await screen.findByText("This month's figures are not complete")).toBeInTheDocument()
    expect(screen.getByText('Attendance records for students who are not enrolled this year: 2')).toBeInTheDocument()
    expect(screen.getByText('Attendance records on days that are not school days: 1')).toBeInTheDocument()
    expect(screen.getByText('Days attended')).toBeInTheDocument()
    expect(screen.getByText('72.2%')).toBeInTheDocument()
  })

  it('shows no incomplete notice when the server says nothing or says complete', async () => {
    wrap()
    await screen.findByRole('table')
    expect(screen.queryByText("This month's figures are not complete")).not.toBeInTheDocument()
  })

  it('never names a reporting body', () => {
    const { container } = wrap()
    expect(container.textContent).not.toMatch(/IEMIS|Flash/i)
  })

  it('draws the school-day picture with CalendarGrid heat: school days heat, closures gold, fillers dimmed', async () => {
    const { container } = wrap()
    await screen.findByRole('table', { name: '2 · Grades and students' })
    const cell = (ad: string) => container.querySelector<HTMLButtonElement>(`[data-ad="${ad}"]`)!
    expect(cell('2026-11-03').getAttribute('data-heat')).toBe('present')
    expect(cell('2026-11-02').className).toContain('crayon-gold-soft')
    expect(cell('2026-11-02').getAttribute('data-heat')).toBeNull()
    expect(cell('2026-11-03').className).toContain('min-h-11')
    // 2026-11-01 is a Sunday: no filler; every cell has a spoken label naming school or closed day
    expect(cell('2026-11-03').getAttribute('aria-label')).toMatch(/school day/i)
    expect(cell('2026-11-02').getAttribute('aria-label')).toMatch(/holiday or weekend/i)
  })

  it('moves focus through the day grid by keyboard', async () => {
    const { container } = wrap()
    await screen.findByRole('table', { name: '2 · Grades and students' })
    const a = container.querySelector<HTMLButtonElement>('[data-ad="2026-11-03"]')!
    act(() => a.focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-11-04')
  })

  it('keeps the totals and no longer uses the hand-rolled gridcell spans', async () => {
    const { container } = wrap()
    await screen.findByRole('table', { name: '2 · Grades and students' })
    expect(screen.getByText(/18 school days in November 2026 on the school calendar/)).toBeInTheDocument()
    expect(container.querySelectorAll('span[role="gridcell"]')).toHaveLength(0)
  })
})
