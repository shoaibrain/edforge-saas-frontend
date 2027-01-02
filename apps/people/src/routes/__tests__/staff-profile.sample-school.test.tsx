/**
 * The Staff profile (design 2.0.2, people-staff-staff-profile) on the US sample school, as each
 * of the design's ten personas opens it on Wednesday, February 10, 2027: who sees the confidential
 * rows, who decides the waiting leave, who gets More and which items, who gets Ask for leave; each
 * page one level down (?state=), the left profile, loading, error and offline; the page saves
 * nothing of its own (FR-4 lives on the pages it opens). Every answer is the sample school's
 * (test-utils/mocks/sample-school.ts), validated against the published shapes.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { getResponse, type HttpHandler } from 'msw'
import type { ReactNode } from 'react'
import { credentialResponseSchema, leaveRequestResponseSchema, staffDirectoryItemSchema, staffResponseSchema, transportRouteResponseSchema, transportVehicleResponseSchema } from '@aibrains/shared-types'
import { initI18n } from '@edforge/i18n'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { getDockPlace } from '@edforge/config/dock-place'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { SAMPLE, sessionPersona, staffNamed } from '../../../../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { sampleProfileScenarios } from '../../../../../test-utils/mocks/people/sample-profile'

const SCHOOL = SAMPLE.school.id
const route = vi.hoisted(() => ({ params: {} as Record<string, string>, search: {} as Record<string, unknown>, navigate: vi.fn() }))
const world = vi.hoisted(() => ({ handlers: [] as unknown[], reads: [] as [string, Record<string, unknown> | undefined][] }))
/** Whether asking for leave is switched on for the school. */
const asking = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeature: (key: string) => key === 'acadStaffSelfLeave' && asking.on }))

/** A read answered by the sample school, for the app's reads and the kind hooks' alike. */
const sampleGet = vi.hoisted(() => async (url: string, params?: Record<string, unknown>) => {
  world.reads.push([url, params])
  const { getResponse: answer } = await import('msw')
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null) q.set(k, String(v))
    const res = await answer(world.handlers as HttpHandler[], new Request(`http://localhost/api${url}${q.size ? `?${q}` : ''}`), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`The sample school does not answer ${url}`)
    const body = await res.json()
    if (!res.ok) throw Object.assign(new Error(body?.message ?? 'failed'), { status: res.status, response: { status: res.status, data: body } })
    return body
})
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<object>()), apiGet: sampleGet }))
vi.mock('../../lib/api', () => {
  const write = vi.fn(async () => ({}))
  return { apiGet: sampleGet, apiPost: write, apiPatch: write, apiPut: write, apiDelete: write }
})
vi.mock('@tanstack/react-router', () => ({
  useParams: () => route.params,
  useSearch: () => route.search,
  useNavigate: () => route.navigate,
  useRouter: () => ({ buildLocation: (o: { to: string; params?: Record<string, string>; search?: Record<string, unknown> }) => ({ publicHref: `/people${o.to.replace('$staffId', o.params?.staffId ?? '')}${o.search && Object.keys(o.search).length ? `?${new URLSearchParams(o.search as Record<string, string>)}` : ''}` }) }),
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL, useAppStore: () => ({}) }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: SAMPLE.tenant.archetype }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import StaffProfilePage from '../staff/profile'

/** The design's personas and the sample school's ids for them. */
const PERSONA: Record<string, string> = { vp: 'vice-principal' }
const CLAIRE = staffNamed('Claire Greene')

function abacFor(persona: string): ABACContextValue {
  const { persona: p, isAdmin, schoolRole } = sessionPersona(PERSONA[persona] ?? persona)
  return {
    user: { id: p.userId, email: `${p.firstName}@alderridge.example`, name: `${p.firstName} ${p.lastName}`, globalRole: isAdmin ? 'TenantAdmin' : 'StandardUser', tenantId: SAMPLE.tenant.id, assignments: schoolRole ? { [SCHOOL]: schoolRole as never } : {} },
    activeSchoolId: SCHOOL,
  }
}

function openAs(persona: string, opts: { who?: string; state?: string; scenario?: string } = {}) {
  // The capture's handlers for the state, so a person's own page reads the year the design draws.
  world.handlers = [...sampleProfileScenarios[opts.scenario ?? 'people-staff-staff-profile:default'], ...sampleSchoolHandlers({ persona: PERSONA[persona] ?? persona, drawn: true })]
  route.params = { staffId: (opts.who ? staffNamed(opts.who) : CLAIRE).id }
  route.search = opts.state ? { state: opts.state } : {}
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <ABACContext.Provider value={abacFor(persona)}>
      <QueryClientProvider client={client}>
        <StaffProfilePage />
      </QueryClientProvider>
    </ABACContext.Provider>,
  )
}

