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
const aaravOnly = http.get(`${A}/section-attendance`, ({ request }) => {
  const url = new URL(request.url)
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  if (!from || !to) return undefined
  const range = sectionAttendanceRange(REVIEW_SCHOOL, B7, from, to)
  return HttpResponse.json({ ...range, dates: range.dates.map((d) => ({ ...d, items: d.items.filter((r) => r.studentId === AARAV.id) })) })
})
const use = (state: string, own: HttpHandler[] = []) => server.use(...own, ...academicsScenario(`academics-classes-classroom-stream:${state}`))

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: { id: 'u-parent', globalRole: 'User', assignments: { [SCHOOL]: 'Parent' } }, activeSchoolId: SCHOOL, isFullAccess: false } as never}>
        <FamilyClassroom sectionId={B7.sectionId} persona="parent" childId={AARAV.id} back={{ label: 'Today', onPress: () => undefined }} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

describe('The family classroom under Today (AC-08, errata E-14)', () => {
  beforeAll(async () => {
    expect(SCHOOL).toBe(context.schoolId)
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T05:03:00.000Z'))
    nav.set({})
  })
  afterEach(() => vi.useRealTimers())

  it('parent: their child\'s class, no composer, no other child named', async () => {
    use('default', [aaravOnly])
    show()
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 7 B' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^See how .+ is doing$/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give homework' })).toBeNull()
    expect(screen.queryByText(/^Taken by /)).toBeNull()
    expect(screen.queryByText(new RegExp(OTHER.firstName))).toBeNull()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull()
  })

  it('parent: Progress is their child\'s own', async () => {
    use('default', [aaravOnly])
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Progress' }))
    expect(nav.get()).toEqual({ view: 'progress' })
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
