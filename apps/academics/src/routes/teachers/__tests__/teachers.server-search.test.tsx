/**
 * Sprint 11 Phase 2: the Teachers directory pages through the school's staff
 * on the server (it used to stop at one page of 20) and sends search, role
 * and status as server parameters.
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

const calls = () => apiGet.mock.calls.map(([, query]) => (query ?? {}) as Record<string, unknown>)

describe('Teachers: server pages and search', () => {
  beforeEach(() => {
    apiGet.mockReset()
    window.history.replaceState(null, '', '/academics/teachers')
    apiGet.mockImplementation(async (_url: string, query: Record<string, unknown> = {}) => {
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
