/**
 * School setup (/academics/setup, SET-B1), mocked at the service boundary:
 * the four steps in order with their state from the reads, the phone hub with
 * "Check School day" on the dock, the desktop step bar, the loading and error
 * states, and the refusal for people who can see neither scheduling nor the
 * calendar.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as SchoolReads from '@edforge/api-client/school-reads'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const perms = vi.hoisted(() => ({ granted: new Set(['view:scheduling', 'edit:scheduling', 'edit:calendar']) }))
const navigate = vi.hoisted(() => vi.fn())
const svc = vi.hoisted(() => ({
  year: vi.fn(),
  overview: vi.fn(),
  profile: vi.fn(),
  locations: vi.fn(),
  attention: vi.fn(),
  grades: ['1', '2', '3'] as string[],
  open: null as number | null,
}))

vi.mock('@edforge/abac', () => ({
  usePermissionCheck: () => (ctx: { action: string; resource: string }) => perms.granted.has(`${ctx.action}:${ctx.resource}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('@/hooks/useHomeData', () => ({ homeKeys: { overview: (...k: string[]) => ['home', 'overview', ...k] }, useYearClassroomCount: () => svc.open }))
vi.mock('@/services/home.service', () => ({ getCurrentAcademicYear: svc.year, getAcademicsOverview: svc.overview }))
vi.mock('@/services/shift-profile.service', () => ({ getShiftProfile: svc.profile }))
vi.mock('@/services/location.service', () => ({ getLocations: svc.locations }))
vi.mock('@/services/setup-attention.service', () => ({ getSetupAttention: svc.attention }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<typeof SchoolReads>()),
  useSchoolEnabledGradeOptions: () => ({
    options: svc.grades.map((value) => ({ value, label: value })),
    isLoading: false,
    source: svc.grades.length > 0 ? 'enabledGradeLevels' : 'fallback',
    labels: {},
  }),
}))

import SetupHubPage from '../index'

const YEAR = { yearId: 'y-1', name: '2026-27', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' }

function serve({ year = YEAR as unknown, classrooms = 3, profile = { bell: { name: 'Regular day' }, gradeBells: [] } as unknown, rooms = 0, failRooms = false } = {}) {
  svc.year.mockResolvedValue(year)
  svc.attention.mockResolvedValue(null)
  svc.overview.mockResolvedValue({ activeSectionsCount: classrooms })
  svc.profile.mockResolvedValue(profile)
  svc.locations.mockImplementation(() =>
    failRooms ? Promise.reject(new Error('down')) : Promise.resolve({ items: Array.from({ length: rooms }, (_, i) => ({ locationId: `r${i}` })), hasMore: false }),
  )
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SetupHubPage />
    </QueryClientProvider>,
  )
}

const steps = () => within(screen.getByRole('region', { name: 'In this order' })).getAllByRole('link')

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  perms.granted = new Set(['view:scheduling', 'edit:scheduling', 'edit:calendar'])
  svc.grades = ['1', '2', '3']
  svc.open = null
  serve()
  setDesktop({ width: 1440, height: 900 })
})

afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('access', () => {
  it('refuses people who can see neither scheduling nor the calendar, and reads nothing', () => {
    perms.granted = new Set()
    renderPage()
    expect(screen.getByText(/can't see this school's setup/)).toBeInTheDocument()
    expect(svc.year).not.toHaveBeenCalled()
    expect(svc.locations).not.toHaveBeenCalled()
  })

  it('does not run the leader-only problem check for a teacher, and says to ask a principal', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/Ask a principal to check the problems/)).toBeInTheDocument()
    expect(svc.attention).not.toHaveBeenCalled()
  })

  it('counts the open classes Today counts, not the overview total that includes a closed class', async () => {
    serve({ classrooms: 5 })
    svc.open = 4
    renderPage()
    expect(await screen.findByText(/3 grades · 4 classes/)).toBeInTheDocument()
  })

  it('opens for someone who can only change the calendar', async () => {
    perms.granted = new Set(['edit:calendar'])
    renderPage()
    expect(await screen.findByRole('region', { name: 'In this order' })).toBeInTheDocument()
  })

  it('offers the whole-school timetable to a leader', async () => {
    renderPage()
    expect(await screen.findByRole('link', { name: /Whole-school timetable/ })).toHaveAttribute('href', '/academics/setup/timetable')
  })

  it('hides the whole-school timetable from everyone else', async () => {
    perms.granted = new Set(['view:scheduling', 'edit:calendar'])
    renderPage()
    expect(await screen.findByRole('region', { name: 'In this order' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Whole-school timetable/ })).not.toBeInTheDocument()
  })
})

describe('desktop', () => {
  it('shows the step bar and the four steps in order, each with its state', async () => {
    renderPage()
    const bar = await screen.findByRole('navigation', { name: 'Setup steps' })
    expect(screen.getByRole('heading', { level: 1, name: 'School setup' })).toBeInTheDocument()
    expect(within(bar).getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/academics/setup/year', '/academics/setup/classes', '/academics/setup/day', '/academics/setup/rooms'])
    for (const name of ['School year, Ready', 'Grades and classes, Ready', 'School day, Ready', 'Rooms, Not started']) {
      expect(within(bar).getByRole('link', { name })).toBeInTheDocument()
    }
    expect(within(bar).queryByRole('link', { current: 'step' })).not.toBeInTheDocument()
    expect(steps().map((l) => l.textContent)).toEqual([
      'School year2026-27Ready',
      'Grades and classes3 grades · 3 classesReady',
      'School dayRegular dayReady',
      'RoomsWhere classes meetNot started',
    ])
    expect(screen.getByText('3 of 4 steps ready')).toBeInTheDocument()
    expect(screen.getByText('Hill School · School year 2026-27')).toBeInTheDocument()
  })

  it('names a step to check, and counts how many need a look', async () => {
    serve({ classrooms: 1, profile: { bell: null, gradeBells: [{ gradeLevels: ['1'], bell: { name: 'Morning' } }] }, rooms: 2 })
    renderPage()
    expect(await screen.findByText('2 need you')).toBeInTheDocument()
    expect(steps().map((l) => l.textContent)).toEqual([
      'School year2026-27Ready',
      'Grades and classes3 grades · 1 classTo check',
      'School day1 shiftTo check',
      'Rooms2 roomsReady',
    ])
  })

  it('leaves out a figure it cannot read: no year means no classroom count', async () => {
    serve({ year: null, profile: null })
    svc.grades = []
    renderPage()
    expect(await screen.findByText('0 of 4 steps ready')).toBeInTheDocument()
    expect(svc.overview).not.toHaveBeenCalled()
    expect(steps().map((l) => l.textContent)).toEqual([
      'School yearDates, terms and holidaysNot started',
      'Grades and classesGrades and their classroomsNot started',
      'School dayBells and shiftsNot started',
      'RoomsWhere classes meetNot started',
    ])
  })

  it('shows an error with Try again when a read fails, never an empty list', async () => {
    serve({ failRooms: true })
    renderPage()
    expect(await screen.findByText('School setup did not load')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'In this order' })).not.toBeInTheDocument()
    serve({ rooms: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'In this order' })).toBeInTheDocument()
    expect(svc.locations).toHaveBeenCalledTimes(2)
  })
})

describe('phone (PhoneHub)', () => {
  beforeEach(() => setPhone())

  it('holds skeleton rows while loading', () => {
    svc.locations.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(screen.getByRole('status')).toHaveTextContent(/Loading/)
    expect(screen.queryByRole('region', { name: 'In this order' })).not.toBeInTheDocument()
  })

  it('lists the steps as grouped rows, with no step bar', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'In this order' })
    expect(screen.getByRole('heading', { level: 1, name: 'School setup' })).toHaveClass('sr-only')
    expect(screen.queryByRole('navigation', { name: 'Setup steps' })).not.toBeInTheDocument()
    expect(steps().map((l) => l.getAttribute('href'))).toEqual(['/academics/setup/year', '/academics/setup/classes', '/academics/setup/day', '/academics/setup/rooms'])
    fireEvent.click(steps()[3])
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/setup/rooms' })
  })

  it('puts "Check School day" on the dock, opening the school day', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'In this order' })
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', title: 'School setup', primaryAction: { label: 'Check School day' } })
    chrome!.primaryAction!.onPress()
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/setup/day' })
  })

  it('reads in Nepali, with Nepali digits', async () => {
    await initI18n().changeLanguage('ne')
    renderPage()
    expect(await screen.findByText('४ मध्ये ३ चरण तयार')).toBeInTheDocument()
  })
})

describe('needs your attention (FE#1050)', () => {
  const sec = (sectionId: string, name: string, enrolled?: number) => ({ sectionId, name, gradeLevels: ['3'], ...(enrolled !== undefined && { enrolled }) })
  const items = [
    { kind: 'small_roster', severity: 'check', sectionNumber: '3A', groupSize: 29, sections: [sec('s-comp', '3A Computer', 16)] },
    { kind: 'inactive_teacher', severity: 'blocker', staffId: 'anjali', staffName: 'Anjali Yadav', employmentStatus: 'resigned', sections: [sec('s-1a', '1A Nepali'), sec('s-3b', '3B Nepali')] },
    { kind: 'untimed_period', severity: 'blocker', classPeriodId: 'p2', periodName: 'Period 2', bellScheduleId: 'b1', bellName: 'Regular Day', weekdays: [0, 1], sections: [sec('s-3a', '3A Math')] },
    { kind: 'no_days_off', severity: 'check', academicYearId: 'y-1', sections: [] },
    { kind: 'tax_ids', severity: 'blocker', pan: 'placeholder', vat: 'missing', sections: [] },
    { kind: 'grading_unconfirmed', severity: 'check', policyId: 'p', policyName: 'PABSON', passMark: 35, sections: [] },
    { kind: 'exam_not_ready', severity: 'blocker', examId: 'e1', examName: 'Third Term', startDate: '2027-01-05', papers: 0, status: 'scheduled', sections: [] },
  ]

  beforeEach(() => window.localStorage.clear())

  it('lists each problem worst first, blockers in their own group, and holds its step at To check', async () => {
    svc.attention.mockResolvedValue({ schoolId: 'school-hill', academicYearId: 'y-1', checkedDates: [], items, unchecked: [] })
    renderPage()
    const list = await screen.findByRole('region', { name: 'Needs your attention · 7 left' })
    const titles = within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titles).toEqual([
      'Do these first',
      'Anjali Yadav is resigned but still teaches 2 classes',
      'Period 2 is not on Regular Day',
      "The school's PAN number on receipts is not real",
      'Third Term starts Jan 5 and has no papers',
      'Worth a check',
      '1 class in 3A has fewer students than the rest',
      'The school year has no holidays',
      "The school hasn't confirmed its grading and pass mark",
    ])
    expect(within(list).getByText('0 of 7 done')).toBeInTheDocument()
    const bar = screen.getByRole('navigation', { name: 'Setup steps' })
    for (const name of ['School year, To check', 'Grades and classes, To check', 'School day, To check']) {
      expect(within(bar).getByRole('link', { name })).toBeInTheDocument()
    }
  })

  it('gives each problem a next step that opens the screen or field that fixes it', async () => {
    svc.attention.mockResolvedValue({ schoolId: 'school-hill', academicYearId: 'y-1', checkedDates: [], items, unchecked: [] })
    renderPage()
    const teachers = await screen.findByRole('link', { name: 'Choose teachers for 2 classes' })
    expect(teachers).toHaveAttribute('href', '/academics/classrooms/s-1a/edit?focus=teachers&queue=s-1a,s-3b')
    fireEvent.click(teachers)
    expect(navigate).toHaveBeenCalledWith({ to: '/academics/classrooms/s-1a/edit', search: { focus: 'teachers', queue: 's-1a,s-3b' } })
    expect(screen.getByRole('link', { name: 'Open Regular Day' })).toHaveAttribute('href', '/academics/setup/day')
    expect(screen.getByRole('link', { name: 'Enter PAN and VAT' })).toHaveAttribute('href', '/settings/school?edit=tax')
    expect(screen.getByRole('link', { name: 'Add papers to Third Term' })).toHaveAttribute('href', '/academics/exams/e1')
    expect(screen.getByRole('link', { name: 'Add students to 3A Computer' })).toHaveAttribute('href', '/academics/classrooms/s-comp?tab=people&mode=add')
    expect(screen.getByRole('link', { name: 'Add holidays' })).toHaveAttribute('href', '/academics/setup/year?panel=holidays&select=holiday:new')
    expect(screen.getByRole('link', { name: 'Review grade bands and pass mark' })).toHaveAttribute('href', '/academics/classrooms?tab=policies')
    const show = screen.getByRole('button', { name: /Show 2 classes/ })
    fireEvent.click(show)
    expect(show).toHaveAttribute('aria-expanded', 'true')
    const classes = screen.getByRole('list', { name: /Anjali Yadav is resigned/ })
    expect(within(classes).getAllByRole('link', { name: 'Change teacher' }).map((l) => l.getAttribute('href'))).toEqual([
      '/academics/classrooms/s-1a/edit?focus=teachers',
      '/academics/classrooms/s-3b/edit?focus=teachers',
    ])
  })

  it('lets the school leave a check as is, counts it done, and puts it back on request', async () => {
    svc.attention.mockResolvedValue({ schoolId: 'school-hill', academicYearId: 'y-1', checkedDates: [], items, unchecked: [] })
    renderPage()
    await screen.findByRole('region', { name: 'Needs your attention · 7 left' })
    expect(screen.getAllByRole('button', { name: 'Leave as is' })).toHaveLength(3)
    fireEvent.click(screen.getAllByRole('button', { name: 'Leave as is' })[0]!)
    expect(await screen.findByRole('region', { name: 'Needs your attention · 6 left' })).toBeInTheDocument()
    expect(screen.getByText('1 of 7 done')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Left as is · 1/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Put back on the list' }))
    expect(await screen.findByRole('region', { name: 'Needs your attention · 7 left' })).toBeInTheDocument()
  })

  it('shows nothing when the school has no problems or the server cannot check yet', async () => {
    svc.attention.mockResolvedValue({ schoolId: 'school-hill', academicYearId: 'y-1', checkedDates: [], items: [], unchecked: [] })
    renderPage()
    await screen.findByRole('region', { name: 'In this order' })
    expect(screen.queryByRole('region', { name: /Needs your attention/ })).not.toBeInTheDocument()
  })

  it('says when a check could not run instead of calling the school clear', async () => {
    svc.attention.mockResolvedValue({ schoolId: 'school-hill', academicYearId: 'y-1', checkedDates: [], items: [], unchecked: ['inactive_teacher'] })
    renderPage()
    expect(await screen.findByText(/Some setup checks could not run/)).toBeInTheDocument()
  })
})
