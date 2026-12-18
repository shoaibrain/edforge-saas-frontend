import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSyncExternalStore, type ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_SCHOOL, REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as {
  REVIEW_SCHOOL: { students: { id: string; gradeKey: string; section: string; roll: number; state: string; firstName: string }[] }
  REVIEW_IDS: { schoolId: string }
}
const { setPhone, setDesktop, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setDesktop: () => void; resetViewport: () => void }

const SCHOOL = REVIEW_IDS.schoolId
const AARAV = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 1)!

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), schoolToday: () => '2026-12-16' }))
const context = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }))
vi.mock('@edforge/config/school-context-channel', async () => ({
  ...(await vi.importActual<object>('@edforge/config/school-context-channel')),
  getSchoolContext: () => context,
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../stores/app.store', async () => ({
  ...(await vi.importActual<object>('../../../stores/app.store')),
  useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001',
}))

const nav = vi.hoisted(() => {
  let search: Record<string, unknown> = {}
  let studentId = ''
  const subs = new Set<() => void>()
  return {
    get: () => search,
    id: () => studentId,
    open: (id: string, next: Record<string, unknown> = {}) => {
      studentId = id
      search = next
      subs.forEach((f) => f())
    },
    set: (next: Record<string, unknown>) => {
      search = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined))
      subs.forEach((f) => f())
    },
    subscribe: (f: () => void) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    pushed: [] as { to: string }[],
  }
})
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _s, params: _p, ...rest }: { children: ReactNode; to: string; search?: unknown; params?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useParams: () => ({ studentId: nav.id() }),
  useSearch: () => useSyncExternalStore(nav.subscribe, nav.get),
  useNavigate: () => (o: { to: string; search?: Record<string, unknown> }) => {
    if (o.to === '/students/$studentId') nav.set(o.search ?? {})
    else nav.pushed.push(o)
  },
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))

import { StudentProfilePage } from '../$studentId'

const ADMIN = { id: 'u-admin', globalRole: 'TenantAdmin' }
const at = (role: string) => ({ id: `u-${role}`, globalRole: 'User', assignments: { [SCHOOL]: role } })

function show(user: object = ADMIN) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <StudentProfilePage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}
const use = (state: string) => server.use(...academicsScenario(`academics-students-record:${state}`))
const tab = (name: string) => screen.findByRole('tab', { name })

describe('Student record (AC-04) over the review school', () => {
  beforeAll(async () => {
    expect(SCHOOL).toBe('00000001-0000-4000-8000-000000000001')
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    nav.open(AARAV.id)
    nav.pushed.length = 0
    setDesktop()
  })
  afterEach(() => resetViewport())

  it('default: the name, the class line and the four tabs', async () => {
    use('default')
    show()
    expect(await screen.findByText('Grade 7 B · SMS-2081-0434 · Class teacher Sita Gurung')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Aarav Thapa' })).toBeInTheDocument()
    for (const name of ['Overview', 'Attendance', 'Results', 'Family and health']) expect(await tab(name)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Edit/ })).toBeInTheDocument()
    expect(screen.queryByText(/Roll/)).toBeNull()
  })

  it('overview: the term strip and the marks against the class', async () => {
    use('default')
    show()
    const strip = await screen.findByRole('img', { name: /^At school 95% of \d+ marked days this term: absent 3, late 3\.$/ })
    expect(strip).toBeInTheDocument()
    expect(await screen.findByText('First terminal exam · out of 100')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Mathematics: 91 of 100, class average 64' })).toBeInTheDocument()
    expect(screen.getByText(/Strongest in Mathematics: 27 above the class\./)).toBeInTheDocument()
    // The room arrives named ("Room 207"): the class line says it once.
    expect(screen.getByText(/· Room \d+/)).toBeInTheDocument()
    expect(screen.queryByText(/Room Room/)).not.toBeInTheDocument()
  })

  it('attendance: the absences with their reasons', async () => {
    use('default')
    show()
    fireEvent.click(await tab('Attendance'))
    expect(nav.get()).toMatchObject({ tab: 'attendance' })
    expect(await screen.findByText('Sick, guardian called')).toBeInTheDocument()
    expect(screen.getByText('Sick, guardian told the class teacher')).toBeInTheDocument()
  })

  it('results: GPA, rank and the subject table from the published card', async () => {
    use('default')
    nav.open(AARAV.id, { tab: 'results' })
    show()
    expect(await screen.findByText('3.45')).toBeInTheDocument()
    expect(screen.getByText(/6th in Grade 7 B/)).toBeInTheDocument()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Mathematics')).toBeInTheDocument()
    expect(within(table).getByText('91 / 100')).toBeInTheDocument()
  })

  it('family: guardian with Call, home, and health for the principal', async () => {
    use('default')
    nav.open(AARAV.id, { tab: 'family' })
    show(at('Principal'))
    expect(await screen.findByText('Mina Thapa')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Call/ }).length).toBeGreaterThan(0)
    expect(await screen.findByText('Peanuts')).toBeInTheDocument()
  })

  it('a teacher sees that there is a health note, not what it says', async () => {
    use('default')
    nav.open(AARAV.id, { tab: 'family' })
    show(at('Teacher'))
    expect(await screen.findByText('Aarav has a health note. The school nurse and the principal can read it.')).toBeInTheDocument()
    expect(screen.queryByText('Peanuts')).toBeNull()
  })

  it('an accountant gets no Results tab', async () => {
    use('default')
    show(at('Accountant'))
    await tab('Attendance')
    expect(screen.queryByRole('tab', { name: 'Results' })).toBeNull()
  })

  it('a parent sees no class teacher, no Edit and no Call', async () => {
    use('default')
    show(at('Parent'))
    expect(await screen.findByText(/^Grade 7.* · SMS-2081-0434$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Call/ })).toBeNull()
  })

  it('empty: a student no longer here offers the way back', async () => {
    use('empty')
    show()
    expect(await screen.findByRole('heading', { level: 2, name: "This student isn't here any more" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Back to Students/ }))
    expect(nav.pushed).toEqual([expect.objectContaining({ to: '/students' })])
  })

  it('loading: the record is busy', async () => {
    use('loading')
    show()
    expect(await screen.findByRole('status')).toHaveTextContent('Opening')
  })

  it('error: a retry', async () => {
    use('error')
    show()
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  it('needs-review: the reason and the fix', async () => {
    use('needs-review')
    show()
    expect(await screen.findByText('No guardian phone, so the school can\'t call the family.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a phone' })).toBeInTheDocument()
  })

  it('phone: Family reads short', async () => {
    setPhone()
    use('default')
    show()
    expect(await tab('Family')).toBeInTheDocument()
  })
})
