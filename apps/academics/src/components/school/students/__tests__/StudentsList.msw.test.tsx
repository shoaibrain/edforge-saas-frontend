import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSyncExternalStore, type ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'

const ROOT = '../../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_SCHOOL, REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as {
  REVIEW_SCHOOL: { students: { id: string; gradeKey: string; section: string; fullName: string; studentNumber: string; roll: number }[] }
  REVIEW_IDS: { schoolId: string }
}
const { studentListItem } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as { studentListItem: (school: unknown, s: unknown) => unknown }
const { setPhone, setDesktop, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setDesktop: () => void; resetViewport: () => void }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-16' }))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))

const nav = vi.hoisted(() => {
  let search: Record<string, unknown> = {}
  const subs = new Set<() => void>()
  return {
    get: () => search,
    set: (next: Record<string, unknown>) => {
      search = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined))
      subs.forEach((f) => f())
    },
    subscribe: (f: () => void) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    pushed: [] as unknown[],
  }
})
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _s, ...rest }: { children: ReactNode; to: string; search?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useSearch: () => useSyncExternalStore(nav.subscribe, nav.get),
  useNavigate: () => (o: { to: string; search?: unknown; params?: unknown }) => {
    if (o.to !== '/students') nav.pushed.push(o)
    else nav.set(typeof o.search === 'function' ? (o.search as (p: Record<string, unknown>) => Record<string, unknown>)(nav.get()) : (o.search as Record<string, unknown>))
  },
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))

import { StudentsList } from '../StudentsList'

const SCHOOL = REVIEW_IDS.schoolId
const AARAV = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 1)!
const ADMIN = { id: 'u-admin', globalRole: 'TenantAdmin' }
const at = (role: string) => ({ id: `u-${role}`, globalRole: 'User', assignments: { [SCHOOL]: role } })

function show(user: object = ADMIN) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <StudentsList schoolId={SCHOOL} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}
const use = (state: string) => server.use(...academicsScenario(`academics-students-list:${state}`))
const preset = (name: RegExp) => screen.findByRole('button', { name })

