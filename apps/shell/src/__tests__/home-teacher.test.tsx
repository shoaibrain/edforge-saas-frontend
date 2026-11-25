/**
 * Teacher Home (/home, educator), mocked at the apiGet boundary:
 * - Total students counts each student once across the teacher's classrooms (T-8).
 * - Classrooms show their display name, as the Classrooms list does (T-9).
 * - Today's attendance before anyone is marked is "Not taken yet", not 0.0% (T-10).
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

vi.setConfig({ testTimeout: 15_000 })

vi.mock('@edforge/api-client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGet: vi.fn(),
}))

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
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

vi.mock('../lib/shell-context', () => ({
  useSettings: () => ({ currencyCode: 'NPR', locale: 'en', timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' }),
  useShell: () => ({ availableSchools: [{ id: 'school-1', name: 'Test School' }] }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ formatShort: (n: number) => `NPR ${n.toLocaleString('en-US')}`, formatFull: (n: number) => `NPR ${n.toLocaleString('en-US')}` }),
}))

import { apiGet } from '@edforge/api-client'
import { TeacherDashboard } from '../components/home/TeacherDashboard'

const mockGet = apiGet as unknown as ReturnType<typeof vi.fn>

const YEAR = { yearId: 'year-1', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' }
const SECTIONS = [
  { sectionId: 'sec-eng', sectionNumber: '04070', sectionName: 'English 6', courseName: 'C. English A', courseCode: 'ENG6', currentEnrollment: 3, maxEnrollment: 30, locationRoomNumber: null, isActive: true },
  { sectionId: 'sec-math', sectionNumber: '04071', sectionName: 'Maths 6', courseName: 'C. Mathematics A', courseCode: 'MTH6', currentEnrollment: 3, maxEnrollment: 30, locationRoomNumber: null, isActive: true },
]
const STUDENTS = [{ studentId: 'stu-a' }, { studentId: 'stu-b' }, { studentId: 'stu-c' }]

function overview(recorded: number) {
  return {
    todaySummary: { date: '2026-11-24', totalStudents: 3, totalRecorded: recorded, present: recorded, absent: 0, late: 0, excused: 0, attendanceRate: 0 },
    sectionCompletion: {
      totalSections: 2,
      sectionsWithAttendance: recorded > 0 ? 1 : 0,
      sections: SECTIONS.map((s, i) => ({ sectionId: s.sectionId, sectionNumber: s.sectionNumber, courseName: s.courseName, studentCount: 3, recordedCount: i === 0 ? recorded : 0, isComplete: i === 0 && recorded === 3 })),
    },
    isInstructionalDay: true,
  }
}

function serve(recorded = 0) {
  mockGet.mockImplementation((url: string) => {
    if (url === '/schools/school-1/academic-years/current') return Promise.resolve(YEAR)
    if (url === '/academics/sections') return Promise.resolve({ items: SECTIONS, hasMore: false })
    if (url === '/academics/attendance/overview') return Promise.resolve(overview(recorded))
    const roster = url.match(/^\/academics\/sections\/([^/]+)\/students$/)
    if (roster) return Promise.resolve({ sectionId: roster[1], students: STUDENTS, totalCount: 3 })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <TeacherDashboard schoolId="school-1" />
    </QueryClientProvider>,
  )
}

const tileSays = (name: string, text?: string) =>
  waitFor(() => {
    const el = screen.getByRole('status', { name })
    if (text) expect(el).toHaveTextContent(text)
  }, { timeout: 10_000 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  serve()
})

describe('Teacher Home', () => {
  it('counts three students in two classrooms as three, from the rosters', async () => {
    renderHome()
    await tileSays('Total Students: 3')
    expect(mockGet).toHaveBeenCalledWith('/academics/sections/sec-eng/students', { schoolId: 'school-1' })
    expect(mockGet).toHaveBeenCalledWith('/academics/sections/sec-math/students', { schoolId: 'school-1' })
    expect(screen.queryByRole('status', { name: 'Total Students: 6' })).not.toBeInTheDocument()
  })

  it('names each classroom by its display name, not its course', async () => {
    renderHome()
    expect((await screen.findAllByText('Maths 6', undefined, { timeout: 10_000 })).length).toBeGreaterThan(0)
    expect(screen.getAllByText('English 6').length).toBeGreaterThan(0)
    expect(screen.queryByText(/C\. Mathematics A/)).not.toBeInTheDocument()
  })

  it("says today's attendance is not taken yet instead of 0.0%", async () => {
    renderHome()
    await tileSays("Today's attendance: —", 'Not taken yet')
    expect(screen.queryByText(/0\.0%/)).not.toBeInTheDocument()
  })

  it('shows the share marked once attendance is taken', async () => {
    serve(3)
    renderHome()
    await tileSays("Today's attendance: 50.0%")
  })
})
