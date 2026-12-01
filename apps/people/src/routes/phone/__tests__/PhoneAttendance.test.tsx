/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import type * as DateUtils from '@edforge/date-utils'
import AttendancePage from '../../attendance'
import { TODAY, leave, roster, staff } from './phone'

const h = vi.hoisted(() => ({ navigate: vi.fn(), config: vi.fn(), mark: vi.fn(), attendance: vi.fn(), leave: { isPending: false, isError: false, data: { items: [] as unknown[], truncated: false }, refetch: () => undefined } }))

vi.mock('@tanstack/react-router', async () => (await import('./phone')).routerMock(h.navigate, () => ({})))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useIsSchoolLead: () => true, useIsTenantAdmin: () => true }))
vi.mock('@edforge/date-utils', async () => {
  const real = await vi.importActual<typeof DateUtils>('@edforge/date-utils')
  return { ...real, useSchoolDate: () => ({ ...real.useSchoolDate(), today: '2026-12-01', calendar: 'gregorian' }) }
})
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/usePeopleData', () => ({
  usePeopleRoster: () => (globalThis as { __roster?: unknown }).__roster,
  useSchoolConfig: () => h.config(),
  useSchoolDays: () => [0, 1, 2, 3, 4, 5],
  useSchoolLeave: () => h.leave,
  useStaffAttendance: (...a: unknown[]) => h.attendance(...a),
  useMarkStaffAttendance: () => ({ mutateAsync: h.mark, isPending: false }),
}))

const people = [staff({ staffId: 'anita', firstName: 'Anita', lastSurname: 'Gurung' }), staff({ staffId: 'rajan', firstName: 'Rajan', lastSurname: 'Thapa' })]
const sick = leave({ leaveId: 'l1', staffId: 'anita' })

describe('Staff attendance on a phone (P7)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => resetViewport())
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    ;(globalThis as { __roster?: unknown }).__roster = roster(people, [sick])
    h.leave = { isPending: false, isError: false, data: { items: [sick], truncated: false }, refetch: () => undefined }
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: { staffAttendance: true } } })
    const att = { isPending: false, isError: false, data: { enabled: true, days: [] }, refetch: vi.fn() }
    h.attendance.mockReturnValue(att)
    h.mark.mockResolvedValue({})
  })

  it('starts everyone present, locks full-day leave, and saves the day', async () => {
    const user = userEvent.setup()
    render(<AttendancePage />)
    expect(screen.queryByText(/Days of the month/)).not.toBeInTheDocument()
    expect(screen.getByText('On sick leave')).toBeInTheDocument()
    const rajan = screen.getByRole('radiogroup', { name: /Rajan Thapa/ })
    expect(within(rajan).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('radiogroup', { name: /Anita Gurung/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenCalledWith({ date: TODAY, entries: [{ staffId: 'anita', status: 'on_leave' }, { staffId: 'rajan', status: 'present' }], expectedVersion: undefined })
  })

  it('asks the time only for Late, and a note for absent without leave', async () => {
    const user = userEvent.setup()
    render(<AttendancePage />)
    await user.click(within(screen.getByRole('radiogroup', { name: /Rajan Thapa/ })).getByRole('radio', { name: 'Late' }))
    const sheet = await screen.findByRole('dialog', { name: 'When did Rajan Thapa come in?' })
    await user.type(within(sheet).getByLabelText(/Came at/), '10:25')
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('Late · came at 10:25')).toBeInTheDocument()
    await user.click(within(screen.getByRole('radiogroup', { name: /Rajan Thapa/ })).getByRole('radio', { name: 'Absent' }))
    await user.click(screen.getByRole('button', { name: 'Save staff attendance' }))
    const notes = await screen.findByRole('dialog', { name: '1 person is absent without leave' })
    expect(h.mark).not.toHaveBeenCalled()
    await user.type(within(notes).getByLabelText(/Rajan Thapa/), 'Phoned in unwell')
    await user.click(within(notes).getByRole('button', { name: 'Save staff attendance' }))
    expect(h.mark).toHaveBeenCalledWith(expect.objectContaining({ entries: expect.arrayContaining([{ staffId: 'rajan', status: 'absent', note: 'Phoned in unwell' }]) }))
  })

  it('says so when the school has staff attendance off', () => {
    h.config.mockReturnValue({ isSuccess: true, data: { schoolId: 'school-1', features: {} } })
    render(<AttendancePage />)
    expect(screen.getByRole('link', { name: /Turn/ })).toBeInTheDocument()
    expect(h.attendance).toHaveBeenCalledWith('school-1', expect.any(String), expect.any(String), false)
  })
})
