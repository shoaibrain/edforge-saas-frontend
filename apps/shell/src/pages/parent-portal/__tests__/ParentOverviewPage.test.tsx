/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { addIsoDays, schoolToday } from '@edforge/date-utils'

const at = vi.hoisted(() => ({ children: [] as Record<string, string>[] }))
const navigate = vi.hoisted(() => vi.fn())
const useInvoices = vi.hoisted(() => vi.fn())
const bus = vi.hoisted(() => ({ on: false, data: undefined as unknown }))

vi.mock('@edforge/abac', () => ({ useAcadFlag: () => bus.on }))
vi.mock('@edforge/api-client/hooks', () => ({ useStudentBus: () => ({ data: bus.data }) }))
const leave = vi.hoisted(() => ({ switchOn: false, frame: true }))

vi.mock('@edforge/api-client/features', () => ({ useFeature: () => leave.switchOn }))
vi.mock('../../../config/nav-v2', () => ({ v2FrameOn: () => leave.frame }))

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

function serve({ attendance = [] as unknown[], blocks = [] as unknown[], calendarFails = false, schoolDay = true, dayFails = false, classworkFails = false } = {}) {
  mockedGet.mockImplementation((url: string) => {
    if (url === '/academics/attendance/school-calendar') {
      return dayFails
        ? Promise.reject(new Error('down'))
        : Promise.resolve({ days: [{ date: today, isInstructionalDay: schoolDay, ...(!schoolDay && { reason: 'weekend' }) }], schoolWeek: [1, 2, 3, 4, 5], instructionalDays: 1, blocks: [], exams: [], fees: [], leave: [] })
    }
    if (classworkFails && url.endsWith('/sections')) return Promise.reject(new Error('down'))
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
    leave.switchOn = false
    leave.frame = true
    at.children = [{ studentId: 'stu-1', schoolId: 'school-1', firstName: 'Ava', lastName: 'Hernandez', gradeLevel: '5' }]
    invoices([])
  })

  it('offers Ask for leave only where the school takes requests', () => {
    serve()
    const off = renderPage()
    expect(screen.queryByRole('link', { name: 'familyToday.askLeaveFor' })).not.toBeInTheDocument()
    off.unmount()
    leave.switchOn = true
    renderPage()
    const link = screen.getByRole('link', { name: 'familyToday.askLeaveFor' })
    expect(link).toHaveAttribute('href', '/home?leave=stu-1')
    fireEvent.click(link)
    expect(navigate).toHaveBeenCalledWith({ to: '/home', search: { leave: 'stu-1' } })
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

  it('does not say "paid up" while the bills have not been read', () => {
    serve()
    useInvoices.mockReturnValue({ data: undefined, isLoading: false, error: null, hasMore: false })
    renderPage()
    expect(screen.queryByText('familyToday.paidUp')).not.toBeInTheDocument()
  })

  it('says nothing about marking in on a day with no school', async () => {
    serve({ schoolDay: false })
    renderPage()
    expect(await screen.findByText('familyToday.nothingSoon')).toBeInTheDocument()
    await waitFor(() => expect(mockedGet).toHaveBeenCalledWith('/academics/attendance/school-calendar', expect.anything(), expect.anything()))
    expect(screen.queryByText('familyToday.notMarked')).not.toBeInTheDocument()
    expect(screen.queryByText('parentToday.childFailed')).not.toBeInTheDocument()
  })

  it('says the day did not load, and tries again, when the school day is not known', async () => {
    serve({ dayFails: true })
    renderPage()
    expect(await screen.findByText('parentToday.childFailed')).toBeInTheDocument()
    expect(screen.queryByText('familyToday.notMarked')).not.toBeInTheDocument()
    serve()
    fireEvent.click(screen.getByRole('button', { name: /retry|try again/i }))
    expect(await screen.findByText('familyToday.notMarked')).toBeInTheDocument()
  })

  it('does not pass a failed classes read off as no homework', async () => {
    serve({ classworkFails: true })
    renderPage()
    expect(await screen.findByText('parentToday.childFailed')).toBeInTheDocument()
  })

  it('says the calendar could not be read when it fails', async () => {
    serve({ calendarFails: true })
    renderPage()
    expect(await screen.findByText('familyToday.calendarError')).toBeInTheDocument()
  })
})
