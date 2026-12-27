/**
 * People › Leave on the sample school (Wed Feb 10, 2027): what the page draws
 * for each persona through the real ABAC matrix, from reads that keep to the
 * published contract, and each state it can be in.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { calendarDateListResponseSchema, schoolLeaveListResponseSchema, staffListResponseSchema, type LeaveRequestResponseDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import type { SchoolRole } from '@edforge/types'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../test-utils/phone'
import { SAMPLE, relatedId, staffDto } from '../../../../../test-utils/fixtures/sample-school'
import { STAFF_LEAVE, calendarDate, daysBetween } from '../../../../../test-utils/fixtures/sample-school/day'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const net = vi.hoisted(() => ({ online: true }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: (o: { params?: { staffId: string }; search: { tab?: string; req?: string } }) => ({ publicHref: o.params ? `/people/staff/${o.params.staffId}?tab=${o.search.tab}` : `/people/leave?req=${o.search.req}` }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object }>()
  return { ...real, useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: 'gregorian' }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// A school that takes no student leave: only the staff's is drawn here.
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => false }) }))

import LeavePage from '../leave'

let leaves: readonly LeaveRequestResponseDto[]
let calendarFails: boolean
const search = (patch: number = -1) => route.navigate.mock.calls.at(patch)![0].search({}) as Record<string, unknown>

type Assignments = Record<string, SchoolRole>
function open(who: 'TenantAdmin' | SchoolRole | Assignments | null) {
  const admin = who === 'TenantAdmin'
  const assignments: Assignments = typeof who === 'string' ? (admin ? {} : { [SCHOOL]: who as SchoolRole }) : (who ?? {})
  const user = who && { id: 'me', email: 'me@school.example', name: 'Me', globalRole: admin ? 'TenantAdmin' : 'StandardUser', tenantId: SAMPLE.tenant.id, assignments }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<LeavePage />, { wrapper: Providers })
}
const section = (name: string | RegExp) => screen.findByRole('region', { name })
const people = (el: HTMLElement) => within(el).getAllByRole('link').map((a) => a.textContent)
const cell = (name: string) => screen.getByRole('gridcell', { name }).textContent

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  route.search = {}
  net.online = true
  leaves = STAFF_LEAVE
  calendarFails = false
  api.apiGet.mockImplementation(async (url: string, p: Record<string, string> = {}) => {
    if (url === '/staff') return staffListResponseSchema.parse({ items: SAMPLE.staff.map(staffDto), hasMore: false })
    if (url === `/schools/${SCHOOL}/leave`) return schoolLeaveListResponseSchema.parse({ items: leaves.filter((l) => l.startDate <= p.to! && l.endDate >= p.from!), truncated: false })
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [1, 2, 3, 4, 5] }
    if (url === `/schools/${SCHOOL}/calendar-dates`) {
      if (calendarFails) throw Object.assign(new Error('no'), { status: 500 })
      return calendarDateListResponseSchema.parse({ items: daysBetween(p.startDate!, p.endDate!).map((d) => calendarDate(d)), hasMore: false })
    }
    return { items: [] }
  })
})
afterEach(() => {
  cleanup()
  resetViewport()
})

describe('who sees staff leave', () => {
  it.each(['TenantAdmin', 'Principal'] as const)('%s decides: the requests wait for them, and they record leave', async (persona) => {
    open(persona)
    expect(people(await section(/^Waiting for you/))).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Record leave' })).toHaveClass('filled')
    expect(screen.queryByText(/The principal decides/)).toBeNull()
    expect(getDockPlace()?.jobs).toHaveProperty('Record leave')
  })

  it('in Nepali the dock’s job is named in Nepali, under the design’s key', async () => {
    open('Principal')
    await section(/^Waiting for you/)
    await act(() => initI18n().changeLanguage('ne'))
    await waitFor(() => expect(getDockPlace()?.jobs?.['Record leave']?.label).toBe('बिदा राख्नुहोस्'))
    await act(() => initI18n().changeLanguage('en'))
  })

  it('a vice principal reads: the principal decides, and no button writes', async () => {
    open('VicePrincipal')
    const waiting = await section(/^Waiting for the principal/)
    expect(people(waiting)).toHaveLength(3)
    expect(waiting).toHaveTextContent('The principal decides leave. You can read each request.')
    expect(screen.queryByRole('button', { name: /record leave|approve|turn down/i })).toBeNull()
    expect(getDockPlace()?.jobs).toEqual({})
  })

  it('a vice principal’s link to Record leave opens the page, not the form', async () => {
    route.search = { rec: true }
    open('VicePrincipal')
    await section(/^Waiting for the principal/)
    expect(screen.queryByRole('dialog', { name: 'Record leave' })).toBeNull()
  })

  const others = { elsewhere: 'Principal' } as Assignments
  it.each<[string, Assignments | SchoolRole | null]>([
    ['Parent', 'Parent'],
    ['Student', 'Student'],
    ['an empty role here', { [SCHOOL]: '' as SchoolRole }],
    ['no role at any school', {}],
    ['no one signed in', null],
    ['a principal of another school', others],
  ])('%s gets no page and no read', async (_, who) => {
    for (const device of [() => setDesktop({ width: 1440, height: 900 }), () => setPhone()]) {
      device()
      open(who)
      expect(await screen.findByText("You can't open Leave")).toBeInTheDocument()
      expect(screen.queryByText('Angelina Turner')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Record leave' })).toBeNull()
      expect(getDockPlace()).toBeNull()
      expect(api.apiGet).not.toHaveBeenCalled()
      cleanup()
    }
  })

  it('a principal here who teaches at another school still decides here', async () => {
    open({ elsewhere: 'Teacher', [SCHOOL]: 'Principal' })
    expect(await section(/^Waiting for you/)).toBeInTheDocument()
  })
})

describe('what it says', () => {
  it('names who is waiting, for which school days, and who is away today', async () => {
    open('Principal')
    expect(people(await section(/^Waiting for you/))).toEqual([
      'Angelina TurnerPersonal · Feb 12 to 16 · 2 daysAsked 2 days ago',
      'Richard BrennanAnnual · Feb 17 to 18 · 2 daysAsked yesterday',
      'Claire GreenePersonal · Feb 18 · 1 dayAsked today',
    ])
    expect(people(await section('Away today'))).toEqual(['Ryan DoyleTraining', 'Allison PorterSick', 'Jasmine GarciaPersonal · morning'])
    expect(screen.getByText('3 waiting · 3 away today · 9 this month')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Whose leave' })).toBeNull()
  })

  it('another month is named in the line and read by week in the list', async () => {
    route.search = { month: '2027-03-01', view: 'list' }
    leaves = [...STAFF_LEAVE, { ...STAFF_LEAVE.find((l) => l.status === 'approved')!, leaveId: relatedId(STAFF_LEAVE[0]!.leaveId, '1eaf0100'), startDate: '2027-03-09', endDate: '2027-03-10' }]
    open('Principal')
    expect(people(await section('Week of Mar 8'))).toHaveLength(1)
    expect(screen.getByText('3 waiting · 3 away today · 1 in March')).toBeInTheDocument()
  })

  it('a request that waits opens on the page, and any other row the person’s own leave', async () => {
    open('Principal')
    const asks = within(await section(/^Waiting for you/)).getAllByRole('link')[0]!
    const { leaveId } = STAFF_LEAVE.find((l) => l.staffName === 'Angelina Turner')!
    expect(asks).toHaveAttribute('href', `/people/leave?req=${leaveId}`)
    await userEvent.click(asks)
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/leave', search: { req: leaveId } })
    const away = within(screen.getByRole('region', { name: 'Away today' })).getAllByRole('link')[0]!
    expect(away).toHaveAttribute('href', `/people/staff/${STAFF_LEAVE.find((l) => l.staffName === 'Ryan Doyle')!.staffId}?tab=leave`)
    await userEvent.click(away)
    expect(route.navigate).toHaveBeenLastCalledWith(expect.objectContaining({ to: '/staff/$staffId', search: { tab: 'leave' } }))
  })

  it('the month marks who is away, who is asking, and the closed days', async () => {
    open('Principal')
    await section('Away today')
    expect(cell('Wednesday, Feb 10')).toBe('10RyanAllisonJasmine')
    expect(cell('Friday, Feb 12')).toBe('12RyanAngelina · asks')
    expect(cell('Monday, Feb 15')).toBe('15Presidents’ Day · closed')
    expect(cell('Saturday, Feb 13')).toBe('13Closed')
    expect(cell('Thursday, Feb 18')).toBe('18Richard · asksClaire · asks')
  })

  it('a school open all week is not told its weekends are closed', async () => {
    const get = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, p?: Record<string, string>) =>
      url === `/schools/${SCHOOL}/configuration` ? { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5, 6] } : get(url, p))
    open('Principal')
    expect(await screen.findByText(/Holidays are closed\./)).toHaveTextContent('Outlined names are asking and not yet decided. Holidays are closed.')
    expect(screen.queryByText(/Weekends/)).toBeNull()
  })

  it('leaves the length out, and says so, when the holidays can’t be read', async () => {
    calendarFails = true
    open('Principal')
    expect(people(await section(/^Waiting for you/))[0]).toBe('Angelina TurnerPersonal · Feb 12 to 16Asked 2 days ago')
    expect(screen.getByText(/holidays couldn't be loaded/)).toBeInTheDocument()
  })
})

describe('the month’s controls', () => {
  it('goes back, forward and to today', async () => {
    const user = userEvent.setup()
    open('Principal')
    await user.click(await screen.findByRole('button', { name: 'March' }))
    expect(search()).toEqual({ month: '2027-03-01' })
    await user.click(screen.getByRole('button', { name: 'January' }))
    expect(search()).toEqual({ month: '2027-01-31' })
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(search()).toEqual({ month: undefined })
  })

  it('coming back to this month leaves it out of the address', async () => {
    route.search = { month: '2027-03-01' }
    open('Principal')
    await userEvent.click(await screen.findByRole('button', { name: 'February' }))
    expect(search()).toEqual({ month: undefined })
    // Another month never changes who waits or who is away today.
    expect(screen.getByText('3 waiting · 3 away today · 0 in March')).toBeInTheDocument()
  })

  it('reads an old month on its own, never one range over 400 days', async () => {
    route.search = { month: '2025-09-15' }
    open('Principal')
    await section(/^Waiting for you/)
    const reads = api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/leave`).map(([, p]) => p)
    expect(reads).toHaveLength(2)
    expect(reads).toContainEqual({ from: '2025-09-01', to: '2025-09-30' })
  })

  it('shows the same month as a list', async () => {
    route.search = { view: 'list' }
    open('Principal')
    expect(people(await section('This week'))).toHaveLength(4)
    expect(people(await section('Next week'))[1]).toBe('Richard BrennanFeb 17 to 18 · AnnualWaiting')
    expect(people(await section('Later in February'))).toHaveLength(2)
    expect(screen.queryByRole('grid')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Month' }))
    expect(search()).toEqual({ view: undefined })
  })

  it('narrows the month to one department, never what waits', async () => {
    const angelina = SAMPLE.staff.map(staffDto).find((p) => p.firstName === 'Angelina' && p.lastSurname === 'Turner')!
    route.search = { dept: angelina.departmentId }
    open('Principal')
    expect(people(await section(/^Waiting for you/))).toHaveLength(3)
    await waitFor(() => expect(screen.getByRole('button', { name: angelina.departmentName! })).toBeInTheDocument())
    expect(cell('Friday, Feb 12')).toContain('Angelina · asks')
    const shown = new Set(SAMPLE.staff.map(staffDto).filter((p) => p.departmentId === angelina.departmentId).map((p) => p.firstName))
    for (const name of ['Ryan', 'Allison', 'Jasmine']) expect(cell('Wednesday, Feb 10')!.includes(name)).toBe(shown.has(name))
  })

  it('the pill opens a menu of departments that the keyboard can walk', async () => {
    const user = userEvent.setup()
    open('Principal')
    const pill = await screen.findByRole('button', { name: 'Everyone' })
    await user.click(pill)
    const menu = screen.getByRole('menu', { name: 'Whose leave to show' })
    const items = within(menu).getAllByRole('menuitemradio')
    expect(items[0]).toHaveAttribute('aria-checked', 'true')
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(search()).toEqual({ dept: expect.any(String) })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(pill).toHaveFocus()
    await user.click(pill)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('states', () => {
  it('empty: one line and the month, with nothing to turn', async () => {
    leaves = []
    open('Principal')
    expect(await screen.findByText('No leave waiting for you, and no one is away in February.')).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: 'February 2027' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'March' })).toBeNull()
    expect(screen.getByText('February 2027')).toBeInTheDocument()
  })

  it('nothing waiting while people are away keeps the page, and says so', async () => {
    leaves = STAFF_LEAVE.filter((l) => l.status === 'approved')
    open('Principal')
    expect(await section(/^Waiting for you ?0/)).toHaveTextContent('Nothing is waiting for you')
    expect(await section('Away today')).toBeInTheDocument()
    expect(screen.getByText('3 away today · 6 this month')).toBeInTheDocument()
  })

  it('error: says what didn’t load and tries again; recording steps down', async () => {
    const read = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, p: Record<string, string>) => {
      if (url.endsWith('/leave')) throw Object.assign(new Error('no'), { status: 500 })
      return read(url, p)
    })
    open('Principal')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load leave")
    expect(screen.queryByText(/waiting/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Record leave' })).not.toHaveClass('filled')
    expect(getDockPlace()?.asks).toBe(true)
    api.apiGet.mockImplementation(read)
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await section(/^Waiting for you/)).toBeInTheDocument()
  })

  it('loading: no count is guessed', () => {
    api.apiGet.mockImplementation(() => new Promise(() => undefined))
    const { container } = open('Principal')
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByText(/waiting|away today/)).toBeNull()
  })

  it('offline: says when it was read and that leave cannot be changed, and Record leave is off', async () => {
    net.online = false
    open('Principal')
    await section(/^Waiting for you/)
    expect(screen.getByText(/^No internet · as of .* · leave can’t be changed until you’re back$/)).toBeInTheDocument()
    expect(screen.queryByText(/save on this phone/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Record leave' }))
    expect(route.navigate).toHaveBeenCalled()
  })

  it('more than ten waiting: the ten oldest, the rest one tap away, and days that count people', async () => {
    const first = STAFF_LEAVE.find((l) => l.status === 'pending')!
    const away = STAFF_LEAVE.find((l) => l.status === 'approved' && l.startDate <= TODAY && l.endDate >= TODAY)!
    const more = (from: LeaveRequestResponseDto, count: number, name: string, id: string) =>
      Array.from({ length: count }, (_, i) => ({ ...from, leaveId: relatedId(from.leaveId, `${id}${String(i).padStart(2, '0')}`), staffId: relatedId(from.staffId, `${id}${String(i).padStart(2, '0')}`), staffName: `${name} ${i}`, createdAt: '2027-02-10T15:00:00.000Z' }))
    leaves = [...STAFF_LEAVE, ...more(first, 11, 'Asker', '1eaf00'), ...more(away, 4, 'Away', '1eaf02')]
    open('Principal')
    const waiting = await section(/^Waiting for you ?14/)
    expect(people(waiting)).toHaveLength(10)
    expect(people(waiting)[0]).toContain('Angelina Turner')
    expect(screen.getByText('14 waiting · 7 away today')).toBeInTheDocument()
    expect(people(screen.getByRole('region', { name: 'Away today' }))).toHaveLength(3)
    expect(cell('Friday, Feb 12')).toMatch(/^12\d away12 asking$/)
    expect(screen.getByText(/^Counts are staff away and still asking that day/)).toBeInTheDocument()
    await userEvent.click(within(waiting).getByRole('button', { name: '4 more' }))
    expect(people(waiting)).toHaveLength(14)
    expect(within(waiting).getAllByRole('link')[10]).toHaveFocus()
    expect(within(waiting).queryByRole('button')).toBeNull()
  })
})

describe('on a phone and an iPad', () => {
  it('a phone reads the month by week, and records from the dock', async () => {
    setPhone()
    open('Principal')
    expect(people(await section(/^Waiting for you/))).toHaveLength(3)
    expect(people(await section('This week'))[0]).toBe('Ryan DoyleFeb 10 to 12 · Training')
    expect(screen.queryByRole('grid')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Record leave' })).toBeNull()
    getDockPlace()!.jobs!['Record leave']!.onPress()
    expect(search()).toMatchObject({ rec: true })
  })

  it('a phone turns the month, comes back to today and narrows to a department', async () => {
    setPhone()
    route.search = { month: '2027-03-01' }
    open('Principal')
    await userEvent.click(await screen.findByRole('button', { name: 'April' }))
    expect(search()).toEqual({ month: '2027-04-01' })
    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(search()).toEqual({ month: undefined })
    expect(await screen.findByRole('button', { name: 'Everyone' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Month or list' })).toBeNull()
  })

  it('an iPad records from the dock, beside the month', async () => {
    setTablet()
    open('Principal')
    await section('Away today')
    expect(screen.getByRole('grid', { name: 'February 2027' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record leave' })).toBeNull()
    expect(getDockPlace()).toMatchObject({ shape: 'list', kind: 'Leave' })
  })

  it('an iPad that could not read leave keeps Record leave in the header, not the dock', async () => {
    setTablet()
    const read = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, p: Record<string, string>) => {
      if (url.endsWith('/leave')) throw Object.assign(new Error('no'), { status: 500 })
      return read(url, p)
    })
    open('Principal')
    await screen.findByRole('alert')
    expect(screen.getByRole('button', { name: 'Record leave' })).not.toHaveClass('filled')
    expect(getDockPlace()?.jobs).toEqual({})
  })
})
