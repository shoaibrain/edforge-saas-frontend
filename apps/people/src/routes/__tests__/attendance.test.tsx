/**
 * People › Attendance: on a tablet or desktop the address is the day list
 * (S2-16): one row per person once the day is saved, and "No register saved
 * today" until then; marking opens `?mode=mark`. In the register a save names
 * the version of the day it was read at, and a stale save (someone else saved
 * the day since) says so plainly and reads the day again.
 */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop } from '../../../../../test-utils/phone'

const SCHOOL = 'school-hill'
const TODAY = '2026-11-27'
const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
// These cover the pages the school sees where the v2 frame is off.
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeature: () => false }))
vi.mock('../../lib/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useRouter: () => ({ buildLocation: (to: { to: string }) => ({ publicHref: to.to }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => true, useIsSchoolLead: () => true, usePermission: () => true }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSchoolToday: () => TODAY,
  useSchoolDate: () => ({ today: TODAY, calendar: 'gregorian', format: (v: string) => v, formatRange: (a: string, b: string) => `${a}–${b}`, parts: () => null, rangeParts: () => null }),
}))
vi.mock('sonner', () => ({ toast }))

import AttendancePage from '../attendance'

const person = (id: string) => ({
  staffId: id, staffUniqueId: id, firstName: id, lastSurname: 'Rai', email: `${id}@x.np`, phone: '9851000000', birthDate: '1990-01-01',
  role: 'teacher', employmentType: 'full_time', employmentStatus: 'active', accessStatus: 'active', primarySchoolId: SCHOOL, hireDate: '2020-01-01',
})

let savedDays: Array<Record<string, unknown>> = []
const attendanceReads = () => api.apiGet.mock.calls.filter(([u]) => u === `/schools/${SCHOOL}/staff-attendance`).length

function renderUi() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><AttendancePage /></QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  route.search = {}
  savedDays = [{ schoolId: SCHOOL, date: TODAY, entries: [{ staffId: 'anita', status: 'present' }], markedBy: 'u1', markedByName: 'Gita', markedAt: `${TODAY}T03:00:00Z`, version: 3 }]
  api.apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff') return { items: [person('anita')], hasMore: false }
    if (url === `/schools/${SCHOOL}/configuration`) return { schoolId: SCHOOL, schoolDays: [0, 1, 2, 3, 4, 5], features: { staffAttendance: true } }
    if (url === `/schools/${SCHOOL}/staff-attendance`) return { enabled: true, days: savedDays }
    if (url === `/schools/${SCHOOL}/leave`) return { items: [], truncated: false }
    return { items: [] }
  })
})

const saveButton = () => screen.findByRole('button', { name: `Save ${TODAY}` })

describe('People › Attendance day list, tablet and desktop (S2-16)', () => {
  afterEach(() => resetViewport())

  it.each([['tablet', 820], ['desktop', 1280]])('on a %s lists each person once the day is saved, with no register controls', async (_name, width) => {
    setDesktop({ width })
    renderUi()
    expect(await screen.findByRole('heading', { level: 1, name: 'Staff attendance' })).toBeInTheDocument()
    expect(await screen.findByText('anita Rai')).toBeInTheDocument()
    expect(screen.getByText(/Today · 1 of 1 in/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: `Save ${TODAY}` })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).not.toBeInTheDocument()
  })

  it('says no register is saved today, and Take attendance opens the register', async () => {
    const user = userEvent.setup()
    savedDays = []
    renderUi()
    expect(await screen.findByText('No register saved today')).toBeInTheDocument()
    expect(screen.queryByText('anita Rai')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Take attendance' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/attendance', search: { mode: 'mark' } })
  })

  it('names the day when an earlier day has no register', async () => {
    savedDays = []
    route.search = { date: '2026-11-26' }
    renderUi()
    expect(await screen.findByText('No register saved for 2026-11-26')).toBeInTheDocument()
  })
})