/** The page once its reads have answered. */
async function settled() {
  await screen.findByRole('heading', { level: 1 })
  for (let i = 0; i < 8; i++) await act(() => new Promise((r) => setTimeout(r, 5)))
}
const group = (name: string) => screen.getByRole('region', { name })
const rowTexts = (name: string) => within(group(name)).getAllByText(/./, { selector: 'span.block' }).map((e) => e.textContent)
/** The Record rows, in order: its list, the papers' own row and Sign-in share one surface. */
const recordTexts = () => {
  const parts: Element[] = []
  for (let at: Element | null = group('Record'); at; at = at.nextElementSibling) parts.push(at)
  return parts.flatMap((part) => [...part.querySelectorAll('span.block, .ed-cap > b, .ed-cap > small')].map((e) => e.textContent))
}
const contactTiles = () => screen.queryAllByRole('group', { name: /^Contact / })[0] ?? null

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(SAMPLE.now.iso))
  route.navigate.mockReset()
  broadcastSchoolChange(SCHOOL, 'active', { ...SYSTEM_DEFAULTS, timezone: SAMPLE.school.timeZone, calendarSystem: 'gregorian', dateFormat: 'MM/DD/YYYY' })
})
afterEach(() => {
  cleanup()
  resetSchoolContext()
  vi.useRealTimers()
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true })
  // React Query's online manager heard the offline event too.
  onlineManager.setOnline(true)
})

describe('the classes a person teaches', () => {
  const classReads = () => world.reads.filter(([url, params]) => url === '/academics/sections' && params?.teacherId === CLAIRE.id).map(([, params]) => params)

  it.each(['principal', 'vp', 'teacher', 'admin'])('names the chosen school for the %s', async (persona) => {
    world.reads = []
    openAs(persona)
    await vi.waitFor(() => expect(classReads().length).toBeGreaterThan(0))
    for (const params of classReads()) expect(params).toHaveProperty('schoolId', SCHOOL)
  })
})

describe('the sample school answers in the published shapes', () => {
  const get = async (persona: string | undefined, path: string) => {
    const res = await getResponse(sampleSchoolHandlers({ persona, drawn: true }), new Request(`http://localhost/api${path}`), { baseUrl: 'http://localhost' })
    return res!.json()
  }
  it('the record to leaders and the person, the directory projection to a colleague', async () => {
    for (const persona of ['admin', 'principal', 'vice-principal', 'teacher']) staffResponseSchema.parse(await get(persona, `/staff/${CLAIRE.id}`))
    for (const persona of ['accountant', 'counselor', 'warden', 'staff', 'nurse', 'driver']) {
      const body = await get(persona, `/staff/${CLAIRE.id}`)
      expect(staffDirectoryItemSchema.parse(body)).toMatchObject({ projection: 'directory' })
      expect(body).not.toHaveProperty('phone')
      expect(body).not.toHaveProperty('emergencyContacts')
      expect(body).not.toHaveProperty('addresses')
    }
  })
  it('papers, leave and routes', async () => {
    const papers = (await get('admin', `/staff/${CLAIRE.id}/credentials`)).items
    expect(papers.map((p: unknown) => credentialResponseSchema.parse(p).name)).toEqual(['Teaching license', 'Bachelor’s degree'])
    for (const l of (await get('admin', `/staff/${CLAIRE.id}/leave`)).items) leaveRequestResponseSchema.parse(l)
    const routes = (await get('admin', '/academics/transport/routes')).items.map((r: unknown) => transportRouteResponseSchema.parse(r))
    const driven = routes.find((r: { driverStaffId?: string }) => r.driverStaffId === staffNamed('Robert Turner').id)
    const vehicles = (await get('admin', '/academics/transport/vehicles')).items.map((v: unknown) => transportVehicleResponseSchema.parse(v))
    expect(vehicles.find((v: { vehicleId: string }) => v.vehicleId === driven?.vehicleId)?.label).toBe('Bus 2')
  })
})

