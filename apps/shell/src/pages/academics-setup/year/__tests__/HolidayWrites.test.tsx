/**
 * S5-02, #976 QA P1-4: holidays and breaks are calendar blocks
 * (`/calendar-blocks`, MSW logs every request), so they write the calendar
 * dates the ledger and /calendar read. A rename is one PATCH; moving the
 * dates or the kind is DELETE then POST in one action, and when the POST
 * fails the original is POSTed back. Nepal's public holidays come from
 * `GET /holiday-seeds?archetype=PABSON&region=NPL&year=<BS year>`, show the list's
 * provisional status, skip dates the year already has and keep the seed's
 * `source` on each block.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useReducer } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { bsToGregorian } from '@aibrains/shared-types'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { blocks2083, SCHOOL, TODAY, YEAR_ID } from './fixtures'
import { servePlanner } from './planner-server'

const perms = vi.hoisted(() => ({ calendar: true, atomic: false }))
const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn(), rerender: null as null | (() => void) }))

vi.mock('@edforge/abac', () => {
  const allowed = (action: string, resource: string) => (resource === 'calendar' ? perms.calendar : true)
  return { useAcadFlag: () => perms.atomic, usePermission: allowed, usePermissionCheck: () => (ctx: { action: string; resource: string }) => allowed(ctx.action, ctx.resource) }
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
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => ({ archetype: 'PABSON', country: 'NPL' }) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'StandardUser' } }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import SchoolYearPlannerPage from '../index'

const BLOCKS = '/calendar-blocks'
const bs = (m: number, d: number) => bsToGregorian(2083, m, d)
const SOURCE = { seedId: 'pabson-np-2083', version: '2083.1', status: 'provisional' as const }
const SEED = {
  archetype: 'PABSON',
  region: 'NP',
  academicYearLabel: '2083/84',
  bsYear: 2083,
  source: SOURCE,
  generatedFrom: 'test',
  notes: '',
  totals: { blocks: 1, singleDay: 3, blockDays: 18 },
  singleDay: [
    { date: bs(1, 1), name: 'New Year', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 11), name: 'Loktantra Diwas', category: 'national', source: 'gov', eventType: 'holiday' },
    { date: bs(1, 18), name: 'Buddha Jayanti', category: 'religious', source: 'gov', eventType: 'holiday' },
  ],
  blocks: [{ startDate: bs(6, 15), endDate: bs(7, 2), name: 'Dashain break', category: 'religious', source: 'gov', eventType: 'break' }],
}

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

const holidaysList = () => screen.findByRole('region', { name: 'Holidays and breaks' })

async function openHoliday(name: string) {
  fireEvent.click(await within(await holidaysList()).findByRole('button', { name: new RegExp(`^${name}`) }))
  return screen.findByRole('dialog', { name: `Edit ${name}` })
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${TODAY}T06:00:00Z`))
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' })
  perms.calendar = true
  perms.atomic = false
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

describe('the list is the year’s calendar blocks (#976 QA P1-4)', () => {
  it('reads GET /calendar-blocks for the school and year, lists the closing blocks and leaves the exam week off', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const list = await holidaysList()
    expect(await within(list).findByRole('button', { name: /^Dashain/ })).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: /^Summer vacation/ })).toBeInTheDocument()
    expect(within(list).queryByText('Term 3 exams')).not.toBeInTheDocument()
    expect(within(list).queryByText('No holidays yet.')).not.toBeInTheDocument()
    expect(api.reads).toContain(`calendar-blocks?schoolId=${SCHOOL}&academicYearId=${YEAR_ID}&limit=200`)
    expect(api.reads.some((r) => r.startsWith('holidays'))).toBe(false)
  })

  it('says "No holidays yet" only when the year has no closing blocks', async () => {
    servePlanner({ blocks: [] })
    renderPage()
    expect(await within(await holidaysList()).findByText('No holidays yet.')).toBeInTheDocument()
  })
})

describe('events, monthly tests and short days (F-09): blocks that keep the day a school day', () => {
  const SPORTS = { blockId: 'evt-sports', blockName: 'Sports day', blockDescriptor: 'other' as const, startDate: bs(9, 5), endDate: bs(9, 5), childEventType: 'school_program' as const, childDateCount: 1 }

  it('lists them under Events and tests, not under Holidays and breaks', async () => {
    servePlanner({ blocks: [...blocks2083(), SPORTS] })
    renderPage()
    const events = await screen.findByRole('region', { name: 'Events and tests' })
    expect(await within(events).findByRole('button', { name: /^Sports day.*School event/ })).toBeInTheDocument()
    expect(within(await holidaysList()).queryByText('Sports day')).not.toBeInTheDocument()
  })

  it('adds a monthly test with one POST that does not close the day', async () => {
    const api = servePlanner({ blocks: [] })
    renderPage()
    fireEvent.click(await within(await screen.findByRole('region', { name: 'Events and tests' })).findByRole('button', { name: 'Add event, test or short day' }))
    const panel = await screen.findByRole('dialog', { name: 'Add an event, test or short day' })
    expect(within(panel).queryByRole('radio', { name: 'Public holiday' })).not.toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Mangsir monthly test' } })
    fireEvent.click(within(panel).getByRole('radio', { name: 'Monthly test' }))
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(8, 20) } })
    expect(within(panel).queryByText(/closes/i)).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({
      method: 'POST',
      path: BLOCKS,
      body: { schoolId: SCHOOL, academicYearId: YEAR_ID, blockName: 'Mangsir monthly test', blockDescriptor: 'other', startDate: bs(8, 20), endDate: bs(8, 20), childEventType: 'monthly_test' },
    })
  })

  it('writes a short day as an early release', async () => {
    const api = servePlanner({ blocks: [] })
    renderPage()
    fireEvent.click(await within(await screen.findByRole('region', { name: 'Events and tests' })).findByRole('button', { name: 'Add event, test or short day' }))
    const panel = await screen.findByRole('dialog', { name: 'Add an event, test or short day' })
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Parents meeting' } })
    fireEvent.click(within(panel).getByRole('radio', { name: 'Short day' }))
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(8, 22) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0].body).toMatchObject({ blockDescriptor: 'other', childEventType: 'early_release' })
  })
})

describe('create and delete (POST, DELETE /calendar-blocks)', () => {
  it('adds a staff day with one POST that closes it to students only', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Add holiday' }))
    const panel = await screen.findByRole('dialog', { name: 'Add a holiday or break' })
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: "Teachers' day" } })
    fireEvent.click(within(panel).getByRole('radio', { name: 'Staff day' }))
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(5, 10) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({
      method: 'POST',
      path: BLOCKS,
      body: {
        schoolId: SCHOOL,
        academicYearId: YEAR_ID,
        blockName: "Teachers' day",
        blockDescriptor: 'other',
        startDate: bs(5, 10),
        endDate: bs(5, 10),
        childEventType: 'student_holiday',
      },
    })
    // The list, the ledger (school days, the Closed row) and the year's dates are read again.
    await waitFor(() => expect(api.reads.filter((r) => r.startsWith('calendar-blocks'))).toHaveLength(2))
    await waitFor(() => expect(api.reads.filter((r) => r.startsWith('school-calendar'))).toHaveLength(2))
    await waitFor(() => expect(api.reads.filter((r) => r.startsWith('calendar-dates'))).toHaveLength(2))
  })

  it('adds a public holiday as a national observance that closes the school', async () => {
    const api = servePlanner({ blocks: [] })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Add holiday' }))
    const panel = await screen.findByRole('dialog', { name: 'Add a holiday or break' })
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Ghatasthapana' } })
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(6, 20) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0].body).toMatchObject({ blockName: 'Ghatasthapana', blockDescriptor: 'national_observance', childEventType: 'holiday' })
  })

  it('deletes a holiday with one DELETE, after a confirm', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    const alert = await screen.findByRole('alertdialog', { name: 'Delete Tihar?' })
    fireEvent.click(within(alert).getByRole('button', { name: 'Delete holiday' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'DELETE', path: `${BLOCKS}/hol-tihar?schoolId=${SCHOOL}`, body: undefined }]))
    await waitFor(() => expect(api.reads.filter((r) => r.startsWith('school-calendar'))).toHaveLength(2))
  })

  it('warns what a delete undoes (#1650), with the block’s day count, and sends nothing until confirmed', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    const alert = await screen.findByRole('alertdialog', { name: 'Delete Tihar?' })
    expect(alert).toHaveAccessibleDescription(
      'These 3 days go back to normal school days. Any bell set for those dates and any changes made to single days inside it are removed. A public holiday it replaced does not come back.',
    )
    expect(api.writes).toEqual([])
    fireEvent.click(within(alert).getByRole('button', { name: 'Keep' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(api.writes).toEqual([])
    expect(screen.getByRole('dialog', { name: 'Edit Tihar' })).toBeInTheDocument()
  })

  it('says how many days the delete restored, from the server’s deletedChildren', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    api.answer('DELETE', `${BLOCKS}/hol-tihar\\?schoolId=.*`, { status: 200, body: { deletedChildren: 9 } })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete holiday' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('9 days restored', { description: 'Tihar deleted.' }))
    expect(api.writes.map((w) => w.method)).toEqual(['DELETE'])
  })
})

describe('edit', () => {
  it('renames a holiday with one PATCH (its dates stay)', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Bada Dashain' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toEqual([{ method: 'PATCH', path: `${BLOCKS}/hol-dashain?schoolId=${SCHOOL}`, body: { blockName: 'Bada Dashain' } }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shortens Dashain with DELETE then POST, since the server keeps a block’s days from a new block (#1070 review)', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 8) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(2))
    expect(api.writes).toEqual([
      { method: 'DELETE', path: `${BLOCKS}/hol-dashain?schoolId=${SCHOOL}`, body: undefined },
      {
        method: 'POST',
        path: BLOCKS,
        body: {
          schoolId: SCHOOL,
          academicYearId: YEAR_ID,
          blockName: 'Dashain',
          blockDescriptor: 'religious_festival',
          startDate: bs(7, 1),
          endDate: bs(7, 8),
          childEventType: 'holiday',
        },
      },
    ])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('with acadCalendarBlockPatch on, shortens Dashain with one atomic PATCH (edforge#1765)', async () => {
    perms.atomic = true
    const api = servePlanner({ blocks: blocks2083().map((b) => (b.blockId === 'hol-dashain' ? { ...b, version: 4 } : b)) })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 8) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.writes).toHaveLength(1))
    expect(api.writes[0]).toEqual({
      method: 'PATCH',
      path: `${BLOCKS}/hol-dashain?schoolId=${SCHOOL}`,
      body: { startDate: bs(7, 1), endDate: bs(7, 8), childEventType: 'holiday', expectedVersion: 4 },
    })
  })

  it('with acadCalendarBlockPatch on, a 409 BLOCK_VERSION_CONFLICT asks for a reload', async () => {
    perms.atomic = true
    const api = servePlanner({ blocks: blocks2083() })
    api.answer('PATCH', `${BLOCKS}/hol-dashain.*`, { status: 409, body: { errorCode: 'BLOCK_VERSION_CONFLICT', message: 'stale', details: { currentVersion: 5 } } })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 8) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await within(panel).findByText(/Someone else changed this holiday/)).toBeInTheDocument()
    expect(api.writes.map((w) => w.method)).toEqual(['PATCH'])
  })

  it('turns Dashain into a break on the same days without a 409 from the server', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.click(within(panel).getByRole('radio', { name: 'Break' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.writes.map((w) => w.method)).toEqual(['DELETE', 'POST'])
  })

  it('moves Dashain to days it does not touch with POST then DELETE, so the days are never without it', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(7, 20) } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 22) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.writes.map((w) => w.method)).toEqual(['POST', 'DELETE'])
    expect(api.writes[0].body).toMatchObject({ startDate: bs(7, 20), endDate: bs(7, 22) })
  })

  it('puts Dashain back when the create after the delete fails, and says so', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    api.answer('POST', BLOCKS, { status: 500, body: { message: 'down' } })
    api.answer('POST', BLOCKS, { status: 201, body: { blockId: 'hol-dashain-2' } })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.click(within(panel).getByRole('radio', { name: 'Break' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await within(panel).findByText('Dashain was put back as it was.')).toBeInTheDocument()
    expect(api.writes.map((w) => `${w.method} ${w.path}`)).toEqual([`DELETE ${BLOCKS}/hol-dashain?schoolId=${SCHOOL}`, `POST ${BLOCKS}`, `POST ${BLOCKS}`])
    expect(api.writes[2].body).toMatchObject({ blockName: 'Dashain', blockDescriptor: 'religious_festival', startDate: bs(7, 1), endDate: bs(7, 10), childEventType: 'holiday' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('leaves Dashain untouched when its new, separate days cannot be saved', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    api.answer('POST', BLOCKS, { status: 500, body: { message: 'down' } })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(7, 20) } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 22) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await within(panel).findByText("Dashain is unchanged: the new dates couldn't be saved.")).toBeInTheDocument()
    expect(api.writes.map((w) => w.method)).toEqual(['POST'])
  })

  it('says both are listed when the old one cannot be removed after the new one is made', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    api.answer('DELETE', `${BLOCKS}/hol-dashain.*`, { status: 500, body: { message: 'down' } })
    renderPage()
    const panel = await openHoliday('Dashain')
    fireEvent.change(within(panel).getByLabelText('From'), { target: { value: bs(7, 20) } })
    fireEvent.change(within(panel).getByLabelText('To'), { target: { value: bs(7, 22) } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    expect(await within(panel).findByText(/The new dates were saved, but the old Dashain couldn't be removed/)).toBeInTheDocument()
    expect(api.writes.map((w) => w.method)).toEqual(['POST', 'DELETE'])
  })

  it('saves nothing when nothing changed', async () => {
    const api = servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Tihar')
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.writes).toHaveLength(0)
  })
})

describe('school days it closes (#976 QA P2)', () => {
  const closes = (panel: HTMLElement) => within(panel).findByText(/^Closes the school for/)

  it('counts the days a holiday itself closes on edit, and a school day on add, the same: 1', async () => {
    servePlanner({ blocks: blocks2083() })
    renderPage()
    const panel = await openHoliday('Buddha Jayanti')
    expect((await closes(panel)).textContent).toBe('Closes the school for 1 school day')
  })

  it('does not count a day another named closure closes: the same date reads 0 on add and on edit', async () => {
    // Lakshmi Puja sits on 25 Kartik, which Tihar (a named closure) already closes.
    const lakshmi = { blockId: 'hol-lakshmi', blockName: 'Lakshmi Puja', blockDescriptor: 'religious_festival', startDate: bs(7, 25), endDate: bs(7, 25), childEventType: 'holiday', childDateCount: 1 }
    servePlanner({ blocks: [lakshmi] })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Add holiday' }))
    const add = await screen.findByRole('dialog', { name: 'Add a holiday or break' })
    fireEvent.change(within(add).getByLabelText('From'), { target: { value: bs(7, 25) } })
    expect((await closes(add)).textContent).toBe('Closes the school for 0 school days')
    act(() => {
      nav.search = {}
      nav.rerender?.()
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const edit = await openHoliday('Lakshmi Puja')
    expect((await closes(edit)).textContent).toBe('Closes the school for 0 school days')
  })
})

describe('Nepal’s public holidays (holiday-seeds)', () => {
  it('reviews the PABSON list for BS 2083 against the year: a holiday on a day the year already closes is never added (#1070)', async () => {
    broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    const api = servePlanner({ blocks: blocks2083(), seed: SEED })
    renderPage()
    fireEvent.click(await within(await holidaysList()).findByRole('button', { name: "Compare with Nepal's public holidays" }))
    const panel = await screen.findByRole('dialog', { name: "Nepal's public holidays for 2083" })
    expect(await within(panel).findByText('Provisional dates')).toBeInTheDocument()
    expect(api.reads).toContain('holiday-seeds?archetype=PABSON&region=NPL&year=2083')
    // Buddha Jayanti is already in the year, and the Dashain break overlaps the year's Dashain: both listed as already there.
    const already = within(panel).getByRole('region', { name: 'Already in the year · 2' })
    expect(within(already).getByText('Buddha Jayanti')).toBeInTheDocument()
    expect(within(already).getByText('Dashain break')).toBeInTheDocument()
    expect(within(already).getByText(/^Covered by Dashain/)).toBeInTheDocument()
    expect(within(panel).getByText('2 public holidays are already in this year and will not be added again.')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Add 2 holidays' }))
    await waitFor(() => expect(api.writes).toHaveLength(2))
    const block = { schoolId: SCHOOL, academicYearId: YEAR_ID, source: SOURCE }
    expect(api.writes).toEqual([
      { method: 'POST', path: BLOCKS, body: { ...block, blockName: 'New Year', blockDescriptor: 'national_observance', startDate: bs(1, 1), endDate: bs(1, 1), childEventType: 'holiday' } },
      {
        method: 'POST',
        path: BLOCKS,
        body: { ...block, blockName: 'Loktantra Diwas', blockDescriptor: 'national_observance', startDate: bs(1, 11), endDate: bs(1, 11), childEventType: 'holiday' },
      },
    ])
  })

  it('does not read the seed list until it is opened', async () => {
    broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    const api = servePlanner({ blocks: blocks2083(), seed: SEED })
    renderPage()
    await within(await holidaysList()).findByRole('button', { name: /^Dashain/ })
    expect(api.reads.some((r) => r.startsWith('holiday-seeds'))).toBe(false)
  })
})

describe('who can write', () => {
  it('without calendar:edit the holidays are listed with no Add and no editor', async () => {
    perms.calendar = false
    servePlanner({ blocks: blocks2083() })
    renderPage()
    const list = await holidaysList()
    expect(await within(list).findByText('Dashain')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add holiday' })).not.toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: /^Dashain/ })).not.toBeInTheDocument()
  })

  it('opens a holiday as a sheet from the phone’s list', async () => {
    setPhone()
    servePlanner({ blocks: blocks2083() })
    renderPage()
    const heading = await screen.findByRole('heading', { name: 'Holidays and breaks' })
    const group = heading.closest('section') as HTMLElement
    fireEvent.click(await within(group).findByRole('button', { name: /^All 5 holidays and breaks/ }))
    fireEvent.click(await within(group).findByRole('button', { name: /^Summer vacation/ }))
    expect(await screen.findByRole('dialog', { name: 'Edit Summer vacation' })).toBeInTheDocument()
  })
})
