/**
 * Periods and bells (/academics/setup/periods, PD-01/PD-02), mocked at the
 * service boundary with a PABSON school's sets: grouped by set with "Upper P3"
 * naming, clock order, school hours from the sets, possible overlaps in words,
 * days only where a bell schedule names them and never grades, phones at 390
 * and 360, Nepali labels, no way back to the deleted old planner (S5-10),
 * and only `scheduling:edit` opens it. Opened from the phone account sheet, its back
 * reads "Account" (#760).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { startAccountTrip } from '@edforge/config/account-sheet'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { BELL_ACADEMIC, BELL_EXAM, CLASS_PERIODS, FRI, UPPER } from './fixtures'

const perms = vi.hoisted(() => ({ edit: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => (resource === 'scheduling' && action === 'edit' ? perms.edit : false),
}))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }) }))

const svc = vi.hoisted(() => ({ getClassPeriods: vi.fn(), getBellSchedules: vi.fn() }))
vi.mock('@/services/class-period.service', () => ({ getClassPeriods: svc.getClassPeriods }))
vi.mock('@/services/bell-schedule.service', () => ({ getBellSchedules: svc.getBellSchedules }))

import PeriodsAndBellsPage from '../index'

function serve({ periods = CLASS_PERIODS as unknown[], bells = [BELL_EXAM, BELL_ACADEMIC] as unknown[], periodsFail = false } = {}) {
  svc.getClassPeriods.mockImplementation(() => (periodsFail ? Promise.reject(new Error('down')) : Promise.resolve({ items: periods, hasMore: false })))
  svc.getBellSchedules.mockResolvedValue({ items: bells, hasMore: false })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <PeriodsAndBellsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  perms.edit = true
  nav.search = {}
  serve()
  setDesktop({ width: 1440, height: 900 })
})

afterEach(async () => {
  resetViewport()
  sessionStorage.clear()
  delete (globalThis as Record<string, unknown>).__edforgeAccountSheet
  await initI18n().changeLanguage('en')
})

const setButton = (name: string) => within(screen.getByRole('list', { name: 'Period sets' })).getByRole('button', { name: new RegExp(`^${name}`) })

describe('permission', () => {
  it('refuses people who cannot change the schedule, and reads nothing', () => {
    perms.edit = false
    renderPage()
    expect(screen.getByText(/can't change this school's periods/)).toBeInTheDocument()
    expect(svc.getClassPeriods).not.toHaveBeenCalled()
    expect(svc.getBellSchedules).not.toHaveBeenCalled()
  })
})

describe('desktop (N5)', () => {
  it('derives school hours from the sets and counts them', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Periods and bells' })).toBeInTheDocument()
    expect(screen.getByText('School hours 9:45 to 4:00, taken from the sets · 6 period sets')).toBeInTheDocument()
  })

  it('lists the sets in order, with a group for periods with no set', async () => {
    renderPage()
    const list = await screen.findByRole('list', { name: 'Period sets' })
    const names = within(list).getAllByRole('button').map((b) => b.textContent)
    const order = ['Lower', 'Upper', 'Fri', 'No set', 'Regular daybell schedule', 'Exam daybell schedule']
    expect(names).toHaveLength(order.length)
    names.forEach((name, i) => expect(name!.startsWith(order[i])).toBe(true))
    expect(setButton('Lower')).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows the chosen set as a table in clock order, classes named with their set', async () => {
    nav.search = { set: 'set:Upper' }
    renderPage()
    const table = await screen.findByRole('table', { name: 'Upper periods' })
    const rows = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').slice(0, 5).map((c) => c.textContent))
    expect(rows.map((r) => r[0])).toEqual(['Upper P1', 'Upper P2', 'Recess', 'Upper P3', 'Upper P4', 'Lunch', 'Upper P5', 'Upper P6', 'Upper P7'])
    expect(rows[3]).toEqual(['Upper P3', '11:45', '12:30', '45 min', 'Class'])
    expect(rows[2]).toEqual(['Recess', '11:30', '11:45', '15 min', 'Break'])
    expect(screen.getByRole('img', { name: 'Upper: 10:00 to 4:00. Periods solid, breaks hatched.' })).toBeInTheDocument()
  })

  it('names a class by the name the school saved, not its place (#976 QA P2)', async () => {
    nav.search = { set: 'set:' }
    renderPage()
    const table = await screen.findByRole('table', { name: 'No set periods' })
    expect(within(table).getByText('Club hour')).toBeInTheDocument()
    expect(within(table).queryByText('Period 1')).not.toBeInTheDocument()
    expect(within(table).getByText('Assembly')).toBeInTheDocument()
  })

  it('shows a new period by its saved name, and "Period N" only for a bare or missing name', async () => {
    const [p1, p2] = FRI
    serve({ periods: [{ ...p1, classPeriodName: '' }, { ...p2, classPeriodName: 'Computer lab' }, { ...FRI[2], classPeriodName: 'Period 8' }] })
    nav.search = { set: 'set:Fri' }
    renderPage()
    const table = await screen.findByRole('table', { name: 'Fri periods' })
    const names = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)
    expect(names).toEqual(['Fri P1', 'Computer lab', 'Period 8'])
  })

  it('shows a break by the name the school saved ("Tiffin"), and the stock name as its type', async () => {
    serve({ periods: UPPER.map((p) => (p.classPeriodName === 'Recess' ? { ...p, classPeriodName: 'Tiffin' } : p)) })
    nav.search = { set: 'set:Upper' }
    renderPage()
    const table = await screen.findByRole('table', { name: 'Upper periods' })
    const names = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)
    expect(names[2]).toBe('Tiffin')
    expect(names[5]).toBe('Lunch')
  })

  it('picks a set through the URL', async () => {
    renderPage()
    await screen.findByRole('list', { name: 'Period sets' })
    fireEvent.click(setButton('Upper'))
    expect(nav.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/academics/setup/periods', search: { set: 'set:Upper' }, replace: true }))
  })

  it('shows days only where a bell schedule names them, and never grades', async () => {
    renderPage()
    await screen.findByRole('list', { name: 'Period sets' })
    expect(setButton('Upper').textContent).toBe('Upper7 periods · 10:00 to 4:00')
    expect(setButton('Regular day').textContent).toContain('Sun to Thu · 2 periods · 10:00 to 11:45 · Default')
    expect(setButton('Exam day').textContent).not.toMatch(/Sun|Mon|Fri/)
    expect(screen.queryByText(/Grades?\b/)).not.toBeInTheDocument()
  })

  it('lists possible overlaps between sets in words, labelled as possible', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Possible overlaps' })).toBeInTheDocument()
    expect(screen.getByText('Lower P3 (11:35 to 12:15) and Upper P3 (11:45 to 12:30) share time')).toBeInTheDocument()
    expect(screen.getAllByText('Possible overlap')).toHaveLength(3)
  })

  it('says nothing about overlaps when there are none', async () => {
    serve({ periods: CLASS_PERIODS.filter((p) => p.periodSet === 'Upper') })
    renderPage()
    await screen.findByRole('list', { name: 'Period sets' })
    expect(screen.queryByText('Possible overlaps')).not.toBeInTheDocument()
  })

  it('says which part failed to load and still shows the rest', async () => {
    serve({ periodsFail: true })
    renderPage()
    expect(await screen.findByText(/Some periods couldn't be loaded/)).toBeInTheDocument()
    expect(setButton('Regular day')).toBeInTheDocument()
  })

  it('says so when the school has no periods, offering Add bell set and no old planner (S5-10)', async () => {
    serve({ periods: [], bells: [] })
    renderPage()
    expect(await screen.findByText('This school has no periods or bell schedules yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add bell set' })).toBeInTheDocument()
    expect(screen.queryByText(/old planner/i)).not.toBeInTheDocument()
  })

  it('has no old planner button or row now that it is deleted (S5-10)', async () => {
    renderPage()
    await screen.findByRole('list', { name: 'Period sets' })
    expect(screen.queryByText(/old planner/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Periods and bell schedules are still changed there.')).not.toBeInTheDocument()
  })
})

describe('phones', () => {
  it.each([390, 360])('lists each set with its periods and no table at %ipx', async (width) => {
    setPhone({ width })
    renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Upper' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const upper = screen.getByRole('region', { name: 'Upper' })
    const titles = within(upper).getAllByRole('listitem').map((li) => li.textContent)
    expect(titles[3]).toBe('Upper P311:45 to 12:3045 min')
    expect(titles[2]).toBe('Recess11:30 to 11:4515 min')
    expect(screen.getByRole('region', { name: 'No set' })).toBeInTheDocument()
    expect(screen.getByText('Lower P3 (11:35 to 12:15) and Upper P3 (11:45 to 12:30) share time')).toBeInTheDocument()
  })

  it('ends the list without an old planner row (S5-10)', async () => {
    setPhone()
    renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: 'Upper' })).toBeInTheDocument()
    expect(screen.queryByText(/old planner/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Periods and bell schedules are still changed there.')).not.toBeInTheDocument()
  })

  it('goes back to Academics, or to Account when opened from the account sheet', async () => {
    setPhone()
    window.history.replaceState({ __TSR_index: 0 }, '', '/academics/setup/periods')
    const { unmount } = renderPage()
    expect(await screen.findByRole('link', { name: 'Academics' })).toHaveAttribute('href', '/academics')
    unmount()

    window.history.replaceState({ __TSR_index: 4 }, '', '/home')
    startAccountTrip({ from: '/home', to: '/academics/setup/periods', replace: true })
    window.history.replaceState({ __TSR_index: 4 }, '', '/academics/setup/periods')
    renderPage()
    expect(await screen.findByRole('link', { name: 'Account' })).toHaveAttribute('href', '/home')
  })
})

describe('Nepali', () => {
  it('uses घण्टी, टिफिन and खाजा with Devanagari digits', async () => {
    await initI18n().changeLanguage('ne')
    nav.search = { set: 'set:Upper' }
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'घण्टी र बेल' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Upper घण्टी ३')).toBeInTheDocument()
    expect(within(table).getByText('टिफिन')).toBeInTheDocument()
    expect(within(table).getByText('खाजा')).toBeInTheDocument()
    expect(within(table).getAllByText('११:४५').length).toBeGreaterThan(0)
    expect(screen.getByText(/सम्भावित टकराव$/, { selector: 'h2' })).toBeInTheDocument()
  })
})
