/**
 * The Schools hub's reader (S12-03, L-22): each school's students marked of
 * enrolled from the day summary Today reads, the enrolment across the year's
 * open classrooms as the fallback, and the week's line with today's point
 * only once every classroom is taken. No read beyond the ones it made.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { schoolToday } from '@edforge/date-utils'

const state = vi.hoisted(() => ({ taken: 1, summary: true, calls: [] as string[], gaps: [] as Array<Record<string, unknown>> }))

vi.mock('../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'Asia/Kathmandu' }) }))
vi.mock('../../services/home.service', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCurrentAcademicYear: async (id: string) => {
    state.calls.push(`year:${id}`)
    return { yearId: 'y1', name: '2083', startDate: '', endDate: '', status: 'active' }
  },
  getAttendanceOverview: async (id: string) => {
    state.calls.push(`overview:${id}`)
    return {
      isInstructionalDay: true,
      todaySummary: state.summary ? { date: '', totalStudents: 272, totalRecorded: 113, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: 38 } : undefined,
      sectionCompletion: {
        totalSections: 2,
        sectionsWithAttendance: state.taken,
        sections: [
          { sectionId: 'a', sectionNumber: '1', courseName: 'Class 1', studentCount: 40, recordedCount: 40, isComplete: true },
          { sectionId: 'b', sectionNumber: '1', courseName: 'Class 2', studentCount: 40, recordedCount: 0, isComplete: state.taken >= 2 },
        ],
      },
    }
  },
  getYearClassrooms: async (id: string) => {
    state.calls.push(`classrooms:${id}`)
    return [{ sectionId: 'a', currentEnrollment: 130 }, { sectionId: 'b', currentEnrollment: 142 }]
  },
  getAttendanceTrend: async (id: string) => {
    state.calls.push(`trend:${id}`)
    const today = schoolToday('Asia/Kathmandu')
    return [
      ...Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${String(20 + i).padStart(2, '0')}`, attendanceRate: 90 + i })),
      ...state.gaps,
      { date: today, attendanceRate: 40 },
    ]
  },
}))
vi.mock('@edforge/finance-services', () => ({
  getDashboardSummary: vi.fn(),
  owedSummary: vi.fn(),
  paymentKeys: { dashboard: (id: string) => ['payments', 'dashboard', id] },
}))

import { useSchoolPulses } from '../useSchoolPulses'

function read() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const ids = ['s1']
  return renderHook(() => useSchoolPulses(ids, new Set(ids), false), { wrapper }).result
}

beforeEach(() => {
  Object.assign(state, { taken: 1, summary: true, calls: [], gaps: [] })
})

describe('useSchoolPulses (S12-03)', () => {
  it('gives students marked of enrolled, and the enrolment across the open classrooms', async () => {
    const result = read()
    await waitFor(() => expect(result.current.s1.settled).toBe(true))
    expect(result.current.s1.students).toEqual({ marked: 113, enrolled: 272 })
    await waitFor(() => expect(result.current.s1.studentsInYear).toBe(272))
  })

  it('gives no students marked without the day summary, never a 0', async () => {
    state.summary = false
    const result = read()
    await waitFor(() => expect(result.current.s1.settled).toBe(true))
    expect(result.current.s1.students).toBeNull()
  })

  it('leaves today’s point off the week’s line while classrooms are still to mark', async () => {
    const result = read()
    await waitFor(() => expect(result.current.s1.week).toHaveLength(7))
    expect(result.current.s1.week).toEqual([90, 91, 92, 93, 94, 95, 96])
  })

  it('leaves unmarked and unreadable days out of the line instead of plotting 0% (edforge#1769)', async () => {
    state.gaps = [
      { date: '2026-11-27', attendanceRate: 0, dayState: 'unmarked' },
      { date: '2026-11-28', attendanceRate: 0, dayState: 'unavailable' },
      { date: '2026-11-29', attendanceRate: 0, totalRecorded: 0 },
    ]
    const result = read()
    await waitFor(() => expect(result.current.s1.week).toHaveLength(7))
    expect(result.current.s1.week).toEqual([90, 91, 92, 93, 94, 95, 96])
  })

  it('adds today’s point once every classroom is taken', async () => {
    state.taken = 2
    const result = read()
    await waitFor(() => expect(result.current.s1.week.at(-1)).toBe(40))
    expect(result.current.s1.week).toEqual([91, 92, 93, 94, 95, 96, 40])
  })

  it('makes the reads Today makes, once each, and no money read without billing access', async () => {
    const result = read()
    await waitFor(() => expect(result.current.s1.settled).toBe(true))
    await waitFor(() => expect(state.calls).toContain('trend:s1'))
    expect([...state.calls].sort()).toEqual(['classrooms:s1', 'overview:s1', 'trend:s1', 'year:s1'])
  })
})
