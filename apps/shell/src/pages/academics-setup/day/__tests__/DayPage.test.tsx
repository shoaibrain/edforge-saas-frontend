/**
 * School day (/academics/setup/day, SET-B5), mocked at the service boundary:
 * today's shifts side by side with the now line and the hand-over band, the
 * source in words, exam, closed and out-of-year days, the shift cards with
 * one Default badge, the day-type preview and the phone dock.
 */
import { useAuthStore } from '@/stores/auth.store'
import type { ReactNode } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as SchoolReads from '@edforge/api-client/school-reads'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { BELLS, EXAM_DAY, GRADED, HOLIDAY, WEEKEND } from './fixtures'

const perms = vi.hoisted(() => ({ granted: new Set<string>() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const svc = vi.hoisted(() => ({ schoolUnread: false, hours: vi.fn(), profile: vi.fn(), bells: vi.fn(), year: vi.fn(), dates: vi.fn() }))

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
vi.mock('@/services/tenant.service', () => ({ tenantService: { getSchoolConfiguration: () => svc.hours() } }))
vi.mock('@/services/shift-profile.service', () => ({ getShiftProfile: svc.profile }))
vi.mock('@/services/bell-schedule.service', () => ({ getBellSchedules: svc.bells }))
vi.mock('@/services/home.service', () => ({ getCurrentAcademicYear: svc.year }))
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: svc.dates }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<typeof SchoolReads>()),
  useSchoolEnabledGradeOptions: () => ({ options: [], isLoading: false, isError: svc.schoolUnread, retry: () => {}, source: 'enabledGradeLevels', labels: { PG: { en: 'Playgroup' }, NUR: { en: 'Nursery' } } }),
}))

import SchoolDayPage from '../index'

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SchoolDayPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  vi.useFakeTimers({ toFake: ['Date'] })
  // 09:20 in Kathmandu on 2026-06-01
  vi.setSystemTime(new Date('2026-06-01T03:35:00Z'))
})
afterAll(() => vi.useRealTimers())

beforeEach(() => {
  vi.clearAllMocks()
  svc.schoolUnread = false
  svc.hours.mockResolvedValue({ startTime: '10:00', endTime: '16:00', periodDuration: 45, schoolDays: [1, 2, 3, 4, 5] })
  perms.granted = new Set(['view:scheduling', 'edit:scheduling', 'create:scheduling'])
  route.search = { manage: true }
  svc.profile.mockResolvedValue(GRADED)
  svc.bells.mockResolvedValue({ items: BELLS, total: BELLS.length, hasMore: false })
  svc.year.mockResolvedValue({ yearId: 'y-1', name: '2026-27' })
  svc.dates.mockResolvedValue({ items: [{ date: '2026-06-03' }, { date: '2026-06-02' }] })
  setDesktop({ width: 1440, height: 900 })
})
afterEach(() => resetViewport())

const timeline = () => screen.getByRole('region', { name: /^Bells on/ })