describe('Students list (AC-03) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    nav.set({})
    nav.pushed.length = 0
    setDesktop()
  })
  afterEach(() => resetViewport())

  it('default: the title, the enrolled count, the term and the presets the approved screen shows', async () => {
    use('default')
    show()
    expect(screen.getByRole('heading', { name: 'Students' })).toBeInTheDocument()
    expect(await screen.findByText('435 students · Second term')).toBeInTheDocument()
    expect(screen.getByTestId('figure-students')).toHaveAttribute('data-value', '435')
    await preset(/^All\s*438$/)
    expect(await preset(/^Needs review\s*4$/)).toBeInTheDocument()
    expect(await preset(/^Left this year\s*3$/)).toBeInTheDocument()
    expect(await preset(/^Active\s*431$/)).toBeInTheDocument()
    expect(await preset(/^Absent 5\+ days\s*6$/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Admit a student' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Import students' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Guardian/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Attendance/ })).toBeInTheDocument()
  })

  it('keeps the preset and the search in the address, and filters to them', async () => {
    use('default')
    show()
    fireEvent.click(await preset(/^Absent 5\+ days\s*6$/))
    expect(nav.get()).toMatchObject({ show: 'absent' })
    const grid = await screen.findByRole('grid')
    await waitFor(() => expect(within(grid).getAllByRole('row')).toHaveLength(7))
    for (const cell of within(grid).getAllByText(/% low$/)) expect(cell).toHaveTextContent(/^74% low$/)
    fireEvent.click(await preset(/^Needs review\s*4$/))
    await waitFor(() => expect(within(screen.getByRole('grid')).getAllByText(/Needs review/)).toHaveLength(4))
  })

  it('opens the quick look beside the list on a row, with the record one tap away', async () => {
    use('default')
    nav.set({ q: AARAV.studentNumber })
    show()
    fireEvent.click(await within(await screen.findByRole('grid')).findByText('Aarav Thapa'))
    expect(nav.get().sel).toBeTruthy()
    const look = await screen.findByRole('complementary', { name: 'Quick look' })
    expect(within(look).getByText('96%')).toBeInTheDocument()
    expect(within(look).getByRole('link', { name: 'Open record' })).toHaveAttribute('href', `/academics/students/${nav.get().sel}`)
  })

  it('big: counts the 2,412 students and their 31 absent five days or more', async () => {
    use('big')
    nav.set({ show: 'absent' })
    show()
    const line = await screen.findByText(/^[\d,]+ students · Second term$/, {}, { timeout: 40000 })
    const left = Number((await screen.findByRole('button', { name: /^Left this year\s*[\d,]+$/ }, { timeout: 40000 })).textContent!.replace(/\D/g, ''))
    expect(screen.getByTestId('figure-students')).toHaveAttribute('data-value', String(2412 - left))
    expect(line).toHaveTextContent(`${(2412 - left).toLocaleString('en-US')} students · Second term`)
    expect(await screen.findByRole('button', { name: /^Absent 5\+ days\s*31$/ }, { timeout: 40000 })).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByRole('button', { name: /^All\s*2,412$/ })).toBeInTheDocument()
  }, 60000)

  it('empty: the columns, the empty message and both ways in', async () => {
    use('empty')
    show()
    expect(await screen.findByText('No students yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Import a spreadsheet' })).toHaveAttribute('href', '/academics/students/import')
    expect(screen.getByRole('link', { name: 'Admit one student' })).toHaveAttribute('href', '/academics/students/new')
    expect(screen.queryByText(/Needs review/)).not.toBeInTheDocument()
  })

  it('loading: no count and no empty message while the list is on its way', async () => {
    use('loading')
    show()
    expect(screen.getByRole('heading', { name: 'Students' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 100))
    expect(screen.queryByText('No students yet')).not.toBeInTheDocument()
    expect(screen.queryByText(/students ·/)).not.toBeInTheDocument()
  })

  it('error: says the list could not load and reads it again on Try again', async () => {
    use('error')
    show()
    expect(await screen.findByText("Students couldn't load")).toBeInTheDocument()
    expect(screen.queryByText('No students yet')).not.toBeInTheDocument()
    // The frame's error card stands alone: no count claiming none, no head actions.
    expect(screen.queryByText(/^0 students/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admit a student' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Import students' })).not.toBeInTheDocument()
    use('default')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('435 students · Second term')).toBeInTheDocument()
  })

  it('offline: says so instead of an error or an empty list', async () => {
    use('offline')
    show()
    expect(await screen.findByText("You're offline")).toBeInTheDocument()
    expect(screen.queryByText('No students yet')).not.toBeInTheDocument()
  })

  it('no-access: a parent gets the staff-only message and nothing is listed', async () => {
    use('no-access')
    show(at('Parent'))
    expect(await screen.findByText('Students is for school staff')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('a teacher sees their own classes as presets, with no Guardian-less admin actions', async () => {
    use('default')
    const mine = REVIEW_SCHOOL.students.filter((s) => (s.gradeKey === '7' && (s.section === 'A' || s.section === 'B')) || s.gradeKey === '8')
    server.use(http.get('*/academics/students', () => HttpResponse.json({ items: mine.map((s) => studentListItem(REVIEW_SCHOOL, s)), hasMore: false, total: mine.length })))
    show(at('Teacher'))
    expect(await screen.findByText('99 students in your 3 classes')).toBeInTheDocument()
    expect(await preset(/^My classes\s*99$/)).toBeInTheDocument()
    expect(await preset(/^Grade 7 B\s*36$/)).toBeInTheDocument()
    expect(await preset(/^Grade 7 A\s*27$/)).toBeInTheDocument()
    expect(await preset(/^Grade 8\s*36$/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admit a student' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('figure-students')).not.toBeInTheDocument()
  })

  it('a counselor gets the frame: status presets, All pressed, and no column the frame does not draw', async () => {
    use('default')
    show(at('Counselor'))
    expect(await preset(/^All\s*438$/)).toHaveAttribute('aria-pressed', 'true')
    expect(await preset(/^Needs review\s*4$/)).toBeInTheDocument()
    expect(nav.get().show).toBeUndefined()
    expect(screen.queryByRole('columnheader', { name: /Status|Emergency/ })).not.toBeInTheDocument()
  })

  it('on a phone, hands Admit to the top bar as its one filled button, in a short word (FS-7, kit .pact)', async () => {
    setPhone()
    use('default')
    show()
    expect(await screen.findByText('435 students · Second term')).toBeInTheDocument()
    const actions = getPageActions()?.actions ?? []
    expect(actions).toEqual([expect.objectContaining({ label: 'Admit a student', short: 'Admit', kind: 'filled' })])
    expect(screen.queryByRole('link', { name: /Admit/ })).not.toBeInTheDocument()
    actions[0].onPress()
    expect(nav.pushed).toEqual([expect.objectContaining({ to: '/students/new' })])
  })

  it("on a phone, the year's exits are read only once Left this year is asked for (request budget)", { timeout: 20000 }, async () => {
    setPhone()
    use('default')
    const asked: string[] = []
    const log = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname)
    server.events.on('request:start', log)
    try {
      show()
      expect(await screen.findByText('435 students · Second term')).toBeInTheDocument()
      await new Promise((r) => setTimeout(r, 100))
      expect(asked.filter((p) => p.endsWith('/movements'))).toEqual([])
      fireEvent.click(await preset(/^Left this year/))
      await waitFor(() => expect(asked.filter((p) => p.endsWith('/movements'))).toHaveLength(1))
      expect(await preset(/^Left this year\s*3$/)).toBeInTheDocument()
    } finally {
      server.events.removeListener('request:start', log)
    }
  })

  it('on a phone, a row pushes the record instead of a quick look', async () => {
    setPhone()
    use('default')
    nav.set({ q: AARAV.studentNumber })
    show()
    fireEvent.click(await screen.findByText('Aarav Thapa'))
    await waitFor(() => expect(nav.pushed).toEqual([expect.objectContaining({ to: '/students/$studentId' })]))
    expect(screen.queryByRole('complementary', { name: 'Quick look' })).not.toBeInTheDocument()
  })

  it('a 404 for the attendance include: reads the list without it and shows no rate (uat crash)', async () => {
    const asked: (string | null)[] = []
    const rows = REVIEW_SCHOOL.students.map((s) => {
      const { attendanceRate: _rate, ...row } = studentListItem(REVIEW_SCHOOL, s) as Record<string, unknown>
      return row
    })
    server.use(
      http.get('*/academics/students', ({ request }) => {
        const include = new URL(request.url).searchParams.get('include')
        asked.push(include)
        if (include?.includes('attendanceRate')) return HttpResponse.json({ statusCode: 404, message: 'Cannot GET' }, { status: 404 })
        return HttpResponse.json({ items: rows, hasMore: false, total: rows.length })
      }),
      ...academicsScenario('academics-students-list:default'),
    )
    nav.set({ q: AARAV.studentNumber })
    show()
    const grid = await screen.findByRole('grid')
    fireEvent.click(await within(grid).findByText('Aarav Thapa'))
    const look = await screen.findByRole('complementary', { name: 'Quick look' })
    expect(within(look).queryByText(/\d%/)).not.toBeInTheDocument()
    expect(within(grid).queryByText(/\d%/)).not.toBeInTheDocument()
    expect(screen.queryByText("Students couldn't load")).not.toBeInTheDocument()
    expect(asked.some((x) => x?.includes('attendanceRate'))).toBe(true)
    expect(asked.some((x) => !x?.includes('attendanceRate'))).toBe(true)
  })

  it('a null row, a row without a rate and a page without items: the list still renders (uat crash)', async () => {
    const aarav = { ...(studentListItem(REVIEW_SCHOOL, AARAV) as Record<string, unknown>), attendanceRate: null }
    let page = 0
    server.use(
      http.get('*/academics/students', () => {
        page += 1
        return page % 2 === 1
          ? HttpResponse.json({ items: [null, aarav, null], hasMore: true, lastEvaluatedKey: 'next', total: 1 })
          : HttpResponse.json({ hasMore: false })
      }),
      ...academicsScenario('academics-students-list:default'),
    )
    show()
    const grid = await screen.findByRole('grid')
    expect(await within(grid).findByText('Aarav Thapa')).toBeInTheDocument()
    expect(within(grid).queryByText(/\d%/)).not.toBeInTheDocument()
    expect(screen.queryByText("Students couldn't load")).not.toBeInTheDocument()
  })
})
