/**
 * S5-01: a term and its exam week are written from the planner through the
 * grading-periods API (MSW logs every request): create is one POST, edit is
 * one PUT with only what changed, an overlap with another term is refused
 * before any write, a 409 from the server shows in the panel, and delete
 * is DELETE: a term with exams or marks is refused (409
 * GRADING_PERIOD_IN_USE) and stays, with a plain message. Only
 * `calendar:edit` opens the editor.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useReducer } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { bsToGregorian } from '@aibrains/shared-types'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { PERIODS, SCHOOL, TODAY, YEAR_ID } from './fixtures'
import { servePlanner } from './planner-server'

const perms = vi.hoisted(() => ({ calendar: true }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn(), rerender: null as null | (() => void) }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true)
  return { useAcadFlag: () => false, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => nav.search,
  useNavigate: () => nav.navigate,
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NP' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'StandardUser' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const PATH = `/schools/${SCHOOL}/academic-years/${YEAR_ID}/grading-periods`
const bs = (m: number, d: number) => bsToGregorian(2083, m, d)

/** The page with `?select=` following navigate, as the router would. */
function Harness() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  nav.rerender = force
  return <SchoolYearPlannerPage />
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  nav.navigate.mockImplementation((opts: { search?: (prev: object) => object }) => {
    if (typeof opts.search === 'function') nav.search = opts.search(nav.search) as Record<string, unknown>
    nav.rerender?.()
  })
  return render(
    <QueryClientProvider client={qc}>
      <Harness />
    </QueryClientProvider>,
  )
}

async function openTerm(name: RegExp | string) {
  const list = await screen.findByRole('region', { name: 'Terms' })
  fireEvent.click(await within(list).findByRole('button', { name: typeof name === 'string' ? new RegExp(`^${name}`) : name }))
  return screen.findByRole('dialog')
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  // Gregorian, so dates are typed into native date fields.
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' })
  perms.calendar = true
  nav.search = {}
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
  resetSchoolContext()
  await initI18n().changeLanguage('en')
})

describe('create a term (POST)', () => {
  it('adds Term 4 with its exam week in one POST and reads the terms again', async () => {
    const api = servePlanner({ periods: PERIODS.slice(0, 3) })
    renderPage()
    const list = await screen.findByRole('region', { name: 'Terms' })
    fireEvent.click(await within(list).findByRole('button', { name: 'Add term' }))
    const panel = await screen.findByRole('dialog', { name: 'Add a term' })
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Term 4' } })
    fireEvent.change(within(panel).getByLabelText('Starts'), { target: { value: bs(11, 1) } })
    fireEvent.change(within(panel).getByLabelText('Ends'), { target: { value: bs(12, 30) } })
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(12, 10) } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(12, 16) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))

    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({
      method: 'POST',
      path: PATH,
      body: { name: 'Term 4', termType: 'quarter', sequence: 4, startDate: '2027-02-13', endDate: '2027-04-13', examStartDate: '2027-03-24', examEndDate: '2027-03-30' },
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(api.reads.filter((r) => r === 'grading-periods')).toHaveLength(2))
  })

  it('asks for a name and dates before anything is sent', async () => {
    const api = servePlanner({ periods: PERIODS.slice(0, 3) })
    renderPage()
    fireEvent.click(await within(await screen.findByRole('region', { name: 'Terms' })).findByRole('button', { name: 'Add term' }))
    const panel = await screen.findByRole('dialog', { name: 'Add a term' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    expect(await within(panel).findByText('Give the term a name.')).toBeInTheDocument()
    expect(within(panel).getByText('Pick when the term starts and ends.')).toBeInTheDocument()
    expect(api.writes).toHaveLength(0)
  })
})

