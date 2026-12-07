/**
 * Home (/home, administrator) with the language set to Nepali: the chart
 * summary and its target, money with its unit words, the fee breakdown (the
 * server's "other" bucket included), recent activity, the key metrics with the
 * year caption and the attention pill all read in Nepali, every number in
 * Devanagari digits. Mocked at the apiGet boundary; money goes through the
 * real formatter.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.setConfig({ testTimeout: 20_000 })

vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
}))

vi.mock('framer-motion', () => {
  const strip = (props: Record<string, unknown>) => {
    const { variants: _v, initial: _i, animate: _a, exit: _e, transition: _t, whileHover: _wh, whileTap: _wt, whileInView: _wi, layout: _l, layoutId: _lid, ...dom } = props
    return dom
  }
  const motion = new Proxy({}, {
    get: (_target, tag: string | symbol) => {
      if (typeof tag !== 'string') return undefined
      const Tag = tag as unknown as React.ElementType
      return ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => <Tag {...strip(props)}>{children}</Tag>
    },
  })
  return { motion, AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>, useReducedMotion: () => false }
})

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AreaChart: () => null,
  Area: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
}))

const SETTINGS = { ...SYSTEM_DEFAULTS, currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' }
vi.mock('../lib/shell-context', () => ({
  useSettings: () => SETTINGS,
  useShell: () => ({ availableSchools: [{ id: 'school-1', name: 'Test School' }] }),
}))

vi.mock('../hooks/useGettingStarted', () => ({
  useGettingStarted: () => ({ show: false, items: [], completedCount: 0, totalCount: 0, dismiss: vi.fn() }),
}))

vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePermission: () => true,
}))

import { apiGet } from '@edforge/api-client'
import { AdminCommandCenter } from '../components/home/AdminCommandCenter'

const mockGet = apiGet as unknown as ReturnType<typeof vi.fn>

const CLASSROOMS = [{ sectionId: 'sec-1', sectionNumber: '1', courseName: 'Course', currentEnrollment: 20 }]

const TABLE: Record<string, unknown> = {
  '/schools/school-1/academic-years/current': { yearId: 'year-1', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' },
  '/academics/dashboard/overview': { enrollment: { totalEnrolled: 261, byGradeLevel: {}, byStatus: {} }, activeSectionsCount: 8 },
  '/academics/attendance/overview': {
    todaySummary: { date: '2026-11-24', totalStudents: 20, totalRecorded: 0, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: 0 },
    sectionCompletion: { totalSections: 1, sectionsWithAttendance: 0, sections: [{ sectionId: 'sec-1', sectionNumber: '1', courseName: 'Course', studentCount: 20, recordedCount: 0, isComplete: false }] },
    isInstructionalDay: true,
  },
  '/academics/attendance/trend': [
    { date: '2026-11-20', totalStudents: 20, totalRecorded: 20, present: 16, absent: 4, attendanceRate: 80 },
    { date: '2026-11-22', totalStudents: 20, totalRecorded: 20, present: 18, absent: 2, attendanceRate: 90 },
    { date: '2026-11-23', totalStudents: 20, totalRecorded: 20, present: 20, absent: 0, attendanceRate: 100 },
  ],
  '/academics/attendance/alerts': { alerts: [{ studentId: 'stu-1' }], totalAtRiskCount: 3, hasMore: true, lastEvaluatedKey: 'next' },
  '/academics/sections': { items: CLASSROOMS, hasMore: false },
  '/finance/schools/school-1/student-accounts/summary': { totalAccounts: 292, accountsWithBalance: 140, accountsFullyPaid: 100, totalOutstanding: 2600000, totalPaid: 900000, truncated: false },
  '/finance/schools/school-1/dashboard/summary': {
    totalInvoiced: 3000000,
    totalCollected: 384000,
    outstanding: 2616000,
    overdue: 50000,
    collectionRate: 12.8,
    agingReport: [
      { label: 'Current', minDays: 0, maxDays: 0, count: 250, amount: 2566000 },
      { label: '1-30', minDays: 1, maxDays: 30, count: 11, amount: 50000 },
    ],
    byFeeType: [
      { feeType: 'tuition', totalAmount: 2900000, collectedAmount: 384000, invoiceCount: 261 },
      { feeType: 'other', totalAmount: 100000, collectedAmount: 0, invoiceCount: 4 },
    ],
    recentPayments: [{ id: 'pay-1', amount: 5000, gateway: 'cash', status: 'completed', paidAt: '2026-11-23T05:00:00.000Z', createdAt: '2026-11-23T05:00:00.000Z' }],
  },
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-24T06:00:00.000Z'))
  broadcastSchoolChange('school-1', 'active', SETTINGS)
  await initI18n().changeLanguage('ne')
  mockGet.mockImplementation((url: string) => (url in TABLE ? Promise.resolve(TABLE[url]) : Promise.reject(new Error(`unexpected GET ${url}`))))
})

afterAll(async () => {
  vi.useRealTimers()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <AdminCommandCenter schoolId="school-1" />
    </QueryClientProvider>,
  )
}

describe('Home in Nepali', () => {
  it('reads the chart summary, money, fees, activity and metrics in Nepali, with Devanagari digits', async () => {
    renderHome()

    expect(await screen.findByRole('status', { name: 'यो वर्ष भर्ना भएका: २६१' }, { timeout: 10_000 })).toHaveTextContent('यो वर्ष (२०८३)')
    // Owed now is the owed model's (this year's open invoices), not every account's balance (रू २६.० लाख).
    expect(await screen.findByRole('status', { name: 'अहिले बाँकी: रू २६.२ लाख' }, { timeout: 10_000 })).toHaveTextContent('२०८३ मा रू ५०,००० म्याद नाघेको')

    const summary = await screen.findByText((text) => text.startsWith('पछिल्ला ३० दिनमा उपस्थिति दर'), {}, { timeout: 10_000 })
    expect(summary.textContent).toBe('पछिल्ला ३० दिनमा उपस्थिति दर ८०.०% देखि १००.०% सम्म रह्यो, औसत ९०.०% भयो, जबकि लक्ष्य ९०% हो।')
    expect(screen.getByText('९०% लक्ष्य')).toBeInTheDocument()

    expect(screen.getByText('शिक्षण शुल्क')).toBeInTheDocument()
    expect(screen.getByText('रू २९.० लाख बिल गरिएको')).toBeInTheDocument()
    expect(screen.getByText('अन्य शुल्क')).toBeInTheDocument()
    expect(screen.getByText('रू १.० लाख बिल गरिएको')).toBeInTheDocument()
    expect(screen.queryByText(/lakh|crore|invoiced|fees/)).not.toBeInTheDocument()

    const payment = await screen.findByText('भुक्तानी प्राप्त — रू ५,००० · नगद', {}, { timeout: 10_000 })
    const when = payment.nextElementSibling?.textContent ?? ''
    expect(when.startsWith('हिजो · ')).toBe(true)
    expect(when).toContain('१०:४५')
    expect(when).not.toMatch(/[0-9]/)
  })

  it('names each count in the attention pill, and the low-attendance alert, in Nepali', async () => {
    renderHome()
    await waitFor(() => expect(screen.getByTestId('attention-pill')).toHaveTextContent('१ उपस्थिति'), { timeout: 10_000 })
    expect(screen.getByTestId('attention-pill')).toHaveTextContent('१ वित्त')
    expect(screen.getByTestId('attention-pill')).toHaveTextContent('ध्यान चाहिन्छ')
    fireEvent.click(screen.getByTestId('attention-pill'))
    expect(await screen.findByText('पछिल्ला ३० दिनमा ९०% भन्दा कम उपस्थिति भएका ३ विद्यार्थी')).toBeInTheDocument()
    expect(screen.getByText('म्याद नाघेका बिल — रू ५०,००० उठ्न बाँकी')).toBeInTheDocument()
  })
})