describe('Claire Greene, as each persona opens her page', () => {
  it('admin: everything, waiting leave to decide, More with Edit first, Sign-in', async () => {
    openAs('admin')
    await settled()
    expect(screen.getByRole('heading', { level: 1, name: 'Claire Greene' })).toBeInTheDocument()
    expect(screen.getByText('Teacher · Upper School')).toBeInTheDocument()
    expect(screen.getByText('In today, 8:35 AM')).toBeInTheDocument()
    expect(within(contactTiles()!).getAllByRole('link').map((l) => l.textContent)).toEqual(['Call', 'Email'])
    expect(within(contactTiles()!).getByText('Message')).toBeInTheDocument()
    expect(rowTexts('Needs attention')).toEqual(['Claire asked for Thursday, Feb 18 off', 'Personal · 1 school day · asked today', 'Her teaching license runs out Mar 23', 'Six weeks from today'])
    expect(rowTexts('Work')).toEqual(['Teaches', '5 classes · homeroom teacher of 8 B', 'Leave', '7 days taken · Mar 23 to 25 next'])
    expect(rowTexts('Contact')).toEqual(['Phone and home', '(970) •••-0118 · 18 Meadow Lane, Ridgeton'])
    expect(recordTexts()).toEqual(['Details', 'Here since 2019–20 · staff no. AR-0030', 'Papers', 'Teaching license and 3 more', 'Sign-in', 'Has a login · claire.greene@alderridge.example'])
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    // Claire has a login, so Give a login is not offered (the server refuses a second one).
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Edit details', 'Record leave', 'Print ID card'])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Record leave' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/leave', search: { rec: true, who: CLAIRE.id } })
    expect(screen.getByRole('link', { name: /Claire asked for Thursday, Feb 18 off/ })).toHaveAttribute('href', expect.stringContaining('/people/leave?sel='))
    expect(screen.queryByRole('button', { name: 'Ask for leave' })).not.toBeInTheDocument()
  })

  it('principal: the same, without Sign-in', async () => {
    openAs('principal')
    await settled()
    expect(rowTexts('Needs attention')[0]).toBe('Claire asked for Thursday, Feb 18 off')
    expect(recordTexts()).toEqual(['Details', 'Here since 2019–20 · staff no. AR-0030', 'Papers', 'Teaching license and 3 more'])
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Edit details', 'Record leave', 'Print ID card'])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/staff/$staffId/edit', params: { staffId: CLAIRE.id } })
  })

  it('vice principal: reads everything, decides nothing, no More', async () => {
    openAs('vp')
    await settled()
    expect(rowTexts('Needs attention')).toEqual(['Her teaching license runs out Mar 23', 'Six weeks from today'])
    expect(within(contactTiles()!).getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:9705550118')
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    expect(recordTexts()).not.toContain('Sign-in')
  })

  it('teacher (Claire herself): Ask for leave, her own waiting leave and license, no contact row, no More', async () => {
    openAs('teacher')
    await settled()
    expect(contactTiles()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask for leave' })).toBeInTheDocument()
    expect(rowTexts('Needs attention')).toEqual(['Your Feb 18 leave is waiting', 'Personal · Margaret Whitfield decides it', 'Your teaching license runs out Mar 23', 'Six weeks from today'])
    expect(screen.getByRole('link', { name: /Your Feb 18 leave is waiting/ })).toHaveAttribute('href', `/people/staff/${CLAIRE.id}?state=leave`)
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    expect(recordTexts()).toEqual(['Details', 'Here since 2019–20 · staff no. AR-0030', 'Papers', 'Teaching license and 3 more'])
    expect(getDockPlace()).toMatchObject({ shape: 'record', kind: 'Staff', self: true, more: [] })
    expect(Object.keys(getDockPlace()!.jobs ?? {})).toEqual(['Ask for leave'])
  })

  it.each(['accountant', 'counselor', 'warden', 'staff', 'nurse', 'driver'])('%s: a colleague reads the directory (Teaches, work email) and is told nothing is hidden', async (persona) => {
    openAs(persona)
    await settled()
    expect(screen.queryByText(/In today/)).not.toBeInTheDocument()
    expect(within(contactTiles()!).queryByRole('link', { name: 'Call' })).not.toBeInTheDocument()
    expect(within(contactTiles()!).getByRole('link', { name: 'Email' })).toHaveAttribute('href', 'mailto:claire.greene@alderridge.example')
    expect(screen.queryByRole('region', { name: 'Needs attention' })).not.toBeInTheDocument()
    expect(rowTexts('Work')).toEqual(['Teaches', '5 classes · homeroom teacher of 8 B'])
    expect(rowTexts('Contact')).toEqual(['Work email', 'claire.greene@alderridge.example'])
    expect(screen.queryByRole('region', { name: 'Record' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    expect(screen.queryByText(/hidden|can't see|not allowed/i)).not.toBeInTheDocument()
  })

  it('teacher: Ask for leave opens the request sheet', async () => {
    openAs('teacher')
    await userEvent.click(await screen.findByRole('button', { name: 'Ask for leave' }))
    expect(await screen.findByRole('dialog', { name: 'Ask for leave' })).toBeInTheDocument()
  })

  it('teacher, with asking not switched on: no button and no dock job that would do nothing', async () => {
    asking.on = false
    openAs('teacher')
    await screen.findByRole('heading', { level: 1, name: 'Claire Greene' })
    await screen.findByText(/Your Feb 18 leave is waiting/)
    expect(screen.queryByRole('button', { name: 'Ask for leave' })).not.toBeInTheDocument()
    expect(getDockPlace()!.jobs ?? {}).toEqual({})
    asking.on = true
  })

  it('a colleague asking for a confidential page gets the home', async () => {
    openAs('accountant', { state: 'contact' })
    await settled()
    expect(screen.getByRole('heading', { level: 1, name: 'Claire Greene' })).toBeInTheDocument()
    expect(screen.queryByText('In an emergency')).not.toBeInTheDocument()
  })
})

describe('the other three people, and their own pages', () => {
  it('office (Nathan Lawson, as admin): his job and leave, no Teaches, and a way to his first paper', async () => {
    openAs('admin', { who: 'Nathan Lawson' })
    await settled()
    expect(screen.getByText('Office assistant · Office')).toBeInTheDocument()
    expect(screen.getByText('In today, 8:38 AM')).toBeInTheDocument()
    expect(rowTexts('Work')).toEqual(['Leave', '1 day taken · nothing coming up'])
    expect(rowTexts('Contact')).toEqual(['Phone and home', '(970) •••-0144 · 4 Elm Court, Ridgeton'])
    expect(recordTexts()).toEqual(['Details', 'Here since 2024–25 · staff no. AR-0008', 'Papers', 'No papers on file for Nathan yet', 'Sign-in', 'Has a login · nathan.lawson@alderridge.example'])
  })

  it('nurse (Grace Holloway, as admin)', async () => {
    openAs('admin', { who: 'Grace Holloway' })
    await settled()
    expect(screen.getByText('School nurse · Student care')).toBeInTheDocument()
    expect(screen.getByText('In today, 7:50 AM')).toBeInTheDocument()
    expect(rowTexts('Work')).toEqual(['Leave', '3 days taken · Feb 25 to 26 next'])
    expect(rowTexts('Contact')).toEqual(['Phone and home', '(970) •••-0162 · 9 Pine Hollow Road, Ridgeton'])
  })

  it('driver (Robert Turner, as admin): Bus 2, and the license that runs out in 13 days', async () => {
    openAs('admin', { who: 'Robert Turner' })
    await settled()
    expect(screen.getByText('Driver · Bus 2')).toBeInTheDocument()
    expect(rowTexts('Needs attention')).toEqual(['His driver’s license runs out Feb 23', 'In 13 days · bring the renewed one to the office'])
    expect(rowTexts('Work')).toEqual(['Bus 2', 'Leave', '1 day taken · nothing coming up'])
    expect(recordTexts()).toContain('Driver’s license and 4 more')
  })

  it.each([
    ['staff', 'Nathan Lawson'],
    ['nurse', 'Grace Holloway'],
    ['driver', 'Robert Turner'],
  ])('%s opens their own page: Ask for leave, their own rows', async (persona, who) => {
    openAs(persona, { who })
    await settled()
    expect(screen.getByRole('heading', { level: 1, name: who })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask for leave' })).toBeInTheDocument()
    expect(contactTiles()).not.toBeInTheDocument()
    expect(rowTexts('Work')).toContain('Leave')
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    if (persona === 'driver') expect(rowTexts('Needs attention')[0]).toBe('Your driver’s license runs out Feb 23')
  })
})

describe('one level down (?state=)', () => {
  it('teaches: one row a class, each opening it in Academics', async () => {
    openAs('admin', { state: 'teaches' })
    await settled()
    expect(screen.getByRole('heading', { level: 1, name: 'Teaches' })).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'Teaches' })).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual(['Grade 8 AScience · 17 students', 'Grade 8 BMath · homeroom · 17 students', 'Grade 9 BMath · 17 students', 'Grade 10 AMath and Science · 18 students', 'Grade 11 AMath · 18 students'])
    expect(rows[0]).toHaveAttribute('href', expect.stringMatching(/^\/academics\/classrooms\//))
    expect(screen.getByText('Each opens the class in Academics.')).toBeInTheDocument()
    expect(getDockPlace()?.back?.label).toBe('Claire Greene')
  })

  it('leave: waiting, coming up and taken this year; the decider is pointed to Today or Leave', async () => {
    openAs('admin', { state: 'leave' })
    await settled()
    expect(rowTexts('Waiting')).toEqual(['Personal leave, Thursday, Feb 18', '1 school day · asked today'])
    expect(screen.getByText('You decide it from Today or Leave.')).toBeInTheDocument()
    expect(within(group('Coming up')).getByText('Annual leave')).toBeInTheDocument()
    expect(within(group('Coming up')).getByText('Mar 23 to 25 · approved')).toBeInTheDocument()
    expect(within(group('Taken this year')).getAllByText(/to/).map((e) => e.textContent)).toEqual(['Feb 2 to 4', 'Dec 14 to 17'])
  })

  it('leave, as Claire: Margaret Whitfield decides it, and the row is still', async () => {
    openAs('teacher', { state: 'leave' })
    await settled()
    expect(screen.getByText('Margaret Whitfield decides it.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Personal leave/ })).not.toBeInTheDocument()
    // On the leave page the job is the dock's; the desktop head is the home's alone.
    expect(Object.keys(getDockPlace()!.jobs ?? {})).toEqual(['Ask for leave'])
  })

  it('leave, office: taken this year and nothing waiting or coming up', async () => {
    openAs('staff', { who: 'Nathan Lawson', state: 'leave' })
    await settled()
    expect(rowTexts('Taken this year')).toEqual(['Personal', 'Jan 19'])
    expect(screen.getByText('Nothing is waiting or coming up.')).toBeInTheDocument()
    expect(screen.getByText('Ask for leave from your Leave page.')).toBeInTheDocument()
  })

  it('contact: work email, mobile, home and the emergency contact; who sees it', async () => {
    openAs('admin', { state: 'contact' })
    await settled()
    expect(rowTexts('Contact')).toEqual(['Work email', 'claire.greene@alderridge.example', 'Mobile', '(970) •••-0118', 'Home', '18 Meadow Lane, Ridgeton'])
    expect(rowTexts('In an emergency')).toEqual(['Christian Anderson', 'Husband · (970) •••-0130'])
    expect(screen.getByText("Only the school's leaders, an organization admin and Claire see this page.")).toBeInTheDocument()
  })

  it('details: role, department, here since and staff number', async () => {
    openAs('admin', { state: 'details' })
    await settled()
    expect(rowTexts('Work')).toEqual(['Role', 'Teacher · Math', 'Department', 'Upper School', 'Here since', '2019–20 · 8 years', 'Staff number', 'AR-0030'])
  })
})

describe('the page states', () => {
  it('left: a calm record with no tiles, More or nags', async () => {
    openAs('admin', { scenario: 'people-staff-staff-profile:left' })
    await settled()
    expect(screen.getByText('Left the school')).toBeInTheDocument()
    expect(contactTiles()).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Needs attention' })).not.toBeInTheDocument()
    expect(recordTexts()).toEqual(['Details', '2019–20 to 2026–27 · staff no. AR-0030', 'Papers', 'Teaching license and 3 more', 'Sign-in', 'Closed on Jan 1'])
    expect(within(group('Record')).queryAllByRole('link')).toHaveLength(0)
    expect(within(group('Record')).queryAllByRole('button')).toHaveLength(0)
  })

  it('left, leave page: no leave is open', async () => {
    openAs('admin', { scenario: 'people-staff-staff-profile:left', state: 'leave' })
    await settled()
    expect(screen.getByText('No leave is open. Her record of leave stays here.')).toBeInTheDocument()
  })

  it('loading: the kit record frame says what is opening', async () => {
    openAs('admin', { scenario: 'people-staff-staff-profile:loading' })
    expect(await screen.findByRole('status')).toHaveTextContent('Opening the profile…')
  })

  it('error: what did not load, nothing lost, Try again reads again', async () => {
    openAs('admin', { scenario: 'people-staff-staff-profile:error' })
    expect(await screen.findByRole('heading', { name: "Couldn't load this profile" })).toBeInTheDocument()
    expect(screen.getByText('Check your connection and try again. Nothing you saved is lost.')).toBeInTheDocument()
    world.handlers = sampleSchoolHandlers({ persona: 'admin', drawn: true })
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Claire Greene' })).toBeInTheDocument()
  })

  it('offline: the one fresh line over the page as it was read', async () => {
    openAs('admin')
    await settled()
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false })
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(await screen.findByText(/^No internet · as of .* · you can’t make changes until you’re back online$/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Claire Greene' })).toBeInTheDocument()
  })

  it('FR-4: the profile saves nothing itself, so it draws no save line or Try again', async () => {
    openAs('admin')
    await settled()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/couldn.t save/i)).not.toBeInTheDocument()
  })
})

describe('papers (documents/staff-papers)', () => {
  const papers = (persona: string, who: string, state = 'default') => openAs(persona, { who, state: 'papers', scenario: `final-documents-staff-papers:${state}` })
  const shelf = async () => within(await screen.findByRole('group', { name: 'Papers' })).getAllByRole('button').map((b) => b.querySelector('b')?.textContent)
  const addJob = () => (getDockPlace() as { jobs?: Record<string, unknown> } | null)?.jobs?.['Add a paper']

  it('leads a leader with the license that runs out and says why it matters', async () => {
    papers('admin', 'Robert Turner')
    expect(await screen.findByText('Robert’s driver’s license runs out on Feb 23, in 13 days. He drives Bus 2 every school day.')).toBeInTheDocument()
    expect(await shelf()).toEqual(['Driver’s license', 'Social Security card', 'Appointment letter', 'High school diploma', 'Photo'])
    expect(addJob()).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete this paper' })).toBeInTheDocument()
  })

  it('lets a teacher read their own papers and sends them to the office to change one', async () => {
    papers('teacher', 'Claire Greene')
    expect(await screen.findByText('To add or change a paper, ask the office.')).toBeInTheDocument()
    expect(screen.getByText(/^Your teaching license runs out on Mar 23, in 41 days\. Renew it with the state/)).toBeInTheDocument()
    expect(addJob()).toBeFalsy()
    expect(screen.queryByRole('button', { name: /Delete|Add/ })).toBeNull()
    // Opened by itself, so the way back is Today, not a profile they never saw.
    expect(getDockPlace()).toMatchObject({ back: { label: 'Today', href: '/home' } })
  })

  it('never shows a vice principal the appointment letter', async () => {
    papers('vp', 'Robert Turner')
    expect(await shelf()).not.toContain('Appointment letter')
    expect(addJob()).toBeTruthy()
  })

  it('shows a colleague no more than a photo', async () => {
    papers('nurse', 'Robert Turner')
    await settled()
    expect(screen.queryByText(/license/i)).toBeNull()
    expect(screen.queryByText(/Social Security/)).toBeNull()
  })

  it('says the school keeps papers at the office when they are off', async () => {
    papers('admin', 'Robert Turner', 'off')
    expect(await screen.findByText('This school keeps staff papers at the office')).toBeInTheDocument()
    expect(addJob()).toBeFalsy()
  })

  it('a renewed license needs an end date later than the one on file', async () => {
    const { container } = papers('admin', 'Robert Turner')
    await shelf()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'renewed.pdf', { type: 'application/pdf' }))
    expect(await screen.findByRole('heading', { name: 'Add a paper for Robert' })).toBeInTheDocument()
    expect(screen.getByLabelText(/License number/)).toHaveValue('06-045-1234')
    expect(screen.getByRole('button', { name: 'Add renewed license' })).toBeDisabled()
  })
})