describe('edit a term (PUT)', () => {
  it('moves Term 3’s exam week with one PUT that carries only the exam dates', async () => {
    const api = servePlanner()
    renderPage()
    const panel = await openTerm('Term 3')
    expect(within(panel).getByRole('heading', { name: 'Edit Term 3' })).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bsToGregorian(2083, 10, 28) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({ method: 'PUT', path: `${PATH}/gp-3`, body: { examStartDate: PERIODS[2].examStartDate, examEndDate: bsToGregorian(2083, 10, 28) } })
  })

  it('clears an exam week with nulls', async () => {
    const api = servePlanner()
    renderPage()
    const panel = await openTerm('Term 2')
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: '' } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: '' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0].body).toEqual({ examStartDate: null, examEndDate: null })
  })

  it('refuses dates that overlap another term, and sends nothing', async () => {
    const api = servePlanner()
    renderPage()
    const panel = await openTerm('Term 2')
    fireEvent.change(within(panel).getByLabelText('Starts'), { target: { value: bs(4, 20) } })
    expect(await within(panel).findByText('These dates overlap Term 1.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    expect(api.writes).toHaveLength(0)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('refuses an exam week outside the term', async () => {
    const api = servePlanner()
    renderPage()
    const panel = await openTerm('Term 2')
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(8, 2) } })
    expect(await within(panel).findByText('The exam week is outside the term.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    expect(api.writes).toHaveLength(0)
  })

  it('shows the server’s 409 in the panel and keeps it open', async () => {
    const api = servePlanner()
    api.answer('PUT', `${PATH}/gp-3`, { status: 409, body: { message: 'Another term already covers these dates.', code: 'TERM_OVERLAP' } })
    renderPage()
    const panel = await openTerm('Term 3')
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Third term' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save term' }))
    const alert = await within(panel).findByRole('alert')
    expect(alert).toHaveTextContent('The server refused this change.')
    expect(alert).toHaveTextContent('Another term already covers these dates.')
    expect(api.writes).toEqual([{ method: 'PUT', path: `${PATH}/gp-3`, body: { name: 'Third term' } }])
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('deletes a term with DELETE, after a confirm', async () => {
    const api = servePlanner()
    api.answer('DELETE', `${PATH}/gp-4`, { status: 204 })
    renderPage()
    const panel = await openTerm('Term 4')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    expect(api.writes).toHaveLength(0)
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete term' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'DELETE', path: `${PATH}/gp-4`, body: undefined }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps a term with exams or marks and says so plainly', async () => {
    const api = servePlanner()
    api.answer('DELETE', `${PATH}/gp-4`, {
      status: 409,
      body: { code: 'GRADING_PERIOD_IN_USE', message: 'This grading period has exams or marks. Retire it instead (isActive false).', meta: { exams: true, grades: false, verified: true } },
    })
    renderPage()
    const panel = await openTerm('Term 4')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete term' }))
    expect(await within(panel).findByText('Term 4 has exams or marks, so it can’t be deleted.')).toBeInTheDocument()
    expect(within(panel).getByText('The term stays in the year.')).toBeInTheDocument()
    expect(within(panel).queryByText(/isActive/)).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Delete term' })).not.toBeInTheDocument()
    expect(api.writes).toEqual([{ method: 'DELETE', path: `${PATH}/gp-4`, body: undefined }])
  })

  it('says it could not check for marks when the server could not confirm', async () => {
    const api = servePlanner()
    api.answer('DELETE', `${PATH}/gp-4`, { status: 409, body: { code: 'GRADING_PERIOD_IN_USE', message: 'x', meta: { exams: false, grades: false, verified: false } } })
    renderPage()
    const panel = await openTerm('Term 4')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete term' }))
    expect(await within(panel).findByText('We couldn’t check that Term 4 has no marks, so it wasn’t deleted.')).toBeInTheDocument()
  })
})

describe('who can write, and where', () => {
  it('without calendar:edit a term is listed but opens no editor, and there is no Add term', async () => {
    perms.calendar = false
    const api = servePlanner()
    renderPage()
    const list = await screen.findByRole('region', { name: 'Terms' })
    expect(await within(list).findByText('Term 3')).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: 'Add term' })).not.toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: /^Term 3/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.writes).toHaveLength(0)
  })

  it('a BS school edits in Bikram Sambat with the AD day as a hint', async () => {
    broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    servePlanner()
    renderPage()
    const panel = await openTerm('Term 3')
    expect(within(panel).getByRole('button', { name: 'Starts' })).toHaveTextContent('1 Mangsir 2083')
    expect(within(panel).getByText('Tue Nov 17')).toBeInTheDocument()
  })

  it('opens as a sheet from the phone’s terms list', async () => {
    setPhone()
    servePlanner()
    renderPage()
    const heading = await screen.findByRole('heading', { name: 'Terms' })
    const group = heading.closest('section') as HTMLElement
    fireEvent.click(await within(group).findByRole('button', { name: /^Term 2/ }))
    expect(await screen.findByRole('dialog', { name: 'Edit Term 2' })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Add term' })).toBeInTheDocument()
  })

  it('saves a term from the phone sheet (PhoneTermSheet) with the same PUT', async () => {
    setPhone()
    const api = servePlanner()
    renderPage()
    const group = (await screen.findByRole('heading', { name: 'Terms' })).closest('section') as HTMLElement
    expect(await within(group).findByText('Now')).toBeInTheDocument()
    fireEvent.click(await within(group).findByRole('button', { name: /^Term 3/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit Term 3' })
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'Third term' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save term' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'PUT', path: `${PATH}/gp-3`, body: { name: 'Third term' } }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