describe('desktop (DeskDay)', () => {
  it('shows a graded day with a school-wide fallback column, and no hand-over band', async () => {
    renderPage()
    expect(await screen.findByText('Open 6:00 AM to 4:00 PM')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'School day' })).toBeInTheDocument()
    const lists = within(timeline()).getAllByRole('list')
    expect(lists.map((l) => l.getAttribute('aria-label'))).toEqual(['Morning shift', 'Day shift (fallback)'])
    expect(within(timeline()).getByText('Playgroup – Nursery')).toBeInTheDocument()
    expect(within(timeline()).getByText('every other grade')).toBeInTheDocument()
    expect(within(timeline()).getAllByTestId('bell-now')).toHaveLength(2)
    expect(within(timeline()).queryAllByRole('img', { name: 'Both shifts are in, 10:00 AM to 10:30 AM' })).toHaveLength(0)
    expect(screen.queryByText(/both shifts are in/)).not.toBeInTheDocument()
    expect(screen.getByText('School default')).toBeInTheDocument()
    const now = screen.getByRole('region', { name: 'Right now · 9:20 AM' })
    expect(now).toHaveTextContent('Morning shift, Period 5')
    expect(now).toHaveTextContent('ends in 30 min. Day shift (fallback) arrives at 10:00 AM.')
    expect(screen.getByRole('navigation', { name: 'Setup steps' }).querySelector('[aria-current="step"]')).toHaveAttribute('href', '/academics/setup/day')
  })

  it('lists the shifts with exactly one Default badge, a future start, and links to each shift', async () => {
    renderPage()
    const aside = await screen.findByRole('complementary', { name: 'Shifts' })
    expect(within(aside).getAllByText('Default')).toHaveLength(1)
    const day = within(aside).getByRole('link', { name: 'Edit Day shift' })
    expect(day).toHaveTextContent('Default')
    expect(day).toHaveAttribute('href', '/academics/setup/day?shift=bell-day')
    expect(within(aside).getByRole('link', { name: 'Edit Morning shift' })).toHaveTextContent('6:00 AM – 10:30 AM · Playgroup to Nursery')
    expect(within(aside).getByRole('link', { name: 'Edit Next year day' })).toHaveTextContent('Starts on')
    expect(within(aside).queryByRole('link', { name: 'Edit Old shift' })).not.toBeInTheDocument()
    fireEvent.click(within(aside).getByRole('button', { name: 'Add shift' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/day', search: { manage: true, shift: 'new' } })
  })

  it('lists special days with a Use on dates button, and previews an exam day; Half day is off with its reason', async () => {
    perms.granted.add('edit:calendar')
    renderPage()
    const special = await screen.findByRole('region', { name: 'Special days' })
    expect(within(special).getByText('9:00 AM – 1:00 PM · 2 periods')).toBeInTheDocument()
    expect(within(special).getByRole('button', { name: 'Use Exam day on dates' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Half day' })).toBeDisabled()
    expect(screen.getByText('No half day bell yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Exam day' }))
    expect(within(timeline()).getAllByRole('list').map((l) => l.getAttribute('aria-label'))).toEqual(['Exam day'])
    expect(within(timeline()).queryByTestId('bell-now')).not.toBeInTheDocument()
    expect(screen.getByText('Preview from your bells')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Right now/ })).not.toBeInTheDocument()
  })

  it('shows an exam day set for the date, with its source in words', async () => {
    svc.profile.mockResolvedValue(EXAM_DAY)
    renderPage()
    expect(await screen.findByText('Set for this date')).toBeInTheDocument()
    expect(within(timeline()).getAllByRole('list').map((l) => l.getAttribute('aria-label'))).toEqual(['Exam day'])
    expect(screen.getByRole('radio', { name: 'Exam day' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('region', { name: 'Right now · 9:20 AM' })).toHaveTextContent('Exam day, Sitting 1')
  })

  it('says a holiday in words, with the next school day and the normal day below', async () => {
    svc.profile.mockResolvedValue(HOLIDAY)
    renderPage()
    expect(await screen.findByText('Today is a holiday. No classes.')).toBeInTheDocument()
    expect(await screen.findByText(/Next school day: .*2/)).toBeInTheDocument()
    expect(svc.dates).toHaveBeenCalledWith('school-hill', expect.objectContaining({ academicYearId: 'y-1', startDate: '2026-06-02', isInstructionalDay: true }))
    expect(screen.queryByRole('region', { name: /Right now/ })).not.toBeInTheDocument()
    expect(within(timeline()).getAllByRole('list').map((l) => l.getAttribute('aria-label'))).toEqual(['Morning shift', 'Day shift (fallback)'])
  })

  it('says a weekend in words', async () => {
    svc.profile.mockResolvedValue(WEEKEND)
    renderPage()
    expect(await screen.findByText('Today is a weekend. No classes.')).toBeInTheDocument()
  })

  it('says plainly when today is not in the school year (404)', async () => {
    svc.profile.mockResolvedValue(null)
    renderPage()
    expect(await screen.findByText("This date isn't in the school year")).toBeInTheDocument()
    expect(svc.dates).not.toHaveBeenCalled()
  })

  it('shows the error state when a read fails', async () => {
    svc.bells.mockRejectedValue(new Error('down'))
    renderPage()
    expect(await screen.findByText("Couldn't load the school day")).toBeInTheDocument()
  })

  it('shows no made-up school hours and no Edit while the saved ones could not be read', async () => {
    useAuthStore.setState({ user: { globalRole: 'TenantAdmin' } as never })
    svc.hours.mockRejectedValue(new Error('down'))
    renderPage()
    expect(await screen.findByText("The school's hours couldn't be read")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  })

  it('offers no shift form from a stand-in grade list when the school record could not be read', async () => {
    svc.schoolUnread = true
    route.search = { manage: true, shift: 'new' }
    renderPage()
    expect(await screen.findByText("Couldn't load the school day")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument()
  })

  it('hides Add shift from someone who may not create a bell', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    await screen.findByRole('complementary', { name: 'Shifts' })
    expect(screen.queryByRole('button', { name: 'Add shift' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /on dates/ })).not.toBeInTheDocument()
  })

  it('a read-only role sees the shifts as cards, not links to a form it cannot open, and no hours Edit', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    await screen.findByRole('complementary', { name: 'Shifts' })
    expect(screen.queryByRole('link', { name: /^Edit / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
  })
})

describe('phone (PhoneDay)', () => {
  beforeEach(() => setPhone())

  it('shows the shifts and special days, with Add shift on the dock', async () => {
    renderPage()
    expect(await screen.findByText('Shifts')).toBeInTheDocument()
    expect(screen.getAllByText('Default')).toHaveLength(1)
    expect(screen.getByText('Each grade follows one shift. A grade you don\'t put in a shift follows Day shift.')).toBeInTheDocument()
    expect(screen.getByText('Special days')).toBeInTheDocument()
    // No large title (#1264): the name is in the top bar; the h1 is for screen readers.
    expect(screen.getByRole('heading', { level: 1, name: 'School day' })).toHaveClass('sr-only')
    expect(document.querySelector('[data-top-bar] [data-bar-title]')).toHaveClass('opacity-100')
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', title: 'School day', primaryAction: { label: 'Add shift' } })
    chrome!.primaryAction!.onPress()
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/day', search: { manage: true, shift: 'new' } })
  })

  it('keeps School hours as one quiet row at the foot of the page, after the shifts', async () => {
    renderPage()
    const shifts = await screen.findByText('Shifts')
    const hours = screen.getByText('School hours')
    expect(shifts.compareDocumentPosition(hours) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Special days').compareDocumentPosition(hours) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a read-only role gets no Add shift, no tappable shift rows, and a read-only note', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText('Shifts')).toBeInTheDocument()
    expect(getPhoneChrome()?.primaryAction).toBeUndefined()
    expect(screen.queryByRole('link', { name: /shift/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /School hours/ })).not.toBeInTheDocument()
  })
})

describe('settings page (drawn)', () => {
  beforeEach(() => {
    route.search = {}
    useAuthStore.setState({ user: { globalRole: 'TenantAdmin' } as never })
  })

  it('leaves the school week and hours to an admin, who alone can save them', async () => {
    useAuthStore.setState({ user: { globalRole: 'SchoolUser' } as never })
    renderPage()
    expect(await screen.findByText('Monday to Friday')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Monday to Friday' })).toBeNull()
  })

  it('writes the bell as sentences and opens a shift in the shift form', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: 'Monday to Friday' })).toBeInTheDocument()
    const shifts = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('shift='))
    expect(shifts.length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Hours, routines, special days and more' })).toHaveAttribute('href', '/academics/setup/day?manage=true')
  })

  it('reads only for someone who cannot change bells', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/A principal or an organization admin can change these/)).toBeInTheDocument()
    expect(screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.includes('shift='))).toHaveLength(0)
  })
})
