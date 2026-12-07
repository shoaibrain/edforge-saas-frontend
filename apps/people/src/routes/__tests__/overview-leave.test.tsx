/**
 * People overview and Leave board: one roster and one school-leave read feed
 * both; Needs you counts what Staff flags; a waiting request is approved
 * inline; Record leave creates then approves.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const SCHOOL = 'school-hill'
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true, useIsSchoolLead: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { Overview } from '../overview'
import LeavePage from '../leave'

const person = (id: string, over: Record<string, unknown> = {}) => ({
  staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01',
  role: 'admin_staff', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01', ...over,
})
const leave = (id: string, staffId: string, over: Record<string, unknown> = {}) => ({
  leaveId: id, staffId, staffName: `${staffId} Rai`, leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day', totalDays: 1, status: 'approved', ...over,
})

function renderUi(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  route.search = {}
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: [person('anita'), person('prakash', { accessStatus: 'none' }), person('bibhuti', { employmentStatus: 'terminated' })], hasMore: false }
    if (url === `/schools/${SCHOOL}/leave`) return { items: [leave('a', 'anita'), leave('w', 'prakash', { status: 'pending', leaveType: 'personal', startDate: '2026-12-09', endDate: '2026-12-10' })], truncated: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5] }
    if (url === '/audit/people') return { items: [] }
    return { items: [] }
  })
})

describe('People overview', () => {
  it('lists what needs the operator, worst first, linked to the list it counts', async () => {
    renderUi(<Overview />)
    const needs = await screen.findByRole('region', { name: 'Needs you' })
    await waitFor(() => expect(within(needs).getAllByRole('listitem')).toHaveLength(3))
    const items = within(needs).getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toContain('1 leave request is waiting')
    expect(items[1]).toContain('bibhuti Rai left but can still sign in')
    expect(items[2]).toContain('prakash Rai has no login')
    expect(within(screen.getByRole('region', { name: 'Away today' })).getByText('anita Rai')).toBeInTheDocument()
  })

  it('has no Staff attendance link while the school has staff attendance off (S2-16)', async () => {
    renderUi(<Overview />)
    const away = await screen.findByRole('region', { name: 'Away today' })
    await within(away).findByText('anita Rai')
    expect(within(away).queryByRole('link', { name: 'Staff attendance' })).not.toBeInTheDocument()
  })

  it('opens the staff attendance day list from Away today when the school has it on (S2-16)', async () => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string) => (url === `/schools/${SCHOOL}/configuration` ? { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: true } } : base(url)))
    renderUi(<Overview />)
    const away = await screen.findByRole('region', { name: 'Away today' })
    expect(await within(away).findByRole('link', { name: 'Staff attendance' })).toHaveAttribute('href', '/attendance')
    expect(api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/configuration`)).toHaveLength(1)
  })
})

describe('when the school leave cannot be read', () => {
  beforeEach(() => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === `/schools/${SCHOOL}/leave`) throw Object.assign(new Error('Forbidden'), { status: 403 })
      return base(url, ...rest)
    })
  })

  it('says leave could not be loaded on the overview instead of "everyone is in"', async () => {
    renderUi(<Overview />)
    const away = await screen.findByRole('region', { name: 'Away today' })
    await waitFor(() => expect(within(away).getByText("Couldn't load leave.")).toBeInTheDocument())
    expect(within(away).queryByText('Everyone is in today.')).not.toBeInTheDocument()
  })

  it('shows no zero waiting and no empty-state copy on the Leave board', async () => {
    renderUi(<LeavePage />)
    await waitFor(() => expect(screen.getAllByText("Couldn't load leave.").length).toBeGreaterThan(0))
    expect(screen.queryByText('No requests are waiting.')).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing is waiting')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /waiting for you/ })).not.toBeInTheDocument()
  })
})

describe('People › Leave', () => {
  it('approves a waiting request inline', async () => {
    const user = userEvent.setup()
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    await user.click(await screen.findByRole('button', { name: "Approve prakash Rai's leave" }))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/prakash/leave/w/approve', {}))
  })

  it('records leave as one create and one approval', async () => {
    const user = userEvent.setup()
    route.search = { rec: true }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await user.click(within(form).getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'anita Rai' }))
    await user.click(within(form).getByRole('radio', { name: 'Half day' }))
    await user.click(within(form).getByRole('button', { name: 'Record and approve' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/staff/anita/leave', expect.objectContaining({ leaveType: 'sick', durationType: 'half_day_pm' })))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/staff/anita/leave/n1/approve', { approvalNotes: 'Recorded by the office' }))
  })

  it('retries a failed approval without recording the leave twice', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 })).mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    const save = within(form).getByRole('button', { name: 'Record and approve' })
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save).not.toBeDisabled())
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(2))
    expect(api.apiPatch).toHaveBeenLastCalledWith('/staff/anita/leave/n1/approve', { approvalNotes: 'Recorded by the office' })
    expect(api.apiPost).toHaveBeenCalledTimes(1)
  })

  it('records afresh when the dates change after a failed approval', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValueOnce({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' }).mockResolvedValue({ leaveId: 'n2', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 })).mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    const save = within(form).getByRole('button', { name: 'Record and approve' })
    await user.click(save)
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(save).not.toBeDisabled())
    await user.click(within(form).getByRole('radio', { name: 'Half day' }))
    await user.click(save)
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(api.apiPatch).toHaveBeenLastCalledWith('/staff/anita/leave/n2/approve', { approvalNotes: 'Recorded by the office' }))
  })

  it('browses an old month with reads of 400 days or less', async () => {
    route.search = { month: '2025-09-15' }
    renderUi(<LeavePage />)
    const reads = () => api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/leave`).map(([, p]) => p as { from: string; to: string })
    await waitFor(() => expect(reads()).toContainEqual({ from: '2025-09-01', to: '2025-09-30' }))
    expect(reads()).toContainEqual({ from: '2026-10-27', to: '2027-01-28' })
    for (const { from, to } of reads()) {
      expect((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1).toBeLessThanOrEqual(400)
    }
  })

  it('reads the current month inside the roster window once', async () => {
    renderUi(<LeavePage />)
    await screen.findByRole('button', { name: "Approve prakash Rai's leave" })
    const reads = api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/leave`)
    expect(reads).toHaveLength(1)
    expect(reads[0][1]).toEqual({ from: '2026-10-27', to: '2027-01-28' })
  })

  it('opens Record leave for the person a profile hands in', async () => {
    const user = userEvent.setup()
    route.search = { rec: true, who: 'anita' }
    api.apiPost.mockResolvedValue({ leaveId: 'n1', staffId: 'anita', staffName: 'anita Rai' })
    api.apiPatch.mockResolvedValue({})
    renderUi(<LeavePage />)
    const form = await screen.findByRole('complementary', { name: 'Record leave' })
    await waitFor(() => expect(within(form).getByRole('combobox')).toHaveValue('anita Rai'))
    await user.click(within(form).getByRole('button', { name: 'Record and approve' }))
    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/staff/anita/leave', expect.objectContaining({ leaveType: 'sick' })))
  })
})

describe('People › Leave on the list board (S8-08)', () => {
  const many = Array.from({ length: 30 }, (_, i) => leave(`p${String(i).padStart(2, '0')}`, 'anita', { status: 'pending', staffName: `Asker ${String(i).padStart(2, '0')}`, startDate: `2026-12-${String(i + 1).padStart(2, '0')}`, endDate: `2026-12-${String(i + 1).padStart(2, '0')}` }))
  const withMany = (extra: unknown[] = []) => {
    const base = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string, params?: unknown) => (url === `/schools/${SCHOOL}/leave` ? { items: [...many, ...extra], truncated: false } : base(url, params)))
  }

  it('shows 25 requests a page with the pager, and the page lives in the URL', async () => {
    withMany()
    renderUi(<LeavePage />)
    expect(await screen.findByRole('link', { name: 'Asker 00' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Asker / })).toHaveLength(25)
    expect(screen.getByText('1–25 of 30')).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(route.navigate.mock.calls.at(-1)![0].search({ q: 'x' })).toMatchObject({ page: 2, q: 'x' })
  })

  it('opens page 2 from the URL; a new filter goes back to page 1, opening a row keeps the page', async () => {
    withMany()
    route.search = { page: 2 }
    renderUi(<LeavePage />)
    const link = await screen.findByRole('link', { name: 'Asker 29' })
    expect(screen.getAllByRole('link', { name: /^Asker / })).toHaveLength(5)
    expect(link.getAttribute('href')).toContain('sel=p29')
    const user = userEvent.setup()
    await user.click(link)
    expect(route.navigate.mock.calls.at(-1)![0].search({ page: 2 })).toMatchObject({ sel: 'p29', page: 2 })
    await user.click(screen.getByRole('button', { name: /^All/ }))
    expect(route.navigate.mock.calls.at(-1)![0].search({ page: 2 }).page).toBeUndefined()
  })

  it('puts waiting requests first under All', async () => {
    route.search = { f: 'all' }
    renderUi(<LeavePage />)
    const names = (await screen.findAllByRole('link')).map((a) => a.textContent)
    expect(names[0]).toContain('prakash Rai')
    expect(names[1]).toContain('anita Rai')
  })
})

