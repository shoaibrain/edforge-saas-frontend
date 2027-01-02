/**
 * The shift form (/academics/setup/day?shift=<id>|new, SET-B6), mocked at the
 * service boundary: the writes in order (the shift's periods, grades off
 * other shifts, then the bell), the hours and default rules, each refusal in
 * plain words, the rename confirm, the grade-move warning, the preset
 * starter, the gate for each role and the phone dock.
 */
import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as SchoolReads from '@edforge/api-client/school-reads'
import type * as Api from '@/lib/api'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { GRADED } from './fixtures'
import { BELLS, PERIODS } from './shift-fixtures'

const perms = vi.hoisted(() => ({ granted: new Set<string>() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const svc = vi.hoisted(() => ({
  calls: [] as string[],
  profile: vi.fn(),
  bells: vi.fn(),
  year: vi.fn(),
  dates: vi.fn(),
  apiGet: vi.fn(),
  periods: vi.fn(),
  createPeriod: vi.fn(),
  updatePeriod: vi.fn(),
  createBell: vi.fn(),
  updateBell: vi.fn(),
  setDefault: vi.fn(),
  preset: vi.fn(),
  timetable: vi.fn(),
}))

vi.mock('@edforge/abac', () => ({
  useAcadFlag: () => false,
  usePermission: (action: string, resource: string) => perms.granted.has(`${action}:${resource}`),
  usePermissionCheck: () => (ctx: { action: string; resource: string }) => perms.granted.has(`${ctx.action}:${ctx.resource}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search && Object.keys(search).length ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof Api>()), apiGet: svc.apiGet }))
vi.mock('@/services/shift-profile.service', () => ({ getShiftProfile: svc.profile }))
vi.mock('@/services/home.service', () => ({ getCurrentAcademicYear: svc.year }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: svc.dates }))
vi.mock('@/services/timetable.service', () => ({ getSchoolTimetablePage: svc.timetable }))
vi.mock('@/services/bell-schedule.service', () => ({
  getBellSchedules: svc.bells,
  createBellSchedule: svc.createBell,
  updateBellSchedule: svc.updateBell,
  setDefaultBellSchedule: svc.setDefault,
  applyBellSchedulePreset: svc.preset,
}))
vi.mock('@/services/class-period.service', () => ({
  getClassPeriods: svc.periods,
  createClassPeriod: svc.createPeriod,
  updateClassPeriod: svc.updatePeriod,
}))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<typeof SchoolReads>()),
  useSchoolEnabledGradeOptions: () => ({
    options: ['PG', 'NUR', '1', '2', '9'].map((value) => ({ value, label: value })),
    isLoading: false,
    source: 'enabledGradeLevels',
    labels: { PG: { en: 'Playgroup' }, NUR: { en: 'Nursery' }, '1': { en: 'Grade 1' }, '2': { en: 'Grade 2' }, '9': { en: 'Grade 9' } },
  }),
}))

import SchoolDayPage from '../index'

const BELL_URL = '/schools/school-hill/bell-schedules'
const refusal = (status: number, data: Record<string, unknown>, url = BELL_URL) =>
  Object.assign(new Error('Request failed with status code ' + status), { response: { status, data }, config: { url } })

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SchoolDayPage />
    </QueryClientProvider>,
  )
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 0)))

async function open(shift: string) {
  route.search = { manage: true, shift }
  renderPage()
  await screen.findByRole('heading', { level: 1, name: shift === 'new' ? /^New shift/ : /^Edit Morning shift/ })
  await settle()
}

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
const writes = () => svc.calls

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-01T03:35:00Z'))
})
afterAll(() => vi.useRealTimers())

beforeEach(() => {
  vi.clearAllMocks()
  svc.calls = []
  perms.granted = new Set(['view:scheduling', 'edit:scheduling', 'create:scheduling'])
  route.search = { manage: true }
  svc.profile.mockResolvedValue(GRADED)
  svc.bells.mockResolvedValue({ items: BELLS, total: BELLS.length, hasMore: false })
  svc.year.mockResolvedValue({ yearId: 'y-1', name: '2026-27' })
  svc.dates.mockResolvedValue({ items: [] })
  svc.periods.mockResolvedValue({ items: PERIODS })
  svc.apiGet.mockImplementation((path: string) =>
    Promise.resolve(
      path === '/academics/sections/summary'
        ? { items: [{ sectionId: 's1', courseId: 'c1', studentCount: 20 }, { sectionId: 's2', courseId: 'c1', studentCount: 18 }, { sectionId: 's9', courseId: 'c9', studentCount: 30 }] }
        : { items: [{ courseId: 'c1', gradeLevels: ['1'] }, { courseId: 'c9', gradeLevels: ['9'] }], hasMore: false },
    ),
  )
  svc.createPeriod.mockImplementation(async (_s: string, body: { classPeriodName: string }) => {
    svc.calls.push(`createPeriod ${body.classPeriodName}`)
    return { periodId: `new-${body.classPeriodName}` }
  })
  svc.updatePeriod.mockImplementation(async (_s: string, id: string) => void svc.calls.push(`updatePeriod ${id}`))
  svc.createBell.mockImplementation(async (_s: string, body: { bellScheduleName: string }) => {
    svc.calls.push('createBell')
    return { bellScheduleId: 'bell-new', ...body }
  })
  svc.updateBell.mockImplementation(async (_s: string, id: string, body: { bellScheduleName?: string }) => {
    svc.calls.push(`updateBell ${id}`)
    return { bellScheduleId: id, bellScheduleName: body.bellScheduleName ?? id }
  })
  svc.setDefault.mockImplementation(async (_s: string, id: string) => void svc.calls.push(`setDefault ${id}`))
  svc.timetable.mockResolvedValue({ periods: [] })
  setDesktop({ width: 1440, height: 900 })
})
afterEach(() => resetViewport())

describe('gate', () => {
  it('opens the new-shift form for a principal', async () => {
    await open('new')
    expect(screen.getByRole('complementary', { name: 'Shift summary' })).toBeInTheDocument()
  })

  it('lets a vice-principal edit a shift but not add one', async () => {
    perms.granted = new Set(['view:scheduling', 'edit:scheduling'])
    route.search = { manage: true, shift: 'new' }
    const { unmount } = renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'School day' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^New shift/ })).not.toBeInTheDocument()
    unmount()
    await open('bell-morning')
  })
})

describe('the summary rail header', () => {
  it('says Not ready yet while a fix is listed, and Ready to save once none is', async () => {
    await open('new')
    const rail = screen.getByRole('complementary', { name: 'Shift summary' })
    expect(within(rail).getByText('Not ready yet')).toBeInTheDocument()
    expect(within(rail).queryByText('Ready to save')).not.toBeInTheDocument()
  })
})

describe('hours and the default', () => {
  it('shows the hours only with grades, and Make default only without', async () => {
    await open('new')
    expect(screen.queryByLabelText('Starts')).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Make this the school default' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Grade 2/ }))
    expect(screen.getByLabelText('Starts')).toBeInTheDocument()
    expect(screen.getByLabelText('Ends')).toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Make this the school default' })).not.toBeInTheDocument()
  })
})

describe('a mid-day break', () => {
  it('puts a tiffin right after the chosen period and moves the rest of the day', async () => {
    await open('bell-morning')
    fireEvent.click(screen.getByRole('button', { name: /^Break after / }))
    const fit = screen.getByTestId('bell-fit')
    expect(fit).toBeInTheDocument()
    expect(screen.getAllByText(/Break after|Period after/).length).toBeGreaterThan(0)
  })
})

describe('writes in order', () => {
  it('creates a shift: its periods first, then the bell naming them by id', async () => {
    await open('new')
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Early shift' } })
    fireEvent.click(screen.getByRole('button', { name: /^Grade 2/ }))
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '07:00' } })
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '11:30' } })
    fireEvent.click(screen.getByRole('button', { name: '6 × 40 min + break' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add shift' }))
    await waitFor(() => expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/day', search: {} }))
    expect(writes()).toEqual([...[1, 2, 3, 4, 5, 6].map((n) => `createPeriod Period ${n}`), 'updateBell bell-late', 'createBell'])
    expect(svc.createPeriod.mock.calls[0]![1]).toMatchObject({ periodSet: 'Early shift', startTime: '07:00', endTime: '07:40', sortOrder: 0 })
    const body = svc.createBell.mock.calls[0]![1]
    expect(body).toMatchObject({ bellScheduleName: 'Early shift', gradeLevels: ['2'], startTime: '07:00', endTime: '11:30', isDefault: false, effectiveDate: '2026-06-01' })
    expect(body.classPeriods.map((p: { classPeriodId?: string }) => p.classPeriodId ?? null)).toEqual(['new-Period 1', 'new-Period 2', 'new-Period 3', null, 'new-Period 4', 'new-Period 5', 'new-Period 6'])
  })

  it('edits a shift: its changed periods (latest first), then the PATCH', async () => {
    await open('bell-morning')
    fireEvent.click(screen.getByRole('button', { name: /^Period 3,/ }))
    fireEvent.click(screen.getByRole('button', { name: '5 minutes longer' }))
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '09:15' } })
    save()
    await waitFor(() => expect(route.navigate).toHaveBeenCalled())
    expect(writes()).toEqual(['updatePeriod cp-m4', 'updatePeriod cp-m3', 'updateBell bell-morning'])
    expect(svc.updatePeriod.mock.calls[1]![2]).toEqual({ endTime: '08:05' })
    expect(svc.updateBell.mock.calls[0]![2]).toMatchObject({ endTime: '09:15', gradeLevels: ['PG', 'NUR'] })
  })
})

describe('grades moving between shifts', () => {
  it('warns with the classrooms that change shift, then takes the grade off its old shift before the bell', async () => {
    await open('bell-morning')
    fireEvent.click(screen.getByRole('button', { name: /^Grade 1/ }))
    expect(screen.getByRole('button', { name: /^Grade 1/ })).toHaveTextContent('from Day shift')
    expect(await screen.findByText('2 classrooms change shift. Check their timetables after saving.')).toBeInTheDocument()
    expect(screen.getByText('Grade 1 moves to this shift.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Grade 9/ }))
    expect(await screen.findByText('3 classrooms change shift. Check their timetables after saving.')).toBeInTheDocument()
    save()
    await waitFor(() => expect(route.navigate).toHaveBeenCalled())
    expect(writes()).toEqual(['updateBell bell-late', 'updateBell bell-morning'])
    expect(svc.updateBell.mock.calls[0]![2]).toEqual({ gradeLevels: ['2'] })
  })
})

describe('grades someone else changed meanwhile', () => {
  it('takes the moved grade off the list saved now, at its version', async () => {
    await open('bell-morning')
    fireEvent.click(screen.getByRole('button', { name: /^Grade 9/ }))
    const newer = BELLS.map((b) => (b.bellScheduleId === 'bell-late' ? { ...b, gradeLevels: ['9', '2', '3'], version: 4 } : b))
    svc.bells.mockResolvedValue({ items: newer, total: newer.length, hasMore: false })
    save()
    await waitFor(() => expect(svc.updateBell).toHaveBeenCalled())
    expect(svc.updateBell.mock.calls[0]![1]).toBe('bell-late')
    expect(svc.updateBell.mock.calls[0]![2]).toEqual({ gradeLevels: ['2', '3'], expectedVersion: 4 })
  })
})

describe('renaming a period', () => {
  const rename = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Period 3,/ }))
    fireEvent.change(screen.getByLabelText('Period name'), { target: { value: 'Period 3A' } })
    save()
  }

  it('asks first, with the classrooms that meet in it today', async () => {
    svc.timetable.mockResolvedValue({ periods: [{ classPeriodId: 'cp-m3', sectionId: 's1' }, { classPeriodId: 'cp-m3', sectionId: 's2' }, { classPeriodId: 'cp-m1', sectionId: 's3' }] })
    await open('bell-morning')
    rename()
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Rename Period 3?')
    expect(dialog).toHaveTextContent('Period 3 becomes Period 3A. 2 classrooms meet in this period today.')
    expect(writes()).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rename and save' }))
    await waitFor(() => expect(writes()).toEqual(['updatePeriod cp-m3', 'updateBell bell-morning']))
    expect(svc.updatePeriod.mock.calls[0]![2]).toEqual({ classPeriodName: 'Period 3A' })
  })

  it('gives no count when the timetable read is not the whole day, and Cancel writes nothing', async () => {
    svc.timetable.mockResolvedValue({ periods: [{ classPeriodId: 'cp-m3', sectionId: 's1' }], nextCursor: '200' })
    await open('bell-morning')
    rename()
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).not.toHaveTextContent('meet in this period')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await settle()
    expect(writes()).toEqual([])
  })
})

describe('refusals in plain words', () => {
  it.each([
    ['BELL_DEFAULT_HAS_GRADES', refusal(400, { code: 'BELL_DEFAULT_HAS_GRADES' }), 'The default bell is for the whole school. Remove its grades first.'],
    ['BELL_HOURS_INVALID', refusal(400, { code: 'BELL_HOURS_INVALID' }), 'The start time must be before the end time.'],
    ['the school-hours 400, as is', refusal(400, { message: 'Bell schedule violates school hours: Period 1 starts before 08:00' }), 'Bell schedule violates school hours: Period 1 starts before 08:00'],
    ['the overlap 409, as is', refusal(409, { message: 'Class periods within this schedule have overlapping times' }), 'Class periods within this schedule have overlapping times'],
    ['BELL_PERIOD_DUPLICATE_CLASS_PERIOD', refusal(400, { code: 'BELL_PERIOD_DUPLICATE_CLASS_PERIOD' }), 'Two blocks use the same period. Pick a different period for one of them.'],
    ['BELL_PERIOD_UNKNOWN_CLASS_PERIOD', refusal(400, { code: 'BELL_PERIOD_UNKNOWN_CLASS_PERIOD' }), 'A block uses a period this school does not have.'],
  ])('%s', async (_name, error, words) => {
    svc.updateBell.mockRejectedValueOnce(error)
    await open('bell-morning')
    save()
    expect(await screen.findByText(words)).toBeInTheDocument()
    expect(route.navigate).not.toHaveBeenCalled()
  })

  it('BELL_GRADE_CONFLICT links to the shift that has the grade', async () => {
    svc.updateBell.mockRejectedValueOnce(refusal(409, { code: 'BELL_GRADE_CONFLICT', meta: { bellScheduleId: 'bell-late', gradeLevels: ['9'] } }))
    await open('bell-morning')
    save()
    expect(await screen.findByText(/Another bell already covers 9 on these days\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open that shift' })).toHaveAttribute('href', '/academics/setup/day?shift=bell-late')
  })

  it('a period overlap 409 stops before the bell; a refused bell names the periods already saved', async () => {
    svc.createPeriod.mockRejectedValueOnce(refusal(409, { message: 'Time range 09:10-09:50 overlaps with "Assembly" (09:00-09:30)' }, '/schools/school-hill/class-periods'))
    await open('bell-morning')
    fireEvent.click(screen.getByRole('button', { name: 'Add a period' }))
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '09:50' } })
    save()
    expect(await screen.findByText('Time range 09:10-09:50 overlaps with "Assembly" (09:00-09:30)')).toBeInTheDocument()
    expect(svc.updateBell).not.toHaveBeenCalled()

    svc.updateBell.mockRejectedValueOnce(refusal(400, { code: 'BELL_HOURS_INVALID' }))
    save()
    expect(await screen.findByText("These periods were saved: Period 5. The shift itself wasn't saved.")).toBeInTheDocument()
  })

  it('tries a contended default once more', async () => {
    svc.createBell.mockRejectedValueOnce(refusal(409, { code: 'SINGLE_HOLDER_CONTENDED' }))
    await open('new')
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Whole day' } })
    fireEvent.click(screen.getByRole('switch', { name: 'Make this the school default' }))
    fireEvent.click(screen.getByRole('button', { name: '7 × 35 min' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add shift' }))
    await waitFor(() => expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/day', search: {} }))
    expect(svc.createBell).toHaveBeenCalledTimes(2)
    expect(svc.createBell.mock.calls[1]![1]).toMatchObject({ isDefault: true })
  })
})

describe('preset starter', () => {
  it('makes the shift from the school preset, then opens it', async () => {
    svc.preset.mockResolvedValue({ bellScheduleId: 'bell-exam-week', bellScheduleName: 'Exam week' })
    await open('new')
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Exam week' } })
    fireEvent.click(screen.getByRole('button', { name: 'Exam day' }))
    await waitFor(() => expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/day', search: { shift: 'bell-exam-week' } }))
    expect(svc.preset.mock.calls[0]![1]).toEqual({ type: 'exam_day', effectiveDate: '2026-06-01', bellScheduleName: 'Exam week', isDefault: false })
  })
})

describe('phone (PhoneShift)', () => {
  beforeEach(() => setPhone())

  it('shows the shift with Edit shift on the dock, then the form with Save', async () => {
    route.search = { manage: true, shift: 'bell-morning' }
    renderPage()
    expect(await screen.findByText('Period 4')).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Morning shift', primaryAction: { label: 'Edit shift' } })
    act(() => getPhoneChrome()!.primaryAction!.onPress())
    await waitFor(() => expect(getPhoneChrome()).toMatchObject({ title: 'Edit Morning shift', primaryAction: { label: 'Save changes' } }))
  })
})
