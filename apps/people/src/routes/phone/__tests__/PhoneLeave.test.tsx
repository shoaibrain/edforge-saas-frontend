/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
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

vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => h.search))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => true, useIsTenantAdmin: () => h.admin }))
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

  it('shows Waiting · N / Away now · N / All, rows without a day strip or table', () => {
    render(<LeavePage />)
    expect(screen.getByRole('button', { name: 'Waiting · 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Away now · 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Dipesh Maharjan/ })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Days of the month' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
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

  it('approves from the decision sheet', async () => {
    const user = userEvent.setup()
    h.search = { sel: 'w1' }
    render(<LeavePage />)
    const sheet = await screen.findByRole('dialog', { name: 'Dipesh Maharjan' })
    expect(within(sheet).getByText('Family wedding')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Approve leave' }))
    expect(h.approve).toHaveBeenCalledWith({ staffId: 'dipesh', leaveId: 'w1', data: {} })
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

  it('keeps Record leave for admins only', () => {
    h.admin = false
    h.search = { rec: true }
    render(<LeavePage />)
    expect(screen.getByText('Only an organization admin can record leave.')).toBeInTheDocument()
  })
})
