/**
 * S5-06: the school week is the school configuration's `schoolDays`, saved
 * from the planner with one PATCH /schools/:id/configuration (MSW logs it),
 * never per-day calendar-date writes. After the write the configuration is
 * read again under the shared `schoolConfigurationKey`. A year still being
 * set up says the week locks once it opens; while a year is open there is no
 * Change.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { toast } from 'sonner'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { SCHOOL, TODAY, YEARS } from './fixtures'
import { servePlanner } from './planner-server'
import { schoolWeekBody } from '../SchoolWeek'

const auth = vi.hoisted(() => ({ admin: true }))

vi.mock('@edforge/abac', () => {
  const allowed = (_action: string, _resource: string) => true
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => ({}),
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: auth.admin ? 'TenantAdmin' : 'Principal' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

/** 2084 only, still being set up: no year is open, so the week can change. */
const SETTING_UP = [YEARS[1]]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolYearPlannerPage />
    </QueryClientProvider>,
  )
  return qc
}

async function openWeek() {
  const week = await screen.findByRole('region', { name: 'School week' })
  fireEvent.click(await within(week).findByRole('button', { name: 'Change' }))
  return screen.findByRole('dialog', { name: 'School week' })
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  auth.admin = true
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('schoolWeekBody', () => {
  it('sends the open days once each, Sunday = 0, in order', () => {
    expect(schoolWeekBody([5, 0, 3, 1, 3])).toEqual({ schoolDays: [0, 1, 3, 5] })
  })
})

describe('the configuration write (PATCH)', () => {
  it('saves Sunday to Thursday as one PATCH of schoolDays and reads the configuration again', async () => {
    const api = servePlanner({ years: SETTING_UP })
    const qc = renderPage()
    const sheet = await openWeek()
    expect(within(sheet).getByText('Locked once 2084 opens.')).toBeInTheDocument()
    expect(within(sheet).getByRole('checkbox', { name: 'Saturday' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({ method: 'PATCH', path: `/schools/${SCHOOL}/configuration`, body: { schoolDays: [0, 1, 2, 3, 4] } })
    expect(api.writes.some((w) => w.path.includes('calendar-dates'))).toBe(false)
    // The page's read, one before the write to see nobody changed the week, and one after.
    await waitFor(() => expect(api.reads.filter((r) => r === 'configuration')).toHaveLength(3))
    expect(qc.getQueryState(schoolConfigurationKey(SCHOOL))?.status).toBe('success')
    expect(toast.success).toHaveBeenCalledWith('School week saved.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  const conflict = () => screen.findByRole('dialog', { name: 'These settings have changed' })

  it('shows a week someone else saved meanwhile and writes only on Save mine', async () => {
    const api = servePlanner({ years: SETTING_UP })
    renderPage()
    const sheet = await openWeek()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    api.saveWeekElsewhere([1, 2, 3])
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    const ask = await conflict()
    expect(within(ask).getByText('Monday, Tuesday, Wednesday')).toBeInTheDocument()
    expect(within(ask).getByText('removes Sunday, Thursday, and Friday')).toBeInTheDocument()
    expect(within(ask).getByText('Sunday, Monday, Tuesday, Wednesday, Thursday')).toBeInTheDocument()
    expect(api.writes).toHaveLength(0)
    fireEvent.click(within(ask).getByRole('button', { name: 'Save mine' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]!.body).toEqual({ schoolDays: [0, 1, 2, 3, 4] })
  })

  it('takes the latest week on Use the latest, writing nothing', async () => {
    const api = servePlanner({ years: SETTING_UP })
    renderPage()
    const sheet = await openWeek()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    api.saveWeekElsewhere([1, 2, 3])
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    fireEvent.click(within(await conflict()).getByRole('button', { name: 'Use the latest' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'These settings have changed' })).not.toBeInTheDocument())
    expect(within(sheet).getByRole('checkbox', { name: 'Thursday' })).toHaveAttribute('aria-checked', 'false')
    expect(within(sheet).getByRole('checkbox', { name: 'Monday' })).toHaveAttribute('aria-checked', 'true')
    expect(api.writes).toHaveLength(0)
  })

  it('asks for at least one day and sends nothing', async () => {
    const api = servePlanner({ years: SETTING_UP, schoolDays: [0] })
    renderPage()
    const sheet = await openWeek()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Sunday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(await within(sheet).findByText('Pick at least one day.')).toBeInTheDocument()
    expect(api.writes).toHaveLength(0)
  })

  it('keeps the panel open and says so when the write fails', async () => {
    const api = servePlanner({ years: SETTING_UP })
    api.answer('PATCH', `/schools/${SCHOOL}/configuration`, { status: 409, body: { message: 'A year is open.' } })
    renderPage()
    const sheet = await openWeek()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Saturday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The school week wasn't saved. Try again."))
    expect(api.writes[0].body).toEqual({ schoolDays: [0, 1, 2, 3, 4, 5, 6] })
    expect(screen.getByRole('dialog', { name: 'School week' })).toBeInTheDocument()
  })

  it('opens as a sheet on the phone from the School week row', async () => {
    setPhone()
    const api = servePlanner({ years: SETTING_UP })
    renderPage()
    const heading = await screen.findByRole('heading', { name: 'School week' })
    fireEvent.click(await within(heading.closest('section') as HTMLElement).findByRole('button', { name: /Sun to Fri/ }))
    const sheet = await screen.findByRole('dialog', { name: 'School week' })
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Friday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'PATCH', path: `/schools/${SCHOOL}/configuration`, body: { schoolDays: [0, 1, 2, 3, 4] } }]))
  })
})

describe('when the week can change', () => {
  it('while a year is open the week is locked and there is no Change', async () => {
    servePlanner()
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    expect(await within(week).findByRole('note')).toHaveTextContent('Locked for 2083. Change it in 2084.')
    expect(within(week).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
  })
})

/** A server that takes a start date: the running year's week can change (shell/settings/school-day, `days`). */
describe('school days while a year is running', () => {
  const STARTS = { schoolDaysFromMaxDaysAhead: 366 }
  const open = async () => {
    const week = await screen.findByRole('region', { name: 'School week' })
    fireEvent.click(await within(week).findByRole('button', { name: 'Change' }))
    return screen.findByRole('dialog', { name: 'School days' })
  }

  it('sends the days with the date they start, and waits for a change first', async () => {
    const api = servePlanner({ config: STARTS })
    renderPage()
    const sheet = await open()
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Friday' }))
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: '2027-01-04' } })
    expect(within(sheet).getByText('Attendance and percentages stay as they are')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'PATCH', path: `/schools/${SCHOOL}/configuration`, body: { schoolDays: [0, 1, 2, 3, 4], schoolDaysFrom: '2027-01-04' } }]))
  })

  it('refuses a day that has begun beside the date', async () => {
    servePlanner({ config: STARTS })
    renderPage()
    const sheet = await open()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Friday' }))
    fireEvent.change(within(sheet).getByLabelText('Starts'), { target: { value: TODAY } })
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Today has already started. Pick tomorrow or a later day.')
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('says another change is under way and keeps what was typed', async () => {
    const api = servePlanner({ config: STARTS })
    api.answer('PATCH', `/schools/${SCHOOL}/configuration`, { status: 409, body: { code: 'SCHOOL_WEEK_CHANGE_IN_PROGRESS', message: 'busy' } })
    renderPage()
    const sheet = await open()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Friday' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(await within(sheet).findByText('The school days are already being changed. Try again in a minute.')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Try again' })).toBeEnabled()
    expect(within(sheet).getByRole('button', { name: 'Friday' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows a saved change that has not started, and takes it back with the week in force', async () => {
    const api = servePlanner({ config: { ...STARTS, schoolDaysChange: { from: '2027-01-04', schoolDays: [0, 1, 2, 3, 4] } } })
    renderPage()
    const sheet = await open()
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.click(within(sheet).getByRole('button', { name: /^Keep / }))
    await waitFor(() => expect(api.writes[0]?.body).toEqual({ schoolDays: [0, 1, 2, 3, 4, 5], schoolDaysFrom: '2026-12-02' }))
  })

  it('stays locked for someone who is not an organization admin', async () => {
    auth.admin = false
    servePlanner({ config: STARTS })
    renderPage()
    const week = await screen.findByRole('region', { name: 'School week' })
    expect(within(week).queryByRole('button', { name: 'Change' })).not.toBeInTheDocument()
  })
})
