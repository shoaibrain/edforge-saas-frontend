/**
 * Special days (SET-B7) over MSW: "Use on dates…" opens the dates sheet on
 * that bell for calendar editors only; a date's own bell is marked on the
 * day page and the year's mini months; deleting a shift that dates still use
 * clears it from those dates in bulk-updates of at most 100 days, then
 * deletes again; the default bell is refused in plain words.
 */
import type { ReactNode } from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { toast } from 'sonner'
import { initI18n } from '@edforge/i18n'
import { MiniMonth } from '@edforge/ui'
import type * as SchoolReads from '@edforge/api-client/school-reads'
import { server } from '../../../../../../../test-utils/mocks/server'
import { resetViewport, setDesktop } from '../../../../../../../test-utils/phone'
import { yearDayInputs } from '../../year/yearMarks'
import { chunks } from '../shift-delete'
import { BELLS, EXAM_DAY, GRADED } from './fixtures'

const perms = vi.hoisted(() => ({ granted: new Set<string>() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, string>, navigate: vi.fn() }))

vi.mock('sonner', () => {
  const fn = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() })
  return { toast: fn, Toaster: () => null }
})
vi.mock('@edforge/abac', () => ({
  useAcadFlag: () => false,
  usePermission: (action: string, resource: string) => perms.granted.has(`${action}:${resource}`),
  usePermissionCheck: () => (ctx: { action: string; resource: string }) => perms.granted.has(`${ctx.action}:${ctx.resource}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search && Object.keys(search).length ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<typeof SchoolReads>()),
  useSchoolEnabledGradeOptions: () => ({ options: [], isLoading: false, source: 'enabledGradeLevels', labels: { PG: { en: 'Playgroup' }, NUR: { en: 'Nursery' } } }),
}))

import SchoolDayPage from '../index'

const TODAY = '2026-06-01'
const EXAM_DATES = Array.from({ length: 150 }, (_, i) => new Date(Date.UTC(2026, 5, 2 + i)).toISOString().slice(0, 10))

let log: string[]
let posted: { dates?: string[]; updates: unknown }[]
let profile: unknown
let deletes: (() => Response)[]
let datesReply: (url: URL) => Response

const conflict = (reason: string) =>
  HttpResponse.json({ code: 'BELL_SCHEDULE_IN_USE', reason, message: 'In use' }, { status: 409 })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-01T03:35:00Z'))
})
afterAll(() => vi.useRealTimers())

beforeEach(() => {
  vi.clearAllMocks()
  log = []
  posted = []
  profile = GRADED
  deletes = [() => new HttpResponse(null, { status: 204 })]
  route.search = {}
  perms.granted = new Set(['view:scheduling', 'edit:scheduling', 'create:scheduling', 'delete:scheduling', 'view:calendar', 'edit:calendar'])
  datesReply = (url) => {
    const page = url.searchParams.get('cursor') === 'p2' ? 2 : 1
    const rows = page === 1 ? EXAM_DATES.slice(0, 90) : EXAM_DATES.slice(90)
    const items = [...rows.map((date) => ({ date, bellScheduleId: 'bell-exam' })), { date: '2026-06-03', bellScheduleId: 'bell-morning' }, { date: '2026-06-04' }]
    return HttpResponse.json(page === 1 ? { items, hasMore: true, cursor: 'p2' } : { items, hasMore: false })
  }
  server.use(
    http.get('*/schools/:sid/shift-profile', () => HttpResponse.json(profile as never)),
    http.get('*/schools/:sid/bell-schedules', () => HttpResponse.json({ items: BELLS, total: BELLS.length, hasMore: false })),
    http.get('*/schools/:sid/calendar-dates', ({ request }) => {
      const url = new URL(request.url)
      log.push(`GET calendar-dates?${url.searchParams}`)
      return datesReply(url)
    }),
    http.post('*/schools/:sid/calendar-dates/bulk-update', async ({ request }) => {
      const body = (await request.json()) as { dates?: string[]; updates: unknown }
      posted.push(body)
      log.push(`POST bulk-update ${body.dates?.length}`)
      return HttpResponse.json({ updated: body.dates?.length ?? 0, skipped: 0 })
    }),
    http.delete('*/schools/:sid/bell-schedules/:id', ({ params }) => {
      log.push(`DELETE ${params.id}`)
      return (deletes.length > 1 ? deletes.shift()! : deletes[0]!)()
    }),
    http.get('*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
  setDesktop({ width: 1440, height: 900 })
})
afterEach(() => {
  cleanup()
  resetViewport()
})

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <SchoolDayPage />
    </QueryClientProvider>,
  )
}

const settle = () => act(() => new Promise((r) => setTimeout(r, 0)))

describe('Use on dates…', () => {
  it('opens the dates sheet with that bell picked', async () => {
    renderPage()
    const special = await screen.findByRole('region', { name: 'Special days' })
    fireEvent.click(within(special).getByRole('button', { name: 'Use Exam day on dates' }))
    const sheet = await screen.findByRole('dialog', { name: 'Use on dates' })
    expect(await within(sheet).findByRole('radio', { name: /Exam day/ })).toBeChecked()
    expect(within(sheet).getByRole('radio', { name: /Clear the bell/ })).not.toBeChecked()
  })

  it('is not offered without calendar edit, even to bell editors', async () => {
    perms.granted.delete('edit:calendar')
    renderPage()
    const special = await screen.findByRole('region', { name: 'Special days' })
    expect(within(special).getByText('Exam day')).toBeInTheDocument()
    expect(within(special).queryByRole('button', { name: /on dates/ })).not.toBeInTheDocument()
  })
})

describe('a bell set on the date', () => {
  it('marks today on the day page when the bell comes from the date', async () => {
    profile = EXAM_DAY
    renderPage()
    expect(await screen.findByRole('img', { name: 'Exam day bell set for this date' })).toBeInTheDocument()
  })

  it('shows no marker when today follows its usual bell', async () => {
    renderPage()
    await screen.findByRole('region', { name: 'Special days' })
    expect(screen.queryByRole('img', { name: /bell set for this date/ })).not.toBeInTheDocument()
  })

  it('marks the year tiles from the calendar-dates rows', () => {
    const days = yearDayInputs({
      ledger: undefined,
      dates: [{ date: '2026-06-05', bellScheduleId: 'bell-exam' }, { date: '2026-06-06', bellScheduleId: 'bell-gone' }, { date: '2026-06-07' }],
      blocks: [],
      terms: [],
      bellNames: new Map([['bell-exam', 'Exam day']]),
    })
    render(<MiniMonth year={2083} month={2} days={days} />)
    const pinned = screen.getByRole('button', { name: /Exam day bell set for this date/ })
    expect(pinned).toHaveAttribute('data-day', '2026-06-05')
    expect(pinned.querySelector('[data-mark="bell"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: /A bell set for this date/ })).toHaveAttribute('data-day', '2026-06-06')
    expect(document.querySelector('[data-day="2026-06-07"] [data-mark="bell"]')).toBeNull()
  })
})

describe('deleting a shift', () => {
  async function startDelete() {
    route.search = { shift: 'bell-exam' }
    renderPage()
    await screen.findByRole('heading', { level: 1, name: /^Edit Exam day/ })
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Delete shift' }))
    const first = await screen.findByRole('alertdialog', { name: 'Delete Exam day?' })
    fireEvent.click(within(first).getByRole('button', { name: 'Delete' }))
  }

  it('splits days into requests of at most 100', () => {
    expect(chunks(EXAM_DATES).map((c) => c.length)).toEqual([100, 50])
  })

  it('clears the shift from the dates that use it, 100 days a request, then deletes again', async () => {
    deletes = [() => conflict('calendar_dates'), () => new HttpResponse(null, { status: 204 })]
    await startDelete()
    const alert = await screen.findByRole('alertdialog', { name: 'Some dates still use Exam day' })
    expect(alert).toHaveTextContent('150 dates from today on use Exam day')
    expect(log).toEqual(['DELETE bell-exam', `GET calendar-dates?startDate=${TODAY}&limit=400`, `GET calendar-dates?startDate=${TODAY}&limit=400&cursor=p2`])

    fireEvent.click(within(alert).getByRole('button', { name: 'Clear it from those dates' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Exam day deleted'))
    expect(log.slice(3)).toEqual(['POST bulk-update 100', 'POST bulk-update 50', 'DELETE bell-exam'])
    expect(posted.map((p) => p.updates)).toEqual([{ bellScheduleId: null }, { bellScheduleId: null }])
    expect(posted.flatMap((p) => p.dates)).toEqual(EXAM_DATES)
    expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/day', search: {} })
  })

  it('refuses the default bell in plain words and reads no dates', async () => {
    deletes = [() => conflict('default')]
    await startDelete()
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Make another bell the default first.'))
    expect(log).toEqual(['DELETE bell-exam'])
    // The confirm dialog closes with an exit animation; on a loaded machine the refusal toast
    // can come first (uat PR build 432f4f66), so wait for the close rather than assume it.
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('opens the dates sheet on Clear when the dates cannot be read', async () => {
    deletes = [() => conflict('calendar_dates')]
    datesReply = () => HttpResponse.json({ message: 'down' }, { status: 500 })
    await startDelete()
    const sheet = await screen.findByRole('dialog', { name: 'Use on dates' })
    expect(await within(sheet).findByRole('radio', { name: /Clear the bell/ })).toBeChecked()
    expect(log.filter((l) => l.startsWith('POST'))).toEqual([])
  })

  it('is not offered without delete permission', async () => {
    perms.granted.delete('delete:scheduling')
    route.search = { shift: 'bell-exam' }
    renderPage()
    await screen.findByRole('heading', { level: 1, name: /^Edit Exam day/ })
    expect(screen.queryByRole('button', { name: 'Delete shift' })).not.toBeInTheDocument()
  })
})
