/**
 * Sprint 11 Phase 0 (shoaibrain/edforge#877): the Students picker showed
 * "50 / page" while each request sent limit=20, so the first page held 20 rows.
 * The request now follows the selected page size. Same wiring as
 * routes/students/index.tsx, through the real useStudents hook and MSW.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'

const SERVER_MODULE = '../../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))

import { StudentTable, initialStudentsPageSize } from '../StudentTable'
import { useStudents, flattenStudentPages } from '../../../hooks/useStudents'

const ROSTER = Array.from({ length: 230 }, (_, i) => ({
  studentId: `stu-${i}`,
  firstName: 'Student',
  lastName: String(i).padStart(3, '0'),
  fullName: `Student ${String(i).padStart(3, '0')}`,
  gradeLevel: '5',
  status: 'active',
  studentNumber: `S-${i}`,
}))

function Page() {
  const [pageSize, setPageSize] = useState(initialStudentsPageSize)
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isLoading } = useStudents({ schoolId: 's-1', limit: pageSize })
  return (
    <StudentTable
      students={flattenStudentPages(data)}
      attendanceByStudent={new Map()}
      isLoading={isLoading}
      hasMore={hasNextPage}
      isFetchingMore={isFetchingNextPage}
      onLoadMore={() => void fetchNextPage()}
      pageSize={pageSize}
      onPageSizeChange={setPageSize}
    />
  )
}

let limits: string[] = []

beforeEach(() => {
  localStorage.clear()
  limits = []
  server.use(
    http.get('*/academics/students', ({ request }) => {
      const url = new URL(request.url)
      const limit = Number(url.searchParams.get('limit'))
      limits.push(String(limit))
      const start = Number(url.searchParams.get('cursor') ?? 0)
      const end = Math.min(start + limit, ROSTER.length)
      return HttpResponse.json({ items: ROSTER.slice(start, end), hasMore: end < ROSTER.length, ...(end < ROSTER.length && { lastEvaluatedKey: String(end) }) })
    }),
  )
})
afterEach(() => server.resetHandlers())

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Page />
    </QueryClientProvider>,
  )
const bodyRows = () => document.querySelectorAll('tbody tr').length
const picker = () => screen.getByDisplayValue(/50|25|100/) as HTMLSelectElement

describe('Students page size drives the request limit', () => {
  it('opens at 50 per page, requests limit=50 and shows a full first page', async () => {
    renderPage()
    await waitFor(() => expect(bodyRows()).toBe(50))
    expect(limits).toEqual(['50'])
    expect(picker().value).toBe('50')
  })

  it('picking 100 / page requests limit=100 and fills the page', async () => {
    renderPage()
    await waitFor(() => expect(bodyRows()).toBe(50))
    fireEvent.change(picker(), { target: { value: '100' } })
    await waitFor(() => expect(bodyRows()).toBe(100))
    expect(limits.at(-1)).toBe('100')
    expect(limits).not.toContain('20')
  })

  it('a saved page size is used for the first request', async () => {
    localStorage.setItem('dt:academics.students', JSON.stringify({ v: 1, pageSize: 25 }))
    renderPage()
    await waitFor(() => expect(bodyRows()).toBe(25))
    expect(limits).toEqual(['25'])
  })
})
