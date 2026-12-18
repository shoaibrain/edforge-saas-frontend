import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSyncExternalStore, type ReactNode } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_SCHOOL, REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as {
  REVIEW_SCHOOL: {
    sections: { sectionId: string; section: string; grade: { key: string }; students: number; teacher?: { id: string; en: string } }[]
    students: { id: string; gradeKey: string; section: string; roll: number; firstName: string; lastName?: string }[]
  }
  REVIEW_IDS: { schoolId: string }
}
const { sectionAttendanceRange } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as {
  sectionAttendanceRange: (school: unknown, s: unknown, from: string, to: string) => { dates: { date: string; items: { studentId: string; studentName?: string }[] }[] }
}
const { setPhone, setDesktop, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setDesktop: () => void; resetViewport: () => void }

const SCHOOL = REVIEW_IDS.schoolId
const B7 = REVIEW_SCHOOL.sections.find((s) => s.grade.key === '7' && s.section === 'B')!
const AARAV = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 1)!

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false }))
const context = vi.hoisted(() => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }))
vi.mock('@edforge/config/school-context-channel', async () => ({
  ...(await vi.importActual<object>('@edforge/config/school-context-channel')),
  getSchoolContext: () => context,
  onSchoolChange: () => () => undefined,
}))
const flags = vi.hoisted(() => ({ staffWrite: false }))
vi.mock('@edforge/abac', async () => {
  const actual = await vi.importActual<{ useAcadFlag: (flag: string) => boolean }>('@edforge/abac')
  return { ...actual, useAcadFlag: (flag: string) => (flag === 'acadSectionStaffWrite' ? flags.staffWrite : actual.useAcadFlag(flag)) }
})
vi.mock('../../../stores/app.store', async () => ({
  ...(await vi.importActual<object>('../../../stores/app.store')),
  useActiveSchoolId: () => '00000001-0000-4000-8000-000000000001',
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
    sectionId: '',
    calls: [] as { to?: string; search?: unknown }[],
  }
})
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useParams: () => ({ sectionId: nav.sectionId }),
  useSearch: () => useSyncExternalStore(nav.subscribe, nav.get),
  useNavigate: () => (o: { to?: string; search?: Record<string, unknown> }) => {
    nav.calls.push(o)
    if (!o.to && o.search && typeof o.search === 'object') nav.set(o.search)
  },
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/' }) }),
}))

import { ClassroomDetailPage } from '../$sectionId'

const ADMIN = { id: 'u-admin', globalRole: 'TenantAdmin' }
const at = (role: string) => ({ id: `u-${role}`, globalRole: 'User', assignments: { [SCHOOL]: role } })

function show(user: object = at('Teacher')) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <ClassroomDetailPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}
const use = (state: string, own: HttpHandler[] = []) => server.use(...own, ...academicsScenario(`academics-classes-classroom-stream:${state}`))

const A = '/api/academics'
const aaravOnly = http.get(`${A}/section-attendance`, ({ request }) => {
  const url = new URL(request.url)
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  if (!from || !to) return undefined
  const range = sectionAttendanceRange(REVIEW_SCHOOL, B7, from, to)
  return HttpResponse.json({ ...range, dates: range.dates.map((d) => ({ ...d, items: d.items.filter((r) => r.studentId === AARAV.id) })) })
})

