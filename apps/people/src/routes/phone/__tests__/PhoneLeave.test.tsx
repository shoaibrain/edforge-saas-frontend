/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import type * as DateUtils from '@edforge/date-utils'
import LeavePage from '../../leave'
import { leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  leave: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  cancel: vi.fn(),
  create: vi.fn(),
  admin: true,
}))

vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => (path ? `blob:${path}` : null),
}))
vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => true, useIsTenantAdmin: () => h.admin, usePermission: (action: string) => action === 'view' || h.admin }))
vi.mock('@edforge/date-utils', async () => {
  const real = await vi.importActual<typeof DateUtils>('@edforge/date-utils')
  return { ...real, useSchoolDate: () => ({ ...real.useSchoolDate(), today: '2026-12-01', calendar: 'gregorian' }) }
})
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/usePeopleData', async () => ({
  ...(await vi.importActual<object>('../../../hooks/usePeopleData')),
  usePeopleRoster: () => (globalThis as { __roster?: unknown }).__roster,
  useSchoolDays: () => [0, 1, 2, 3, 4, 5],
  useSchoolLeave: (...a: unknown[]) => h.leave(...a),
}))
vi.mock('../../../hooks/useStaff', async () => ({
  ...(await vi.importActual<object>('../../../hooks/useStaff')),
  useApproveLeave: () => ({ mutateAsync: h.approve }),
  useRejectLeave: () => ({ mutateAsync: h.reject }),
  useCancelLeave: () => ({ mutateAsync: h.cancel }),
  useCreateLeaveRequest: () => ({ mutateAsync: h.create }),
}))
vi.mock('../../../hooks', async () => ({ ...(await vi.importActual<object>('../../../hooks')), useStaffLeaveRequests: () => ({ data: [] }) }))

