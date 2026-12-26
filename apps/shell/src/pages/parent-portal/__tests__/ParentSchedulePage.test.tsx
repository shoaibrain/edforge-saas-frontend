/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const at = vi.hoisted(() => ({ child: null as null | Record<string, string> }))

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useShell: () => ({ activeSchool: { name: 'Alder Ridge School' }, activeSchoolYear: { id: 'y1' } }),
}))
vi.mock('../ParentPortalLayout', () => ({
  useParentPortal: () => ({ activeChild: at.child }),
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

import { apiGet } from '../../../lib/api'
import ParentSchedulePage from '../ParentSchedulePage'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>

const BELL = {
  bellScheduleId: 'bs-1',
  bellScheduleName: 'Regular Bell',
  isDefault: true,
  isActive: true,
  startTime: '09:00',
  endTime: '15:15',
  classPeriods: [
    { periodNumber: 1, classPeriodName: 'Period 1', startTime: '09:00', endTime: '09:45', durationMinutes: 45, isAcademic: true, periodType: 'instructional' },
  ],
}

const SECTION = { sectionId: 'sec-1', courseId: 'c1', sectionName: 'A', courseName: 'Science', teacherName: 'Test Teacher', room: 'Lab 1', periodId: '1' }

function serve(sections: unknown[], bells: unknown[]) {
  mockedGet.mockImplementation((url: string) =>
    Promise.resolve(url.endsWith('/sections') ? sections : { items: bells }),
  )
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParentSchedulePage />
    </QueryClientProvider>,
  )
}

describe('ParentSchedulePage', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    at.child = { studentId: 'stu-1', schoolId: 'school-1', firstName: 'Ava', gradeLevel: '5' }
  })

  it('asks the parent to select a child when none is active', () => {
    at.child = null
    renderPage()
    expect(screen.getByText('empty.selectChild')).toBeInTheDocument()
    expect(mockedGet).not.toHaveBeenCalled()
  })

  it('says nothing is published when there are no courses and no bell schedule', async () => {
    serve([], [])
    renderPage()
    expect(await screen.findByText('No timetable has been published for Ava yet.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Ava's week.")
    expect(screen.getByText('No courses are assigned to Ava for the current term yet.')).toBeInTheDocument()
  })

  it('shows the course count, school hours and course card once loaded', async () => {
    serve([SECTION], [BELL])
    renderPage()
    expect(await screen.findByText('1 enrolled course · school hours 9:00 am – 3:15 pm.')).toBeInTheDocument()
    expect(screen.getByText('9:00 am–9:45 am')).toBeInTheDocument()
    expect(screen.getByText('Grade 5')).toBeInTheDocument()
    expect(screen.getByText('at Alder Ridge School')).toBeInTheDocument()
    expect(screen.queryByText(/No timetable published yet/)).not.toBeInTheDocument()
  })

  it('prints the page from the Print button', () => {
    serve([], [])
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })

  it.each([['courses', true], ['bell schedule', false]])('says the page could not load when the %s read fails, and reads again', async (_read, sectionsFail) => {
    mockedGet.mockImplementation((url: string) =>
      url.endsWith('/sections') === sectionsFail ? Promise.reject(new Error('down')) : Promise.resolve(sectionsFail ? { items: [BELL] } : [SECTION]),
    )
    renderPage()
    expect(await screen.findByText('empty.errorRetry')).toBeInTheDocument()
    expect(screen.queryByText(/No timetable|No courses/)).not.toBeInTheDocument()
    const calls = mockedGet.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'empty.retry' }))
    await vi.waitFor(() => expect(mockedGet.mock.calls.length).toBeGreaterThan(calls))
  })
})
