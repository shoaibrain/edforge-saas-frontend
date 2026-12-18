/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'

const ROOT = '../../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as {
  academicsScenario: (name: string) => Parameters<SetupServerApi['use']>
}
const { setPhone, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; resetViewport: () => void }

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const who = vi.hoisted(() => ({ role: 'Principal', lead: true, view: true, flags: true }))
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search.value,
  Navigate: () => null,
  Link: ({ children, to, params }: { children: ReactNode; to: string; params?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((p, [k, v]) => p.replace(`$${k}`, v), to)}>{children}</a>
  ),
}))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return {
    usePermission: (_a: string, resource: string) => (resource === 'scheduling' ? who.view : true),
    useResourcePermissions: () => ({ create: who.lead, edit: who.lead, view: true }),
    useIsSchoolLead: () => who.lead,
    useAcadFlag: () => who.flags,
    ABACContext: createContext({
      get user() {
        return { id: 'user-1', globalRole: 'User', assignments: { [SCHOOL]: who.role }, schoolRoles: { [SCHOOL]: [who.role] } }
      },
      isFullAccess: false,
    }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))

import { ClassroomsModule } from '../../../../routes/classrooms/index'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ClassroomsModule />
    </QueryClientProvider>,
  )
}
const asked: string[] = []
const log = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname)
const scenario = (state: string) => server.use(...academicsScenario(`academics-classes-list:${state}`))

describe('Classes (AC-07) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T04:35:00.000Z'))
    Object.assign(who, { role: 'Principal', lead: true, view: true, flags: true })
    search.value = {}
    asked.length = 0
    server.events.on('request:start', log)
  })
  afterEach(() => {
    server.events.removeListener('request:start', log)
    cleanup()
    resetViewport()
    vi.useRealTimers()
  })

  it('default: one table grouped Pre-primary, then each grade with its count line', async () => {
    scenario('default')
    renderPage()
    const table = await screen.findByRole('grid', { name: 'Classes' })
    expect(screen.getByRole('heading', { name: 'Classes' })).toBeInTheDocument()
    const heads = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim())
    expect(heads).toEqual(expect.arrayContaining(['Class', 'Class teacher', 'Students', 'Attendance today']))
    const body = table.textContent ?? ''
    expect(body.indexOf('Pre-primary')).toBeGreaterThan(-1)
    expect(body.indexOf('Pre-primary')).toBeLessThan(body.indexOf('Grade 1'))
    expect(body).toMatch(/2 sections · \d+ students · 1 not marked/)
    expect(within(table).getByText('7 B')).toBeInTheDocument()
    expect(within(table).getAllByText('No class teacher').length).toBeGreaterThan(0)
    expect(screen.queryByRole('tab', { name: /Gradebook|Attendance/ })).not.toBeInTheDocument()
  })

  it("default: the term's line under the title, as the approved screen", async () => {
    scenario('default')
    renderPage()
    await screen.findByRole('grid', { name: 'Classes' })
    expect(await screen.findByText('Second term')).toBeInTheDocument()
  })

  it('empty: the columns stay and the page offers to add grades and sections', async () => {
    scenario('empty')
    renderPage()
    expect(await screen.findByText('No classes yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add grades and sections' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('empty on a phone: the empty block alone, without the column shape', async () => {
    setPhone()
    scenario('empty')
    renderPage()
    expect(await screen.findByText('No classes yet')).toBeInTheDocument()
    expect(screen.queryByText('Class teacher')).not.toBeInTheDocument()
  })

  it('loading: shows the loading list and no table', async () => {
    scenario('loading')
    renderPage()
    await waitFor(() => expect(document.querySelector('[data-list-state="loading"]')).not.toBeNull())
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('error: says the classes could not load and offers Try again', async () => {
    scenario('error')
    renderPage()
    expect(await screen.findByText("Classes couldn't load")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('offline: a read that cannot reach the server shows the error card, not a made-up list', async () => {
    scenario('offline')
    renderPage()
    expect(await screen.findByText("Classes couldn't load")).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('big: the large school still groups by grade', async () => {
    scenario('big')
    renderPage()
    const table = await screen.findByRole('grid', { name: 'Classes' })
    expect(table.textContent).toMatch(/Grade 10/)
  })

  it('no-access: a role without scheduling sees the lock and reads nothing', async () => {
    scenario('no-access')
    Object.assign(who, { role: 'Accountant', lead: false, view: false })
    renderPage()
    expect(screen.getByText('Classes are for teaching staff')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    await new Promise((r) => setTimeout(r, 50))
    expect(asked).toEqual([])
  })

  it("a lead's table never reads the signed-in user's staff link (request budget)", async () => {
    scenario('default')
    renderPage()
    await screen.findByRole('grid', { name: 'Classes' })
    expect(asked.filter((p) => /^\/users\/[^/]+$/.test(p.replace(/^\/api/, '')))).toEqual([])
  })

  it('counselor: no attendance column and no Remind', async () => {
    scenario('default')
    Object.assign(who, { role: 'Counselor', lead: false })
    renderPage()
    const table = await screen.findByRole('grid', { name: 'Classes' })
    const heads = within(table).getAllByRole('columnheader').map((c) => c.textContent?.trim())
    expect(heads).not.toContain('Attendance today')
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('teacher: cards for their own classes instead of the table', async () => {
    scenario('default')
    Object.assign(who, { role: 'Teacher', lead: false })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Your classes' })).toBeInTheDocument()
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
  })

  it('keeps the grading policies at ?tab=policies without a tab bar', () => {
    scenario('default')
    search.value = { tab: 'policies' }
    renderPage()
    expect(screen.getByRole('button', { name: /Classes/ })).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('on a phone, still one grouped list with the code first', async () => {
    setPhone()
    scenario('default')
    renderPage()
    expect(await screen.findByText('7 B')).toBeInTheDocument()
  })

  it('on a phone, hands Add a section to the top bar as its one filled button (FS-7)', async () => {
    setPhone()
    scenario('default')
    renderPage()
    expect(await screen.findByText('7 B')).toBeInTheDocument()
    const actions = getPageActions()?.actions ?? []
    expect(actions).toEqual([expect.objectContaining({ label: 'Add a section', short: 'Add section', kind: 'filled' })])
    expect(screen.queryByRole('button', { name: /Add section/ })).not.toBeInTheDocument()
    actions[0].onPress()
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/create' })
  })

  it.each([
    ['answers {}', () => HttpResponse.json({})],
    ['answers null rows', () => HttpResponse.json({ items: [null], hasMore: false })],
  ])('the courses read %s: the classes still list, no error state (uat crash, #1420)', async (_, answer) => {
    server.use(http.get('*/academics/courses', answer), ...academicsScenario('academics-classes-list:default'))
    renderPage()
    const table = await screen.findByRole('grid', { name: 'Classes' })
    expect(within(table).getByText('7 B')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
  })
})
