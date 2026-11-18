/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ClassroomRow } from '../../../../lib/school/classrooms'
import { AttendanceTab } from '../AttendanceTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const backendPending = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  Link: ({ children, to, params, search: s, ...rest }: { children: ReactNode; to: string; params?: { sectionId?: string }; search?: Record<string, unknown> }) => (
    <a href={`${to.replace('$sectionId', params?.sectionId ?? '')}${s ? `?${new URLSearchParams(Object.entries(s).filter(([, v]) => v !== undefined) as [string, string][])}` : ''}`} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', weekStartsOn: 'sunday' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../MonthlyReport', () => ({ MonthlyReport: () => <p>Monthly report page</p> }))
vi.mock('../../../../services/academics.service', async () => ({ ...(await vi.importActual<object>('../../../../services/academics.service')), getCalendarDays: async () => [] }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useAttendancePolicy: () => ({ data: { countingPolicy: { chronicThresholdPct: 10, excusedTreatment: 'absent_for_rate' } } }),
  useAttendanceOverview: () => ({
    data: {
      trend: [
        { date: '2026-11-16', attendanceRate: 95 },
        { date: '2026-11-17', attendanceRate: 88 },
      ],
      dayOfWeekPattern: { Sunday: { avgRate: 95, avgAbsent: 1 }, Friday: { avgRate: 89.5, avgAbsent: 3 }, Saturday: { avgRate: 50, avgAbsent: 9 } },
    },
  }),
}))
vi.mock('../../gradebook/useStudentRates', () => ({
  useStudentTrends: () => ({ trends: new Map([['s1', { rate: 80, totalDays: 60, absentDays: 12 }], ['s2', { rate: 98, totalDays: 60, absentDays: 1 }], ['s3', { rate: 50, totalDays: 3, absentDays: 1 }]]), isLoading: false }),
}))

const row = (id: string, title: string, state: 'taken' | 'not_taken' | 'in_progress', recorded: number, total: number) =>
  ({ id, title, isActive: true, grades: ['5'], teacherName: 'Sunita Thapa', today: { state, recorded, total }, marks: null }) as unknown as ClassroomRow

vi.mock('../../classrooms/useClassroomsData', () => ({
  useClassroomsData: () => ({
    rows: [row('a', 'Grade 5 B', 'taken', 2, 2), row('b', 'Social 4B', 'not_taken', 0, 1)],
    rosters: new Map([
      ['a', [{ studentId: 's1', studentName: 'Asha', currentGradeLevel: '5' }, { studentId: 's2', studentName: 'Bina', currentGradeLevel: '5' }]],
      ['b', [{ studentId: 's3', studentName: 'Chet', currentGradeLevel: '4' }]],
    ]),
    dayRecords: new Map([['a', [{ studentId: 's1', studentName: 'Asha', sectionId: 'a', status: 'late' }, { studentId: 's2', studentName: 'Bina', sectionId: 'a', status: 'absent' }]]]),
    day: '2026-11-18',
    today: '2026-11-18',
    todayKind: 'school',
    calendarSystem: 'gregorian',
    years: [{ yearId: 'y', name: '2083', isCurrent: true }],
    year: { yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14' },
    term: { termId: 't', name: 'First term' },
    isLoading: false,
  }),
}))

const wrap = () => render(<QueryClientProvider client={new QueryClient()}><AttendanceTab /></QueryClientProvider>)

beforeEach(() => {
  search = {}
  navigate.mockClear()
  backendPending.mockClear()
})

describe('AttendanceTab', () => {
  it('counts classrooms taken and students at school by the policy', () => {
    wrap()
    const hero = screen.getByRole('region', { name: "Where the school's attendance stands" })
    expect(within(hero).getByText('1 of 2')).toBeInTheDocument()
    expect(within(hero).getByText('50%')).toBeInTheDocument()
    expect(within(hero).getByText('2 of 3 students marked')).toBeInTheDocument()
    expect(within(hero).getByText('1 absent, no reason yet · 1 tardy, counted present')).toBeInTheDocument()
  })

  it('lists not-taken classrooms first, each opening Take attendance', () => {
    wrap()
    const tiles = screen.getAllByRole('link', { name: /Open Take attendance/ })
    expect(tiles[0]).toHaveAttribute('href', '/classrooms/b?tab=progress&mode=attendance')
  })

  it('watch list shows students missing 10% or more and leaves the too-new out', () => {
    wrap()
    const watch = screen.getByRole('region', { name: 'missing 10% or more' })
    expect(within(watch).getByText('Asha')).toBeInTheDocument()
    expect(within(watch).queryByText('Chet')).not.toBeInTheDocument()
    expect(within(watch).getByText('1 student with fewer than 10 school days since joining is not judged yet.')).toBeInTheDocument()
  })

  it('by weekday follows the school week, so Saturday is left out', () => {
    wrap()
    const week = screen.getByRole('figure', { name: 'By weekday' })
    expect(within(week).getByText('Friday')).toBeInTheDocument()
    expect(within(week).queryByText('Saturday')).not.toBeInTheDocument()
  })

  it('stepping back moves to the previous school day through the URL', async () => {
    wrap()
    await userEvent.click(screen.getByRole('button', { name: 'Previous school day' }))
    expect(search.date).toBe('2026-11-17')
  })

  it('texting guardians waits on the backend', async () => {
    wrap()
    await userEvent.click(screen.getByRole('button', { name: "Text guardians of today's absentees" }))
    expect(backendPending).toHaveBeenCalled()
  })

  it('the Export menu opens the monthly report page', async () => {
    const view = wrap()
    await userEvent.click(screen.getByRole('button', { name: 'Export' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Monthly attendance report' }))
    expect(search.mode).toBe('report')
    view.unmount()
    wrap()
    expect(screen.getByText('Monthly report page')).toBeInTheDocument()
  })
})