const people = [staff({ staffId: 'dipesh', firstName: 'Dipesh', lastSurname: 'Maharjan' }), staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung' })]
const waiting = leave({ leaveId: 'w1', staffId: 'dipesh', staffName: 'Dipesh Maharjan', leaveType: 'personal', status: 'pending', startDate: '2026-12-06', endDate: '2026-12-07', reason: 'Family wedding' })
const away = leave({ leaveId: 'a1', staffId: 'anita', staffName: 'Anita Gurung' })

describe('Leave on a phone (P5, P6)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    h.search = {}
    h.admin = true
    setPhone()
    ;(globalThis as { __roster?: unknown }).__roster = roster(people, [waiting, away])
    h.leave.mockReturnValue({ isSuccess: true, isError: false, data: { items: [waiting, away], truncated: false }, refetch: vi.fn() })
    h.approve.mockResolvedValue({})
    h.reject.mockResolvedValue({})
    h.create.mockResolvedValue({ leaveId: 'new-1', staffName: 'Anita Gurung' })
  })

  it('lists the month’s requests, waiting first, each with its state; keeps the dock; no day strip or table', () => {
    render(<LeavePage />)
    expect(screen.getByPlaceholderText('Search leave')).toBeInTheDocument()
    const rows = screen.getAllByRole('button', { name: /Dipesh Maharjan|Anita Gurung/ })
    expect(rows.map((r) => r.textContent?.match(/Dipesh Maharjan|Anita Gurung/)?.[0])).toEqual(['Dipesh Maharjan', 'Anita Gurung'])
    expect(rows[0]!.querySelector('[data-initials="DM"]')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('button', { name: /Waiting · 1/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Days of the month' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', hideTabBar: false })
    expect(h.leave).toHaveBeenCalledTimes(2)
  })

  it('is a People place, so the dock stays; recording leave is a task that hides it (#759)', () => {
    const { unmount } = render(<LeavePage />)
    expect(getPhoneChrome()?.hideTabBar).toBe(false)
    unmount()
    h.search = { rec: true }
    render(<LeavePage />)
    expect(getPhoneChrome()?.hideTabBar).toBe(true)
  })

  it('filters by When and Type in one sheet, counting the rows it then shows: OR within, AND across', async () => {
    const user = userEvent.setup()
    render(<LeavePage />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'When' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Away today', 'Coming up'])
    expect(within(within(sheet).getByRole('group', { name: 'Type' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Sick', 'Personal'])
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Away today' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Coming up' }))
    expect(within(sheet).getByRole('button', { name: 'Show 2 results' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('checkbox', { name: 'Sick' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Show 1 result' }))
    expect(h.navigate.mock.calls.at(-1)?.[0].search(h.search)).toMatchObject({ filters: 'when:away,coming;type:sick', f: undefined, type: undefined })
  })

  it('opens an Away now link as the Away today chip, and says when nothing matches', async () => {
    h.search = { f: 'away' }
    const first = render(<LeavePage />)
    expect(screen.getByRole('button', { name: /Anita Gurung/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Dipesh Maharjan/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Away today' })).toBeInTheDocument()
    first.unmount()
    h.search = { q: 'zzz' }
    const user = userEvent.setup()
    render(<LeavePage />)
    expect(screen.getByText('No leave match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(h.navigate.mock.calls.at(-1)?.[0].search(h.search)).toMatchObject({ q: undefined, filters: undefined })
  })

  it('keeps a job link’s narrowing as a Role chip', async () => {
    // Neutral names only.
    const team = [staff({ staffId: 's1', firstName: 'Staff', lastSurname: '01' }), staff({ staffId: 's2', firstName: 'Staff', lastSurname: '02', role: 'admin_staff' })]
    const teacherLeave = leave({ leaveId: 'l1', staffId: 's1', staffName: 'Staff 01' })
    const officeLeave = leave({ leaveId: 'l2', staffId: 's2', staffName: 'Staff 02', status: 'pending', startDate: '2026-12-06', endDate: '2026-12-06' })
    ;(globalThis as { __roster?: unknown }).__roster = roster(team, [teacherLeave, officeLeave])
    h.leave.mockReturnValue({ isSuccess: true, isError: false, data: { items: [teacherLeave, officeLeave], truncated: false }, refetch: vi.fn() })
    h.search = { job: 'teacher' }
    const user = userEvent.setup()
    render(<LeavePage />)
    expect(screen.getByRole('button', { name: /Staff 01/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Staff 02/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove filter Teachers' }))
    expect(h.navigate.mock.calls.at(-1)?.[0].search(h.search)).toMatchObject({ filters: undefined, job: undefined })
  })

  it('keeps a job link as a Role chip in a month where that role asked for nothing, with Type in the sheet (#777 QA 14)', async () => {
    const team = [staff({ staffId: 's1', firstName: 'Staff', lastSurname: '01' }), staff({ staffId: 's2', firstName: 'Staff', lastSurname: '02', role: 'admin_staff' })]
    const officeLeave = leave({ leaveId: 'l2', staffId: 's2', staffName: 'Staff 02' })
    ;(globalThis as { __roster?: unknown }).__roster = roster(team, [officeLeave])
    h.leave.mockReturnValue({ isSuccess: true, isError: false, data: { items: [officeLeave], truncated: false }, refetch: vi.fn() })
    h.search = { job: 'teacher' }
    const user = userEvent.setup()
    render(<LeavePage />)
    expect(screen.getByRole('button', { name: 'Remove filter Teachers' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Staff 02/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    for (const name of ['When', 'Type', 'Role']) expect(within(sheet).getByRole('group', { name })).toBeInTheDocument()
    expect(within(within(sheet).getByRole('group', { name: 'Role' })).getAllByRole('checkbox').map((c) => [c.textContent, c.getAttribute('aria-checked')])).toEqual([
      ['Teachers', 'true'],
      ['Office', 'false'],
    ])
    expect(within(sheet).getByRole('button', { name: 'Show 0 results' })).toBeInTheDocument()
  })

  it('approves from the decision sheet', async () => {
    const user = userEvent.setup()
    h.search = { sel: 'w1' }
    render(<LeavePage />)
    const sheet = await screen.findByRole('dialog', { name: 'Dipesh Maharjan' })
    expect(within(sheet).getByText('Family wedding')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Approve leave' }))
    expect(h.approve).toHaveBeenCalledWith({ staffId: 'dipesh', leaveId: 'w1', data: {} })
  })

  it('shows the person’s own photo, in its 96px copy, on their row and in the decision sheet (A-1, FS-10)', async () => {
    ;(globalThis as { __roster?: unknown }).__roster = roster([{ ...people[0], photoUrl: '/staff/dipesh/photo?v=3' }, people[1]], [waiting, away])
    h.search = { sel: 'w1' }
    render(<LeavePage />)
    await screen.findByRole('dialog', { name: 'Dipesh Maharjan' })
    expect(Array.from(document.querySelectorAll('img')).filter((img) => img.getAttribute('src') === 'blob:/staff/dipesh/photo?v=3&size=96')).toHaveLength(2)
  })

  it('turns down only with a reason', async () => {
    const user = userEvent.setup()
    h.search = { sel: 'w1' }
    render(<LeavePage />)
    const sheet = await screen.findByRole('dialog', { name: 'Dipesh Maharjan' })
    await user.click(within(sheet).getByRole('button', { name: 'Turn down' }))
    const confirm = await screen.findByRole('dialog', { name: "Turn down Dipesh's leave?" })
    expect(within(confirm).getByRole('button', { name: 'Turn down' })).toBeDisabled()
    await user.type(within(confirm).getByLabelText(/Why it's turned down/), 'Exam week')
    await user.click(within(confirm).getByRole('button', { name: 'Turn down' }))
    expect(h.reject).toHaveBeenCalledWith({ staffId: 'dipesh', leaveId: 'w1', data: { rejectionReason: 'Exam week' } })
  })

  it('records a morning off: a half_day_am create, then the approval', async () => {
    const user = userEvent.setup()
    h.search = { rec: true, who: 'anita' }
    render(<LeavePage />)
    await user.click(screen.getByRole('button', { name: 'Morning' }))
    await user.click(screen.getByRole('button', { name: /Record .* of leave/ }))
    expect(h.create).toHaveBeenCalledWith({ staffId: 'anita', data: expect.objectContaining({ durationType: 'half_day_am', startDate: '2026-12-01', endDate: '2026-12-01' }) })
    expect(h.approve).toHaveBeenCalledWith(expect.objectContaining({ staffId: 'anita', leaveId: 'new-1' }))
  })

  it('puts Record at the top bar\'s end for an admin, filled, and leaves it out of the list (kit `.pact`)', () => {
    const { unmount } = render(<LeavePage />)
    const [record] = getPageActions()?.actions ?? []
    expect(record).toMatchObject({ label: 'Record leave', short: 'Record', kind: 'filled' })
    record.onPress?.()
    expect(h.navigate.mock.calls.at(-1)![0].search({})).toMatchObject({ rec: true })
    expect(screen.queryByRole('button', { name: 'Record leave' })).not.toBeInTheDocument()
    unmount()
    h.admin = false
    render(<LeavePage />)
    expect(getPageActions()).toBeNull()
  })

  it('keeps Record leave for admins only', () => {
    h.admin = false
    h.search = { rec: true }
    render(<LeavePage />)
    expect(screen.getByText('Only the principal or an organization admin can record leave.')).toBeInTheDocument()
  })

  it('shows 25 requests, then Show 25 more, with the page in the URL (S8-08)', async () => {
    const user = userEvent.setup()
    const crowd = Array.from({ length: 30 }, (_, i) => leave({ leaveId: `r${i}`, staffId: 'dipesh', staffName: `Asker ${String(i).padStart(2, '0')}`, status: 'pending', startDate: '2026-12-06', endDate: '2026-12-06' }))
    h.leave.mockReturnValue({ isSuccess: true, isError: false, data: { items: crowd, truncated: false }, refetch: vi.fn() })
    const { unmount } = render(<LeavePage />)
    expect(screen.getAllByRole('button', { name: /^Asker / })).toHaveLength(25)
    expect(screen.getByText('25 of 30')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show 5 more' }))
    expect(h.navigate.mock.calls.at(-1)![0].search({})).toMatchObject({ page: 2 })
    unmount()
    h.search = { page: 2 }
    render(<LeavePage />)
    expect(screen.getAllByRole('button', { name: /^Asker / })).toHaveLength(30)
  })
})

