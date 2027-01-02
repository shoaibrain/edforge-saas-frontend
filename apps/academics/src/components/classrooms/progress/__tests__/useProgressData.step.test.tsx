/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useProgressData } from '../useProgressData'

const urls: string[] = []
const roster = vi.hoisted(() => ({ students: [] as { studentId: string; studentName: string }[] }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(async (url: string) => {
    urls.push(url)
    if (url.includes('calendar-dates')) return []
    if (url.includes('/academic-years/current')) return { yearId: 'y1' }
    if (url.endsWith('/students')) return { students: roster.students }
    return { items: [], students: [], grades: [], hasMore: false }
  }),
  apiPost: vi.fn(async (url: string) => {
    urls.push(url)
    return {}
  }),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }) }))

const section = { sectionId: 'sec-1', schoolId: 'school-1', courseId: 'course-1', primaryTeacherId: 't1' } as SectionResponseDto

function wrap() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('Progress reads while a step is open (#717 C10)', () => {
  beforeEach(() => {
    urls.length = 0
    roster.students = []
  })

  it('sends no register, calendar, grade or trend reads while taking attendance', async () => {
    renderHook(() => useProgressData(section, 'school-1', undefined, { step: 'attendance' }), { wrapper: wrap() })
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(urls.filter((u) => /section-attendance|calendar-dates|grades|student-trends|classwork/.test(u))).toEqual([])
  })

  it('reads the register when no step is open', async () => {
    renderHook(() => useProgressData(section, 'school-1', undefined), { wrapper: wrap() })
    await waitFor(() => expect(urls.some((u) => u.includes('calendar-dates'))).toBe(true))
  })

  it('reads no register days for a classroom with nobody on its roster (NET-6)', async () => {
    renderHook(() => useProgressData(section, 'school-1', undefined), { wrapper: wrap() })
    await waitFor(() => expect(urls.some((u) => u.includes('calendar-dates'))).toBe(true))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    // Only the People panel's read of today, which the classroom page shares by key; no register day.
    expect(urls.filter((u) => u.includes('section-attendance')).length).toBeLessThanOrEqual(1)
  })

  it('reads the register days once the roster has students', async () => {
    roster.students = [{ studentId: 'st-1', studentName: 'Student One' }]
    renderHook(() => useProgressData(section, 'school-1', undefined), { wrapper: wrap() })
    await waitFor(() => expect(urls.filter((u) => u.includes('section-attendance')).length).toBeGreaterThan(1))
  })
})
