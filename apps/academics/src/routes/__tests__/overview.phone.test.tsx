/**
 * Academics on a phone (T3, T3b, #717 B5): the year strip and the phase card
 * first (teaching: attendance by grade, the lowest named, a grade not taken
 * yet says so), the sections, and the Arrange screen with its toggle. Upright,
 * the title stands alone (#759): Edit lives in the landscape bar only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { examsApi, userAs } from '../exams/__tests__/exams-fixtures'

const navigate = vi.hoisted(() => vi.fn())
const search = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search.current,
  useParams: () => ({}),
  useRouter: () => ({ buildLocation: (to: { to: string }) => ({ publicHref: `/academics${to.to}` }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { Overview } from '../overview'

const realMatchMedia = window.matchMedia
function setPhone() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function renderAs() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs('Principal', 'TenantAdmin'), activeSchoolId: 'school-1', permissionsBySchool: { 'school-1': [] } }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<Overview />, { wrapper })
}

const overview = {
  schoolId: 'school-1',
  academicYearId: 'y1',
  date: '',
  enrollment: { totalEnrolled: 30, byGradeLevel: { '1': 10, '2': 10, '9': 10 }, byStatus: {} },
  activeSectionsCount: 4,
  attendance: { date: '', totalStudents: 30, totalRecorded: 20, present: 18, absent: 2, late: 0, excused: 0, attendanceRate: 90, byGradeLevel: { '1': { total: 10, present: 9, absent: 1, rate: 90 }, '2': { total: 10, present: 8, absent: 2, rate: 80 } } },
}

beforeEach(() => {
  setPhone()
  localStorage.clear()
  search.current = {}
  navigate.mockReset()
  apiGet.mockReset()
  // No exam in its window, so the year is in teaching.
  apiGet.mockImplementation(
    examsApi((url) => {
      if (url === '/academics/dashboard/overview') return overview
      if (url === '/academics/exams') return { items: [], hasMore: false }
      if (url === '/academics/attendance/summary') return overview.attendance
      if (url.startsWith('/academics/attendance')) return []
      return undefined
    }),
  )
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

describe('Academics on a phone (T3)', () => {
  it('leads with attendance by grade, names the lowest, and says when a grade is not taken yet', async () => {
    renderAs()
    // The shell's root header draws the title as the h1 (#756 §5); the frame publishes it.
    await waitFor(() => expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Academics' }))
    expect(await screen.findByRole('region', { name: 'The school year' })).toBeInTheDocument()
    const card = await screen.findByRole('region', { name: 'Attendance today' })
    expect(await within(card).findByText(/is lowest today at 80%/)).toBeInTheDocument()
    expect(within(card).getByText('Not yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Students/ })).toHaveAttribute('href', '/academics/students')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('upright the title stands alone, with no Edit beside it (#759); Arrange opens from its address, the follow switch on', async () => {
    renderAs()
    expect(await screen.findByRole('region', { name: 'The school year' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    search.current = { arrange: true }
    renderAs()
    expect(await screen.findByRole('heading', { level: 1, name: 'Arrange Academics' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Follow the school year' })).toHaveAttribute('aria-checked', 'true')
  })
})
