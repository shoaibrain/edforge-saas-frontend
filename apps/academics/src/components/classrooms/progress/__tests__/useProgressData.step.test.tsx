/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useProgressData } from '../useProgressData'

const urls: string[] = []
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(async (url: string) => {
    urls.push(url)
    if (url.includes('calendar-dates')) return []
    if (url.includes('/academic-years/current')) return { yearId: 'y1' }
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
  })

  it('sends no register, calendar, grade or trend reads while taking attendance', async () => {
    renderHook(() => useProgressData(section, 'school-1', undefined, { step: 'attendance' }), { wrapper: wrap() })
    await new Promise((r) => setTimeout(r, 50))
    expect(urls.filter((u) => /section-attendance|calendar-dates|grades|student-trends|classwork/.test(u))).toEqual([])
  })

  it('reads the register when no step is open', async () => {
    renderHook(() => useProgressData(section, 'school-1', undefined), { wrapper: wrap() })
    await waitFor(() => expect(urls.some((u) => u.includes('calendar-dates'))).toBe(true))
  })
})