describe('People › Attendance', () => {
  beforeEach(() => {
    route.search = { mode: 'mark' }
  })

  it('saves a day with the version it was read at', async () => {
    const user = userEvent.setup()
    api.apiPut.mockResolvedValue({ ...savedDays[0], version: 4 })
    renderUi()
    await screen.findByText(/Marked by Gita/)
    await user.click(await saveButton())
    await waitFor(() => expect(api.apiPut).toHaveBeenCalledWith(`/schools/${SCHOOL}/staff-attendance/${TODAY}`, { entries: [expect.objectContaining({ staffId: 'anita', status: 'present' })], expectedVersion: 3 }))
  })

  it('keeps Save in the shared sticky save bar, which says when the day is unsaved (S13-17)', async () => {
    const user = userEvent.setup()
    renderUi()
    await screen.findByText(/Marked by Gita/)
    const save = await saveButton()
    const bar = save.closest('[data-save-bar]')
    expect(bar).not.toBeNull()
    expect(bar?.className).toContain('ef-glass')
    expect(document.querySelector('.fixed.inset-x-0.bottom-0')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Mark everyone else present' }))
    expect(within(bar as HTMLElement).getByRole('status')).toHaveTextContent('Changes not saved yet')
  })

  it('asks before another day drops marks not saved yet, and stays when told to keep editing (F-33)', async () => {
    const user = userEvent.setup()
    renderUi()
    await screen.findByText(/Marked by Gita/)
    // Nothing changed: the previous day opens at once.
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(route.navigate).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Mark everyone else present' }))
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(await screen.findByText(`Discard the marks for ${TODAY}?`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(route.navigate).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    await waitFor(() => expect(route.navigate).toHaveBeenCalledTimes(2))
  })

  it('says the staff are loading, then which search found nobody (F-34)', async () => {
    let answer: (v: unknown) => void = () => {}
    const staff = new Promise((resolve) => { answer = resolve })
    const read = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation((url: string) => (url === '/staff' ? staff : read(url)))
    route.search = { mode: 'mark', q: 'zz' }
    renderUi()
    const register = await screen.findByRole('list', { name: 'Staff register' })
    expect(within(register).getByRole('status')).toHaveTextContent('Loading staff…')
    answer({ items: [person('anita')], hasMore: false })
    expect(await within(register).findByText('No one on staff matches “zz”')).toBeInTheDocument()
    expect(screen.queryByText('No leave matches.')).not.toBeInTheDocument()
  })

  it.each([
    ['the saved days', `/schools/${SCHOOL}/staff-attendance`],
    ['the leave', `/schools/${SCHOOL}/leave`],
  ])('does not offer a save when %s did not load, and says so', async (_what, failing) => {
    const read = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation((url: string) => (url === failing ? Promise.reject(new Error('down')) : read(url)))
    renderUi()
    expect(await screen.findByRole('alert')).toHaveTextContent("This day's register couldn't be loaded.")
    expect(await saveButton()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mark everyone else present' })).toBeDisabled()
    expect(screen.queryByText('anita Rai')).not.toBeInTheDocument()
    expect(screen.queryByText('No register saved today')).not.toBeInTheDocument()
  })

  it('saves a day never saved as version 0, so one saved meanwhile is refused', async () => {
    const user = userEvent.setup()
    savedDays = []
    api.apiPut.mockResolvedValue({})
    renderUi()
    await screen.findByText('anita Rai')
    await user.click(await saveButton())
    await waitFor(() => expect(api.apiPut).toHaveBeenCalledTimes(1))
    expect(api.apiPut.mock.calls[0][1]).toHaveProperty('expectedVersion', 0)
  })

  it('keeps the person’s marks over the reread day after a conflict, and saves both', async () => {
    const user = userEvent.setup()
    const read = api.apiGet.getMockImplementation()!
    api.apiGet.mockImplementation(async (url: string) => (url === '/staff' ? { items: [person('anita'), person('bina')], hasMore: false } : read(url)))
    const theirs = { ...savedDays[0], version: 4, entries: [{ staffId: 'anita', status: 'present' }, { staffId: 'bina', status: 'late' }] }
    savedDays = []
    api.apiPut.mockImplementationOnce(async () => {
      savedDays = [theirs]
      throw { response: { status: 409, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT', message: 'Version conflict' } } }
    })
    api.apiPut.mockResolvedValue({ ...theirs, version: 5 })
    renderUi()
    const mine = await screen.findByRole('radiogroup', { name: /anita Rai/ })
    await user.click(within(mine).getByRole('radio', { name: 'Absent' }))
    await user.click(await saveButton())

    await screen.findByText(/Marked by Gita/)
    expect(within(screen.getByRole('radiogroup', { name: /anita Rai/ })).getByRole('radio', { name: 'Absent' })).toBeChecked()
    expect(within(screen.getByRole('radiogroup', { name: /bina Rai/ })).getByRole('radio', { name: 'Late' })).toBeChecked()
    expect(screen.getByText('Changes not saved yet')).toBeInTheDocument()
    await user.click(await saveButton())
    await waitFor(() => expect(api.apiPut).toHaveBeenCalledTimes(2))
    expect(api.apiPut.mock.calls[1][1]).toEqual({
      entries: [expect.objectContaining({ staffId: 'anita', status: 'absent' }), expect.objectContaining({ staffId: 'bina', status: 'late' })],
      expectedVersion: 4,
    })
  })

  it('says someone else saved the day and reads it again on a version conflict', async () => {
    const user = userEvent.setup()
    api.apiPut.mockRejectedValue({ response: { status: 409, data: { code: 'STAFF_ATTENDANCE_VERSION_CONFLICT', message: 'Version conflict' } } })
    renderUi()
    await screen.findByText(/Marked by Gita/)
    const before = attendanceReads()
    await user.click(await saveButton())
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Someone else saved this day after you opened it. Theirs is shown with your changes on top; check it and save again.'))
    await waitFor(() => expect(attendanceReads()).toBeGreaterThan(before))
  })
})
