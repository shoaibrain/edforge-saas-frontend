/**
 * Sprint 11 Phase 2: the Teachers directory pages through the school's staff
 * on the server (it used to stop at one page of 20) and sends search and
 * status as server parameters.
 *
 * #619: it is the People → Staff source (`GET /staff?schoolId=`) filtered to
 * role `teacher`, and its school-wide cards read `GET /staff/summary`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ apiGet }))

import { TeachersModule } from '../index'

const member = (i: number, firstName = `Teacher${i}`) => ({
  staffId: `st-${i}`,
  firstName,
  lastSurname: 'Rai',
  email: `t${i}@school.np`,
  role: 'teacher',
  employmentStatus: 'active',
})

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TeachersModule />
    </QueryClientProvider>,
  )
}

const summary = {
  schoolId: 'school-1',
  total: 61,
  byEmploymentStatus: { active: 53, on_leave: 2, suspended: 1, terminated: 4, retired: 1, resigned: 0 },
  byEmploymentType: { full_time: 50, part_time: 6, contract: 5, temporary: 0, volunteer: 0 },
  byAccessStatus: { none: 9, invited: 4, active: 44, disabled: 4 },
}

const staffCalls = () => apiGet.mock.calls.filter(([url]) => url === '/staff')
const calls = () => staffCalls().map(([, query]) => (query ?? {}) as Record<string, unknown>)

describe('Teachers: server pages and search', () => {
  beforeEach(() => {
    apiGet.mockReset()
    window.history.replaceState(null, '', '/academics/teachers')
    apiGet.mockImplementation(async (url: string, query: Record<string, unknown> = {}) => {
      if (url === '/staff/summary') return summary
      if (url !== '/staff') throw new Error(`unexpected ${url}`)
      if (query.search === 'Yogesh') return { items: [member(99, 'Yogesh')], hasMore: false }
      if (query.cursor === 'c50') return { items: Array.from({ length: 10 }, (_, i) => member(50 + i)), hasMore: false }
      return { items: Array.from({ length: 50 }, (_, i) => member(i)), hasMore: true, lastEvaluatedKey: 'c50' }
    })
  })

  it('reads the school staff a page at a time, past the old limit of 20', async () => {
    renderPage()
    expect(await screen.findByText('Teacher0 Rai')).toBeTruthy()
    expect(calls()[0]).toMatchObject({ limit: 50 })
    expect(screen.getByText(/of 50\+/)).toBeTruthy()
  })

  it('lists the teachers from the People → Staff source', async () => {
    renderPage()
    await screen.findByText('Teacher0 Rai')
    expect(calls()).toContainEqual({ schoolId: 'school-1', role: 'teacher', limit: 50 })
    expect(apiGet.mock.calls.some(([url]) => String(url).startsWith('/schools/'))).toBe(false)
  })

  it('takes Total Staff and Active from the staff summary', async () => {
    renderPage()
    expect(await screen.findByText('61')).toBeTruthy()
    expect(screen.getByText('53')).toBeTruthy()
    expect(apiGet).toHaveBeenCalledWith('/staff/summary', { schoolId: 'school-1' })
  })

  it('sends the search to the server after the debounce', async () => {
    renderPage()
    await screen.findByText('Teacher0 Rai')
    const box = screen.getAllByRole('textbox')[0]
    fireEvent.change(box, { target: { value: 'Yogesh' } })
    expect(await screen.findByText('Yogesh Rai')).toBeTruthy()
    await waitFor(() => expect(calls().some((q) => q.search === 'Yogesh')).toBe(true))
    expect(screen.queryByText('Teacher0 Rai')).toBeNull()
  })
})
