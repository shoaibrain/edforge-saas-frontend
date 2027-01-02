/**
 * Exams (design v2 exams/list): the year's exams in one group on the five
 * stages, Show presets per stage, Plan an exam for leaders only, the locked
 * refusal, one read of the year, and no publishing from the list on any width.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { bucketsApi, examReads, examsApi, refused, userAs } from './exams-fixtures'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({}) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { ExamsModule } from '../index'

const realMatchMedia = window.matchMedia
function setPhone(on: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: on && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function renderAs(user: ReturnType<typeof userAs>, permissions: string[] = []) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': permissions } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<ExamsModule />, { wrapper })
}

const rowNames = () => within(screen.getByRole('region', { name: 'Exams' })).getAllByRole('link').map((a) => a.textContent ?? '')

beforeEach(() => {
  vi.clearAllMocks()
  setPhone(false)
  apiGet.mockReset()
  apiGet.mockImplementation(examsApi())
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

describe('Exams list (design v2)', () => {
  it('lists every exam of the year, newest first and drafts last, each opening its own page', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByText('Final Exam')).toBeInTheDocument()
    const names = rowNames()
    expect(names).toHaveLength(4)
    expect(names[names.length - 1]).toMatch(/Final Exam/)
    expect(screen.getByRole('link', { name: /Mid-term Exam/ })).toHaveAttribute('href', '/academics/exams/mid')
    expect(screen.getByText(/· 4 exams$/)).toBeInTheDocument()
  })

  it('Show presets count each stage and keep only that stage', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('Final Exam')
    const show = screen.getByRole('group', { name: 'Exam stage' })
    fireEvent.click(within(show).getByRole('button', { name: /^Draft/ }))
    expect(rowNames()).toEqual([expect.stringMatching(/Final Exam/)])
    fireEvent.click(within(show).getByRole('button', { name: /^All/ }))
    expect(rowNames()).toHaveLength(4)
  })

  it('draws no way to the earlier table, as the list is drawn', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('Final Exam')
    expect(screen.queryByRole('button', { name: /bulk changes/i })).toBeNull()
  })

  it('gives Plan an exam to leaders only', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('Final Exam')
    fireEvent.click(screen.getByRole('button', { name: 'Plan an exam' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/exams/plan' })
  })

  it('refuses a role without exams in the locked words, and never reads the list', async () => {
    renderAs(userAs('Principal'), ['students:view'])
    expect(await screen.findByRole('heading', { name: 'Exams are run by teaching staff' })).toBeInTheDocument()
    expect(screen.getByText('Published results reach families on Today.')).toBeInTheDocument()
    expect(apiGet.mock.calls.some(([url]) => url === '/academics/exams')).toBe(false)
  })

  it('shows the refusal when the server answers 403', async () => {
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? refused() : undefined)))
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('heading', { name: 'Exams are run by teaching staff' })).toBeInTheDocument()
  })

  it('says the list did not load, not that there are no exams, when offline with nothing read', async () => {
    onlineManager.setOnline(false)
    try {
      renderAs(userAs('Principal', 'TenantAdmin'))
      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('keeps the list\u2019s columns around the empty block on a wide screen', async () => {
    apiGet.mockImplementation(examsApi((url) => (url === '/academics/exams' ? { items: [], hasMore: false } : undefined)))
    renderAs(userAs('Principal', 'TenantAdmin'))
    expect(await screen.findByRole('heading', { name: 'No exams this year yet' })).toBeInTheDocument()
    for (const column of ['Exam', 'Dates', 'Classes', 'Stage']) expect(screen.getByText(column)).toBeInTheDocument()
  })

  it('says offline what can\u2019t be done, and turns Plan an exam off', async () => {
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('Final Exam')
    try {
      act(() => onlineManager.setOnline(false))
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      act(() => void window.dispatchEvent(new Event('offline')))
      expect(await screen.findByText(/You can\u2019t make changes until you\u2019re back online\./)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Plan an exam' })).toBeDisabled()
    } finally {
      vi.restoreAllMocks()
      onlineManager.setOnline(true)
    }
  })

  it('reads the year once, with no papers and no result cards (S4-05)', async () => {
    apiGet.mockImplementation(examsApi(bucketsApi))
    renderAs(userAs('Principal', 'TenantAdmin'))
    await screen.findByText('First Terminal Exam')
    expect(examReads(apiGet.mock.calls)).toEqual({ examLists: 1, paperReads: 0, resultCards: [] })
  })

  // Old bug (5e63e6fd): publishing to families needs abilities.publish on the exam's own page; the list never offers it.
  for (const phone of [false, true]) {
    it(`never offers to publish from the list (${phone ? 'phone' : 'desktop'})`, async () => {
      setPhone(phone)
      apiGet.mockImplementation(examsApi(bucketsApi))
      renderAs(userAs('Principal', 'TenantAdmin'))
      await screen.findByText('First Terminal Exam')
      expect(screen.queryAllByRole('button', { name: /publish/i }).filter((b) => !b.closest('[role="group"]'))).toEqual([])
      expect(screen.getAllByText('Ready to publish').length).toBeGreaterThan(0)
    })
  }
})
