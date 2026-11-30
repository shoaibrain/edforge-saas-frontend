/**
 * The four phone Today homes (#717 §10.2): no greeting, the one action on the
 * brand card, read-only snapshots, money only for people who may see billing.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { SCHOOLS, schoolRow } from '@/test/personas'

const SCHOOL = SCHOOLS.scoggins.id
const navigate = vi.hoisted(() => vi.fn())
const choose = vi.hoisted(() => vi.fn())
const getStudentAccounts = vi.hoisted(() => vi.fn())
const data = vi.hoisted(() => ({
  teacherSections: [] as unknown[],
  attendanceItems: [] as unknown[],
  today: { status: 'ready', taken: 0, total: 0, rate: null } as Record<string, unknown>,
  canSeeMoney: true,
  finance: null as Record<string, unknown> | null,
  collected: null as Record<string, unknown> | null,
  alerts: [] as unknown[],
  signals: [] as unknown[],
  schools: [] as unknown[],
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
}))
vi.mock('@edforge/abac', () => ({ useCanAccess: () => data.canSeeMoney }))
vi.mock('@edforge/finance-services', () => ({
  paymentKeys: { studentAccounts: (schoolId: string) => ['studentAccounts', schoolId] },
  getStudentAccounts,
  usePaymentsSummary: () => ({ data: data.collected, isError: false }),
}))
vi.mock('../../../../hooks/useHomeData', () => ({
  formatRate: (rate: number) => rate.toFixed(1),
  useShortMoney: () => (amount: number) => `NPR ${amount}`,
  useHomeAcademicYear: () => ({ data: { yearId: 'year-1' } }),
  useHomeTeacherSections: () => ({ sections: data.teacherSections, isLoading: false }),
  useSectionAttendanceItems: () => ({ sections: data.attendanceItems, isLoading: false }),
  useTodayAttendance: () => data.today,
  useAcademicsSnapshot: () => ({ totalEnrolled: 655, activeSections: 18 }),
  useFinanceSummary: (schoolId: string | null) => ({ data: schoolId ? data.finance : null }),
  useHomeAlerts: () => ({ alerts: data.alerts }),
}))
vi.mock('../../../../hooks/useAccessSignals', () => ({ useAccessSignals: () => data.signals }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: data.schools,
    activeSchool: data.schools.find((s) => (s as { id: string }).id === SCHOOL),
    activeSchoolId: SCHOOL,
    isTransitioning: false,
    choose,
  }),
}))

import { PhoneToday } from '../PhoneToday'

const section = (id: string, sectionName: string, currentEnrollment: number) => ({
  sectionId: id,
  sectionName,
  sectionNumber: '1',
  courseName: null,
  courseCode: null,
  currentEnrollment,
  maxEnrollment: 45,
  locationRoomNumber: null,
  isActive: true,
})

function show(persona: 'teacher' | 'principal' | 'admin' | 'accountant') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <PhoneToday persona={persona} schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  data.teacherSections = [section('sec-5a', 'Class 5 A', 41), section('sec-6b', 'Class 6 B', 38)]
  data.attendanceItems = [
    { sectionId: 'sec-5a', name: 'Class 5 A', status: 'pending', studentCount: 41, recordedCount: 0 },
    { sectionId: 'sec-6b', name: 'Class 6 B', status: 'taken', studentCount: 38, recordedCount: 38 },
  ]
  data.today = { status: 'ready', taken: 14, total: 18, rate: 93.2 }
  data.canSeeMoney = true
  data.finance = { outstanding: 420000, overdue: 90000, collectionRate: 80, recentPayments: [] }
  data.collected = { netCollected: 45000, completed: { count: 12, amount: 45000 }, partiallyRefunded: { count: 0 } }
  data.alerts = []
  data.signals = []
  data.schools = [schoolRow('scoggins'), schoolRow('himalayan'), schoolRow('goldenGate')]
})

describe('Teacher Today', () => {
  it('puts the next class to mark on the brand card with Take attendance, one tap from launch', () => {
    show('teacher')
    expect(screen.getByText('Attendance to take')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Class 5 A' })).toBeInTheDocument()
    const take = screen.getByRole('link', { name: 'Take attendance' })
    expect(take).toHaveAttribute('href', '/academics/classrooms/sec-5a?tab=progress&mode=attendance')
    fireEvent.click(take)
    expect(navigate).toHaveBeenCalledWith({ href: '/academics/classrooms/sec-5a?tab=progress&mode=attendance' })
  })

  it('lists the teacher’s classes with today’s status and no greeting', () => {
    show('teacher')
    const list = screen.getByRole('region', { name: 'Your classes' })
    expect(within(list).getByText('Not marked')).toBeInTheDocument()
    expect(within(list).getByText('Marked')).toBeInTheDocument()
    expect(screen.queryByText(/Good (morning|afternoon|evening)/i)).not.toBeInTheDocument()
  })

  it('says so when every class is marked, with no action', () => {
    data.attendanceItems = data.attendanceItems.map((i) => ({ ...(i as object), status: 'taken' }))
    show('teacher')
    expect(screen.getByText('All your classes are marked')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Take attendance' })).not.toBeInTheDocument()
  })

  it('a teacher with no classes gets one card and no empty list', () => {
    data.teacherSections = []
    data.attendanceItems = []
    show('teacher')
    expect(screen.getByText('No classes yet')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your classes' })).not.toBeInTheDocument()
  })
})

describe('Principal Today', () => {
  it('opens on the school’s morning and the classes still to mark', () => {
    show('principal')
    expect(screen.getByText('Your school this morning')).toBeInTheDocument()
    expect(screen.getByText('93.2% present')).toBeInTheDocument()
    expect(screen.getByText('14 of 18 classes marked')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the 4 classes not marked' })).toHaveAttribute('href', '/academics/classrooms?tab=attendance')
  })

  it('shows the school at a glance, money included for someone who may see billing', () => {
    show('principal')
    expect(screen.getByRole('link', { name: /Collected today\s*NPR 45000/ })).toHaveAttribute('href', '/finance/payments')
    expect(screen.getByRole('link', { name: /Owed now\s*NPR 420000/ })).toHaveAttribute('href', '/finance/accounts?chip=owes')
    expect(screen.getByRole('link', { name: /Students enrolled\s*655/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open classrooms\s*18/ })).toBeInTheDocument()
  })

  it('leaves money out for someone who may not see billing', () => {
    data.canSeeMoney = false
    show('principal')
    expect(screen.queryByText('Collected today')).not.toBeInTheDocument()
    expect(screen.queryByText('Owed now')).not.toBeInTheDocument()
  })

  it('lists what to check, read-only links into existing screens', () => {
    data.alerts = [{ id: 'a1', severity: 'critical', title: '12 students below 75% attendance', href: '/academics/students?check=low_attendance', module: 'academics' }]
    show('principal')
    const row = screen.getByRole('link', { name: /12 students below 75% attendance/ })
    expect(row).toHaveAttribute('href', '/academics/students?check=low_attendance')
    expect(within(row).getByText('Urgent')).toBeInTheDocument()
  })

  it('a day with no school says so instead of an empty card', () => {
    data.today = { status: 'no_school', taken: 0, total: 0, rate: null }
    show('principal')
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /classes not marked/ })).not.toBeInTheDocument()
  })
})

describe('Organization admin Today', () => {
  it('names the school and how many there are, and switches to another school in one tap', () => {
    show('admin')
    expect(screen.getByText('Scoggins Middle School this morning')).toBeInTheDocument()
    expect(screen.getByText('3 schools')).toBeInTheDocument()
    const others = screen.getByRole('region', { name: 'Your other schools' })
    expect(within(others).queryByText('Scoggins Middle School')).not.toBeInTheDocument()
    fireEvent.click(within(others).getByRole('button', { name: /Himalayan Model School/ }))
    expect(choose).toHaveBeenCalledWith(SCHOOLS.himalayan.id)
  })

  it('shows the access checks', () => {
    const onAction = vi.fn()
    data.signals = [{ id: 's1', severity: 'warn', domain: 'Access', title: '2 invitations expired', description: 'Send them again', fix: { label: 'Review', onAction } }]
    show('admin')
    fireEvent.click(screen.getByRole('button', { name: /2 invitations expired/ }))
    expect(onAction).toHaveBeenCalled()
  })
})

describe('Accountant Today — counter first', () => {
  it('finds a student and opens the counter on them', async () => {
    getStudentAccounts.mockResolvedValue({
      items: [
        { id: 'acc-1', studentId: 'stu-1', studentName: 'Student One', balance: 12500, gradeLevel: '5' },
        { id: 'acc-2', studentId: 'stu-2', studentName: 'Student Two', balance: 0 },
      ],
    })
    show('accountant')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'stu' } })
    const results = await screen.findByRole('region', { name: 'Students' }, { timeout: 2000 })
    expect(getStudentAccounts).toHaveBeenCalledWith(SCHOOL, { search: 'stu', limit: 6 })
    const first = await within(results).findByRole('link', { name: /Student One/ })
    expect(first).toHaveAttribute('href', '/finance/payments/record?studentId=stu-1')
    expect(within(first).getByText('Grade 5')).toBeInTheDocument()
    expect(within(results).getByText('Paid up')).toBeInTheDocument()
  })

  it('shows today’s takings and the latest payments, each reopening its receipt', () => {
    data.finance = {
      outstanding: 420000,
      overdue: 0,
      collectionRate: 80,
      recentPayments: [{ id: 'pay-1', amount: 4000, gateway: 'cash', status: 'completed', receiptNumber: 'RCPT-0001', createdAt: '2026-11-30T04:00:00Z' }],
    }
    show('accountant')
    expect(screen.getByRole('link', { name: /Collected today · 12 payments/ })).toHaveAttribute('href', '/finance/payments')
    expect(screen.getByRole('link', { name: /RCPT-0001/ })).toHaveAttribute('href', '/finance/payments/pay-1/receipt')
    const followUp = screen.getByRole('region', { name: 'To follow up' })
    expect(within(followUp).getByRole('link', { name: /Owed now/ })).toHaveAttribute('href', '/finance/accounts?chip=owes')
    expect(within(followUp).queryByText('Late')).not.toBeInTheDocument()
  })

  it('sends no search below two letters', async () => {
    show('accountant')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 's' } })
    await new Promise((resolve) => setTimeout(resolve, 400))
    await waitFor(() => expect(getStudentAccounts).not.toHaveBeenCalled())
  })
})