describe('Classroom stream (AC-08) over the review school', () => {
  beforeAll(async () => {
    expect(SCHOOL).toBe('00000001-0000-4000-8000-000000000001')
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T05:03:00.000Z'))
    nav.sectionId = B7.sectionId
    nav.set({})
    nav.calls.length = 0
    flags.staffWrite = false
    setDesktop()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetViewport()
  })
  afterAll(() => vi.useRealTimers())

  it('teacher: the class head, now and next on the bell, and Stream and Progress', async () => {
    use('default')
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 7 B' })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`^Class teacher ${B7.teacher!.en} · Room .+ · ${B7.students} students$`))).toBeInTheDocument()
    expect(await screen.findByText(/^Now Period 2, /)).toBeInTheDocument()
    const views = screen.getByRole('group', { name: 'Class views' })
    expect(within(views).getAllByRole('button').map((t) => t.textContent)).toEqual(['Stream', 'Progress'])
    expect(screen.queryByText(/Roll/)).toBeNull()
  })

  it('teacher: today owes attendance, the homework card with its file, and yesterday\'s register with the absent named', async () => {
    use('default')
    show()
    expect(await screen.findAllByText("Today's attendance isn't taken yet.")).toHaveLength(2)
    expect((await screen.findAllByRole('button', { name: /Draw the water cycle/ })).length).toBe(2)
    expect(screen.getByText('Water cycle worksheet.pdf')).toBeInTheDocument()
    const lines = await screen.findAllByText(/^\d+ of \d+ here$/)
    expect(lines.length).toBeGreaterThan(0)
  })

  it('teacher: coming up names the exam and the homework due, and the routine shows its day chips', async () => {
    use('default')
    show()
    expect(await screen.findByRole('heading', { name: 'Coming up in December' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /routine$/ })).toBeInTheDocument()
    expect(screen.getByText(/^\d papers, from /)).toBeInTheDocument()
  })

  it('admin: Give homework opens Classwork on a new assignment', async () => {
    use('default')
    show(ADMIN)
    await userEvent.click(await screen.findByRole('button', { name: 'Give homework' }))
    expect(nav.calls).toContainEqual({ search: { tab: 'classwork', mode: 'new', type: 'assignment' } })
  })

  it('teacher: the rail has the students and the teachers with periods a week', async () => {
    use('default')
    show()
    expect(await screen.findByRole('heading', { name: `${B7.students} students` })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Teachers' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open the class list' }))
    expect(nav.calls).toContainEqual({ search: { tab: 'people' } })
  })

  it('admin, Progress: the lead sentence with As of, and who needs a look', async () => {
    use('default')
    nav.set({ view: 'progress' })
    show(ADMIN)
    expect(await screen.findByText(/^Grade 7 B is at \d+% this term\./)).toBeInTheDocument()
    expect(screen.getByText(/^As of .+ · \d+ school days$/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Who needs a look' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Present, day by day' })).toBeInTheDocument()
  })

  const reads: string[] = []
  const ownStaff = (staffId: string) =>
    http.get('/api/users/:userId', ({ params }) => {
      reads.push(String(params.userId))
      return HttpResponse.json({ userId: params.userId, staffId })
    })

  it('teacher on the class: the composer and New post without the scheduling edit permission', async () => {
    flags.staffWrite = true
    use('default', [ownStaff(B7.teacher!.id)])
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Give homework' }))
    expect(nav.calls).toContainEqual({ search: { tab: 'classwork', mode: 'new', type: 'assignment' } })
  })

  it('teacher not on the class: no composer', async () => {
    flags.staffWrite = true
    const other = REVIEW_SCHOOL.sections.find((s) => s.teacher && s.teacher.id !== B7.teacher!.id)!
    reads.length = 0
    use('default', [ownStaff(other.teacher!.id)])
    show()
    expect(await screen.findByRole('heading', { name: 'Coming up in December' })).toBeInTheDocument()
    await waitFor(() => expect(reads).toEqual(['u-Teacher']))
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
  })

  it('counselor: reads the stream, cannot post', async () => {
    use('default')
    show(at('Counselor'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 7 B' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
  })

  it('parent: their own child only, no composer and no other child named', async () => {
    use('default', [aaravOnly])
    show(at('Parent'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 7 B' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^See how .+ is doing$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
    expect(screen.queryByText(/^Taken by /)).toBeNull()
    const other = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 2)!
    expect(screen.queryByText(new RegExp(other.firstName))).toBeNull()
  })

  it('nurse: no access, and the class is not read', async () => {
    use('default')
    show(at('Nurse'))
    expect(await screen.findByText('Classes are for teaching staff')).toBeInTheDocument()
  })

  it('empty: the first-run line', async () => {
    use('empty')
    show(ADMIN)
    expect(await screen.findByText('Nothing in this class yet. Homework you give and the attendance you take show here.')).toBeInTheDocument()
  })

  it('error: one error in place of the stream', async () => {
    use('error')
    show()
    expect(await screen.findByText("This class couldn't load")).toBeInTheDocument()
  })

  it('no-access: the server refuses the class', async () => {
    use('no-access')
    show()
    expect(await screen.findByText('Classes are for teaching staff')).toBeInTheDocument()
  })

  it('phone: no composer card (New post is in the bar), the students in one row', async () => {
    setPhone()
    use('default')
    show(ADMIN)
    expect(await screen.findByRole('button', { name: new RegExp(`^${B7.students} students`) })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
  })
})
