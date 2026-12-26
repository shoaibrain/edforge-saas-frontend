/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { addIsoDays, schoolToday } from '@edforge/date-utils'

const at = vi.hoisted(() => ({ children: [] as Record<string, string>[] }))
const navigate = vi.hoisted(() => vi.fn())
const useInvoices = vi.hoisted(() => vi.fn())
const bus = vi.hoisted(() => ({ on: false, data: undefined as unknown }))

vi.mock('@edforge/abac', () => ({ useAcadFlag: () => bus.on }))
vi.mock('@edforge/api-client/hooks', () => ({ useStudentBus: () => ({ data: bus.data }) }))

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'UTC' }),
  useShell: () => ({ activeSchoolYear: { id: 'y1' } }),
  useActiveSchool: () => ({ activeSchool: { name: 'Alder Ridge School' } }),
}))
vi.mock('../ParentPortalLayout', () => ({
  useParentPortal: () => ({ children: at.children }),
}))
vi.mock('../../../hooks/usePayments', () => ({
  useInvoices: (...args: unknown[]) => useInvoices(...args),
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ formatWhole: (n: number) => String(n) }),
}))
vi.mock('@edforge/i18n', () => {
  const t = (k: string) => k
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))

import { apiGet } from '../../../lib/api'
import ParentOverviewPage from '../ParentOverviewPage'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>
const today = schoolToday('UTC')

function serve({ attendance = [] as unknown[], blocks = [] as unknown[], calendarFails = false } = {}) {
  mockedGet.mockImplementation((url: string) => {
    if (url === '/calendar-blocks') return calendarFails ? Promise.reject(new Error('down')) : Promise.resolve({ items: blocks })
    if (url.endsWith('/attendance')) return Promise.resolve({ items: attendance })
    if (url.endsWith('/sections')) return Promise.resolve([])
    return Promise.resolve(null)
  })
}

function invoices(items: unknown[]) {
  useInvoices.mockReturnValue({ data: { items }, isLoading: false, error: null, hasMore: false })
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParentOverviewPage />
    </QueryClientProvider>,
  )
}

describe('ParentOverviewPage', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    useInvoices.mockReset()
    navigate.mockReset()
    bus.on = false
    bus.data = undefined
    at.children = [{ studentId: 'stu-1', schoolId: 'school-1', firstName: 'Ava', lastName: 'Hernandez', gradeLevel: '5' }]
    invoices([])
  })

  it('links the child’s bus only for a child who rides', async () => {
    serve()
    bus.data = { bus: null }
    const first = renderPage()
    expect(screen.queryByRole('link', { name: 'parentToday.pageOf.bus' })).not.toBeInTheDocument()
    first.unmount()
    bus.data = { bus: { routeName: 'Mill Creek' } }
    renderPage()
    fireEvent.click(screen.getByRole('link', { name: 'parentToday.pageOf.bus' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/home/bus/$studentId', params: { studentId: 'stu-1' } })
  })

  it('shows the heading, the child card and an empty coming-up list', async () => {
    serve()
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('familyToday.title')
    expect(screen.getByRole('heading', { name: 'Ava' })).toBeInTheDocument()
    expect(await screen.findByText('familyToday.nothingSoon')).toBeInTheDocument()
    expect(await screen.findByText('familyToday.notMarked')).toBeInTheDocument()
    expect(screen.getByText('familyToday.paidUp')).toBeInTheDocument()
  })

  it('shows today\'s attendance and an upcoming event once loaded', async () => {
    serve({
      attendance: [{ date: today, status: 'present', createdAt: `${today}T03:00:00Z` }],
      blocks: [{ blockId: 'b1', blockName: 'Sports Day', startDate: addIsoDays(today, 1), endDate: addIsoDays(today, 1) }],
    })
    renderPage()
    expect(await screen.findByText('familyToday.atSchool')).toBeInTheDocument()
    expect(await screen.findByText('Sports Day')).toBeInTheDocument()
    expect(screen.queryByText('familyToday.nothingSoon')).not.toBeInTheDocument()
  })

  it('takes the parent to fees from an overdue balance', () => {
    serve()
    invoices([{ status: 'overdue', amountDue: 500, dueDate: addIsoDays(today, -3) }])
    renderPage()
    expect(screen.getByText('familyToday.dueLate')).toBeInTheDocument()
    expect(screen.queryByText('familyToday.paidUp')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'familyToday.pay' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/parent-portal/fees' })
  })

  it('says the calendar could not be read when it fails', async () => {
    serve({ calendarFails: true })
    renderPage()
    expect(await screen.findByText('familyToday.calendarError')).toBeInTheDocument()
  })
})
