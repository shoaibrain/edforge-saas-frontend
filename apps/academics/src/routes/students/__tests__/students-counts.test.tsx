/**
 * #620 / #632: the Students page counts students one way, enrolled this year,
 * from the dashboard overview, and shows pending admissions from the server's
 * total of pending records. It no longer reads a page of the roster to count.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../../stores', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { useResourcePermissions: () => ({ create: true }), usePermission: () => true, ABACContext: createContext({ user: { globalRole: 'TenantAdmin' } }) }
})
vi.mock('../../../components/school/students/StudentsTab', () => ({ StudentsTab: () => <div /> }))
vi.mock('../../../components/school/students/EnrollmentsTab', () => ({ EnrollmentsTab: () => <div /> }))
vi.mock('../../../components/school/students/FamiliesTab', () => ({ FamiliesTab: () => <div /> }))

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ apiGet }))

import { StudentsModule } from '../index'

const overview = {
  schoolId: 'school-1',
  academicYearId: 'y83',
  date: '2026-11-23',
  enrollment: { totalEnrolled: 261, byGradeLevel: { '6': 261 }, byStatus: { enrolled: 261 }, recentEnrollments: 0, recentWithdrawals: 0 },
  activeSectionsCount: 8,
  attendance: null,
  _cached: false,
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StudentsModule />
    </QueryClientProvider>,
  )
}

const studentCalls = () => apiGet.mock.calls.filter(([url]) => url === '/academics/students').map(([, q]) => q)

describe('Students page counts', () => {
  beforeEach(() => {
    apiGet.mockReset()
    apiGet.mockImplementation(async (url: string, query: Record<string, unknown> = {}) => {
      if (url === '/schools/school-1/academic-years/current') return { yearId: 'y83', name: '2083' }
      if (url === '/academics/dashboard/overview') return overview
      if (url === '/academics/students' && query.status === 'pending' && query.total) return { items: [], hasMore: true, total: 50 }
      if (url === '/academics/schools/school-1/families') return { items: [] }
      throw new Error(`unexpected ${url}`)
    })
  })

  it('the Students tab shows enrolled this year from the dashboard overview', async () => {
    renderPage()
    const tab = await screen.findByRole('tab', { name: /Students\s*261/ }, { timeout: 10000 })
    expect(within(tab).getByText('261')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/dashboard/overview', expect.objectContaining({ schoolId: 'school-1', academicYearId: 'y83' }))
  })

  it('the Enrollments tab shows the server total of pending admissions, not a page of the roster', async () => {
    renderPage()
    const tab = await screen.findByRole('tab', { name: /Enrollments\s*50/ })
    expect(within(tab).getByText('50')).toBeInTheDocument()
    expect(studentCalls()).toEqual([{ schoolId: 'school-1', status: 'pending', limit: 1, total: true }])
  })

  it('renders when the families read answers without an items list (no count on the tab)', async () => {
    const base = apiGet.getMockImplementation()!
    apiGet.mockImplementation(async (url: string, query?: Record<string, unknown>) =>
      url === '/academics/schools/school-1/families' ? {} : base(url, query),
    )
    renderPage()
    const tab = await screen.findByRole('tab', { name: /Families/ })
    expect(tab).toHaveTextContent(/^Families$/)
    expect(await screen.findByRole('tab', { name: /Students\s*261/ }, { timeout: 10000 })).toBeInTheDocument()
  })
})
