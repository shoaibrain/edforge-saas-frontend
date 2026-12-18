import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSyncExternalStore } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type HttpHandler } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as { academicsScenario: (name: string) => HttpHandler[] }
const { REVIEW_SCHOOL, REVIEW_IDS } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school`)) as {
  REVIEW_SCHOOL: {
    sections: { sectionId: string; section: string; grade: { key: string } }[]
    students: { id: string; gradeKey: string; section: string; roll: number; firstName: string }[]
  }
  REVIEW_IDS: { schoolId: string }
}
const { sectionAttendanceRange } = (await import(/* @vite-ignore */ `${ROOT}/fixtures/review-school-api`)) as {
  sectionAttendanceRange: (school: unknown, s: unknown, from: string, to: string) => { dates: { date: string; items: { studentId: string }[] }[] }
}

const SCHOOL = REVIEW_IDS.schoolId
const B7 = REVIEW_SCHOOL.sections.find((s) => s.grade.key === '7' && s.section === 'B')!
const AARAV = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 1)!
const OTHER = REVIEW_SCHOOL.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 2)!

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN, isSigningOut: () => false }))
const context = vi.hoisted(() => ({ schoolId: '00000001-0000-4000-8000-000000000001', schoolStatus: 'active', resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR' } }))
vi.mock('@edforge/config/school-context-channel', async () => ({
  ...(await vi.importActual<object>('@edforge/config/school-context-channel')),
  getSchoolContext: () => context,
  onSchoolChange: () => () => undefined,
}))

const nav = vi.hoisted(() => {
  let search: Record<string, unknown> = {}
  const subs = new Set<() => void>()
  return {
    get: () => search,
    set: (next: Record<string, unknown>) => {
      search = next
      subs.forEach((f) => f())
    },
    subscribe: (f: () => void) => {
      subs.add(f)
      return () => subs.delete(f)
    },
  }
})
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => useSyncExternalStore(nav.subscribe, nav.get),
  useNavigate: () => (o: { search?: Record<string, unknown> }) => {
    if (o.search) nav.set(o.search)
  },
}))

import FamilyClassroom from '../family'

const A = '/api/academics'
type Rec = { studentId: string; studentName?: string }
/** A server that answers too much: both pupils' records on the pupil's own read. The page must still show only its pupil. */
const leaky = http.get(`${A}/section-attendance/student/:studentId`, ({ request }) => {
  const url = new URL(request.url)
  const from = url.searchParams.get('startDate')
  const to = url.searchParams.get('endDate')
  if (!from || !to) return undefined
  const both = new Set([AARAV.id, OTHER.id])
  return HttpResponse.json(sectionAttendanceRange(REVIEW_SCHOOL, B7, from, to).dates.flatMap((d) => d.items.filter((r: Rec) => both.has(r.studentId))))
})
const use = (state: string, own: HttpHandler[] = []) => server.use(...own, ...academicsScenario(`academics-classes-classroom-stream:${state}`))

const seen: { path: string; search: string; role: string | null }[] = []
const log = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  seen.push({ path: url.pathname, search: url.search, role: request.headers.get('X-Role-Context') })
}

function show(persona: 'parent' | 'student' = 'parent', childId: string | null = AARAV.id) {
  const role = persona === 'parent' ? 'Parent' : 'Student'
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: { id: `u-${persona}`, globalRole: 'User', assignments: { [SCHOOL]: role } }, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <FamilyClassroom sectionId={B7.sectionId} persona={persona} childId={childId ?? undefined} back={{ label: 'Today', onPress: () => undefined }} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

const fullName = (st: { id: string }) => (REVIEW_SCHOOL.students as unknown as { id: string; fullName: string }[]).find((x) => x.id === st.id)!.fullName

describe('The family classroom under Today (AC-08, errata E-14)', () => {
  beforeAll(async () => {
    expect(SCHOOL).toBe(context.schoolId)
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T05:03:00.000Z'))
    nav.set({})
    seen.length = 0
    server.events.on('request:start', log)
  })
  afterEach(() => {
    server.events.removeListener('request:start', log)
    vi.useRealTimers()
  })

  it('parent: their child\'s class, no composer, no other child named', async () => {
    use('default')
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 7 B' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^See how .+ is doing$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
    expect(screen.queryByText(/^Taken by /)).toBeNull()
    expect(screen.queryByText(new RegExp(OTHER.firstName))).toBeNull()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull()
  })

  it('parent: Progress is their child\'s own', async () => {
    use('default')
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Progress' }))
    expect(nav.get()).toEqual({ view: 'progress' })
  })

  it('student: only the signed-in student, even when the server answers with another pupil too', async () => {
    use('default', [leaky])
    show('student', OTHER.id)
    expect(await screen.findByText(`${fullName(OTHER)}'s class`, { exact: false })).toBeInTheDocument()
    await screen.findByRole('button', { name: `See how ${fullName(OTHER)} is doing` })
    expect(screen.queryByText(new RegExp(fullName(AARAV)))).toBeNull()
    expect(screen.queryByText(new RegExp(AARAV.firstName))).toBeNull()
  })

  it('parent: only their child, even when the server answers with another pupil too', async () => {
    use('default', [leaky])
    show('parent', AARAV.id)
    expect(await screen.findByRole('button', { name: `See how ${fullName(AARAV)} is doing` })).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(fullName(OTHER)))).toBeNull()
    expect(screen.queryByText(new RegExp(OTHER.firstName))).toBeNull()
  })

  it.each([
    ['student', 'Student'],
    ['parent', 'Parent'],
  ] as const)('%s: every academics read says the role, and attendance is the pupil\'s own read', async (persona, role) => {
    use('default')
    show(persona, OTHER.id)
    await screen.findByRole('button', { name: `See how ${fullName(OTHER)} is doing` })
    const academics = seen.filter((r) => r.path.startsWith(A))
    expect(academics.length).toBeGreaterThan(0)
    for (const r of academics) expect(r.role, r.path).toBe(role)
    for (const r of seen.filter((x) => !x.path.startsWith(A))) expect(r.role, r.path).toBeNull()
    const own = academics.filter((r) => r.path === `${A}/section-attendance/student/${OTHER.id}`)
    expect(own.length).toBeGreaterThan(0)
    for (const r of own) expect(new URLSearchParams(r.search).get('sectionId')).toBe(B7.sectionId)
    // Never the whole class's register or the school's sections list.
    expect(academics.filter((r) => r.path === `${A}/section-attendance` || r.path === `${A}/sections`)).toEqual([])
    expect(academics.filter((r) => r.path === `${A}/students/${OTHER.id}/sections`).length).toBeGreaterThan(0)
  })

  it.each(['student', 'parent'] as const)('%s without a pupil id: the no-access state and no reads', async (persona) => {
    use('default', [leaky])
    show(persona, null)
    expect(await screen.findByText('Classes are for teaching staff')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(seen.filter((r) => r.path.startsWith(A))).toEqual([])
    expect(screen.queryByText(new RegExp(AARAV.firstName))).toBeNull()
    expect(screen.queryByText(new RegExp(OTHER.firstName))).toBeNull()
  })

  it('error: one error in place of the class', async () => {
    use('error')
    show()
    expect(await screen.findByText("This class couldn't load")).toBeInTheDocument()
  })

  it('no-access: the server refuses the class', async () => {
    use('no-access')
    show()
    expect(await screen.findByText('Classes are for teaching staff')).toBeInTheDocument()
  })
})
