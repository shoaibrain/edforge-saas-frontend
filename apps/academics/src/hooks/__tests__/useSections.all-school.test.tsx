/**
 * D1 (#779 QA): the Classrooms page read its sections twice, once for the
 * tab count (active only) and once for the list. useAllSchoolSections now
 * reads the list's query and drops inactive classrooms itself, so the two
 * share one request. Mocked at the API boundary.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { flattenSectionPages, useAllSchoolSections, useSections } from '../useSections'

vi.mock('../../lib/api', () => ({
  api: {},
  apiGet: vi.fn(async () => ({
    items: [
      { sectionId: 'a', sectionName: '9 A', isActive: true },
      { sectionId: 'b', sectionName: '9 B', isActive: false },
      { sectionId: 'c', sectionName: '10 A', isActive: true },
    ],
    hasMore: false,
  })),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet } from '../../lib/api'

describe('useAllSchoolSections', () => {
  it('shares one sections read with the Classrooms list and leaves out inactive classrooms', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(
      () => ({
        count: useAllSchoolSections('school-1', 'y1'),
        list: useSections({ schoolId: 'school-1', filters: { academicYearId: 'y1' }, limit: 200 }),
      }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.count.isLoading).toBe(false))
    expect(result.current.count.sections.map((s) => s.sectionId)).toEqual(['a', 'c'])
    expect(flattenSectionPages(result.current.list.data)).toHaveLength(3)
    expect(vi.mocked(apiGet).mock.calls.filter(([url]) => String(url).startsWith('/academics/sections'))).toHaveLength(1)
  })
})

describe('flattenSectionPages', () => {
  it('skips a page without items and a null row, so the Classrooms page renders (uat crash)', () => {
    const pages = [{ items: [null, { sectionId: 'a' }], hasMore: true }, { hasMore: false }] as never
    expect(flattenSectionPages({ pages, pageParams: [] }).map((s) => s.sectionId)).toEqual(['a'])
  })
})
