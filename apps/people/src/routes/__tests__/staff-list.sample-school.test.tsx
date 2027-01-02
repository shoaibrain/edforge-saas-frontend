/**
 * People › Staff (design 2.0.1, people-staff-staff) on the US sample school, Alder Ridge, on its
 * sample day (Wednesday, February 10, 2027 at 10:48 AM): 48 staff, 44 in, 3 away, 1 not marked,
 * each class of the people who aren't in covered but Paige Lawson's Art, 6 A, in Period 2.
 * Each of the ten personas signs in through the real ABAC context, and the page reads the sample
 * school over MSW. Leaders (admin, principal, vice principal) get the Today card, the day's
 * presets and exact times; the admin alone gets Can't sign in; everyone else gets the directory
 * with coarse Active words and never a time, attendance or a login state (D-19, R-64).
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, waitFor, render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import type { StaffAttendanceEntryDto } from '@aibrains/shared-types'
import { SAMPLE, samplePersona } from '../../../../../test-utils/fixtures/sample-school'
import { staffAttendanceDay } from '../../../../../test-utils/fixtures/sample-school/day'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'
import { getDockPlace } from '@edforge/config/dock-place'
import { AsPersona, type Persona } from '../../__tests__/as-persona'
import { discardSave, queuedSaves } from '@edforge/api-client/save-queue'

const navigate = vi.hoisted(() => vi.fn())
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const higToast = vi.hoisted(() => vi.fn())
/** The sample school draws the parts that aren't built yet; a test clears the set to see the live app. */
const drawn = vi.hoisted(() => new Set<string>())
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search.value,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/people${o.to}` }) }),
}))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => {
  const context = { schoolId: 'sample', resolvedSettings: { timezone: 'America/Denver', calendarSystem: 'gregorian' } }
  return { ...(await importOriginal<Record<string, unknown>>()), getSchoolContext: () => context }
})
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SAMPLE.school.id }))
vi.mock('../../components/staff', () => ({ GiveLoginDialog: () => <div role="dialog">give-login</div> }))
vi.mock('@edforge/abac', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), useAcadFlag: (flag: string) => drawn.has(flag) }))
vi.mock('sonner', () => ({ toast: toasts }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), useHigToast: () => higToast }))

import StaffPage from '../staff'

/** The ten personas the design draws, as the sample school signs them in. */
const PERSONAS: Array<{ id: string; role: Persona }> = [
  { id: 'admin', role: 'TenantAdmin' },
  { id: 'principal', role: 'Principal' },
  { id: 'vice-principal', role: 'VicePrincipal' },
  { id: 'teacher', role: 'Teacher' },
  { id: 'accountant', role: 'Accountant' },
  { id: 'counselor', role: 'Counselor' },
  { id: 'nurse', role: 'Nurse' },
  { id: 'staff', role: 'Staff' },
  { id: 'warden', role: 'Staff' },
  { id: 'driver', role: 'Staff' },
]
const LEADERS = ['admin', 'principal', 'vice-principal']

vi.setConfig({ testTimeout: 20_000 })

/** The sample day as the design draws it: three away, Paige Lawson not in, two with no login yet. */
const AWAY = ['Allison Porter', 'Ryan Doyle', 'Jasmine Garcia']
const NO_LOGIN = ['Rebecca Sanders', 'Walter Dawson']

/** Every PUT of the day the page sent, in order; the sample school answers them. */
let puts: Array<{ entries: StaffAttendanceEntryDto[]; expectedVersion?: number }>

function renderAs(id: string) {
  const p = PERSONAS.find((x) => x.id === id)!
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <AsPersona persona={p.role} schoolId={SAMPLE.school.id} userId={samplePersona(id).userId}>
        <StaffPage />
      </AsPersona>
    </QueryClientProvider>,
  )
}

const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent?.trim()).filter(Boolean)
const row = (name: RegExp) => screen.getAllByRole('row').find((r) => name.test(r.textContent ?? ''))
const preset = (name: RegExp) => screen.queryByRole('button', { name })
const card = () => screen.queryByRole('region', { name: 'Who is here today' })
const ready = () => screen.findAllByText('Margaret Whitfield', {}, { timeout: 5000 })
/** Wait until the day's figures are read: the Today column says In for Margaret Whitfield. */
const dayRead = () => waitFor(() => expect(within(row(/Margaret Whitfield/)!).getByText('In')).toBeTruthy(), { timeout: 5000 })

function setOnline(on: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => on })
  window.dispatchEvent(new Event(on ? 'online' : 'offline'))
  // The query cache keeps reading the sample school either way: the page decides what offline shows.
  onlineManager.setOnline(true)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(SAMPLE.now.iso) })
  setDesktop()
  setOnline(true)
  search.value = {}
  navigate.mockReset()
  for (const f of Object.values(toasts)) f.mockReset()
  higToast.mockReset()
  drawn.clear()
  drawn.add('peopleCover').add('peopleStaffImport')
  puts = []
  server.use(
    http.put('/api/schools/:schoolId/staff-attendance/:date', async ({ request }) => {
      puts.push((await request.clone().json()) as (typeof puts)[number])
    }),
    ...sampleSchoolHandlers(),
  )
})

afterEach(() => {
  cleanup()
  for (const save of queuedSaves()) discardSave(save.id)
  setOnline(true)
  resetViewport()
  vi.useRealTimers()
})

describe('Staff on the sample school, by role', () => {
  for (const id of LEADERS) {
    it(`${id}: the Today card, the day's presets, Today and Last seen with exact times`, async () => {
      renderAs(id)
      await ready()
      await dayRead()
      expect(heads()).toEqual(['Person', 'Classes', 'Today', 'Last seen'])
      expect(card()).toBeTruthy()
      for (const p of [/^All\s*48$/, /^In today\s*44$/, /^Away\s*3$/, /^Not marked\s*1$/]) expect(preset(p)).toBeTruthy()
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0)
      expect(within(row(/Angelina Turner/)!).getByText('12 min ago')).toBeTruthy()
      if (id === 'admin') expect(preset(/^Can't sign in\s*2$/)).toBeTruthy()
      else expect(preset(/Can't sign in/)).toBeNull()
    })
  }

  for (const { id } of PERSONAS.filter((p) => !LEADERS.includes(p.id))) {
    it(`${id}: the directory only, coarse Active words, no time, attendance or login state`, async () => {
      renderAs(id)
      await ready()
      await waitFor(() => expect(screen.getAllByText('On now').length).toBeGreaterThan(0), { timeout: 5000 })
      expect(heads()).toEqual(['Person', 'Classes', 'Active', 'Work email'])
      expect(card()).toBeNull()
      for (const p of [/^All/, /^In today/, /^Away/, /^Not marked/, /Can't sign in/]) expect(preset(p)).toBeNull()
      expect(screen.queryByRole('checkbox')).toBeNull()
      expect(within(row(/Angelina Turner/)!).getByText('Earlier today')).toBeTruthy()
      expect(within(row(/Paige Lawson/)!).getByText('Yesterday')).toBeTruthy()
      const main = document.body.textContent ?? ''
      expect(main).not.toMatch(/\d{1,2}:\d{2}|min ago|An hour ago|This morning|Last night|Not since/)
      expect(main).not.toMatch(/No login yet|Can't sign in|Not marked|Away|Sick|Training|Mark in/)
      expect(screen.queryByText('In')).toBeNull()
      expect(screen.queryByRole('button', { name: /Add staff/ })).toBeNull()
    })
  }

  it('gives the dock the list’s search, and typing there narrows the list', async () => {
    renderAs('admin')
    await waitFor(() => expect(getDockPlace()?.find?.matches).toBe(48))
    act(() => getDockPlace()!.find!.onChange('Paige Lawson'))
    const call = navigate.mock.calls.at(-1)![0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({}).q).toBe('Paige Lawson')

    cleanup()
    search.value = { q: 'Paige Lawson' }
    renderAs('admin')
    await waitFor(() => expect(getDockPlace()?.find).toMatchObject({ value: 'Paige Lawson', matches: 1 }))
  })

  it('keeps the Today card up while a desktop search is typed, and drops it in the hand', async () => {
    search.value = { q: 'Paige Lawson' }
    renderAs('admin')
    await waitFor(() => expect(card()).not.toBeNull(), { timeout: 5000 })
    cleanup()
    const desktop = window.matchMedia
    window.matchMedia = (query: string) => ({ ...desktop(query), matches: query.includes('pointer: coarse') })
    try {
      renderAs('admin')
      await waitFor(() => expect(getDockPlace()?.find?.matches).toBe(1))
      // A search that came with the address keeps the card; one typed in the dock drops it.
      await waitFor(() => expect(card()).not.toBeNull(), { timeout: 5000 })
      act(() => getDockPlace()!.find!.onChange('Paige Lawson'))
      await waitFor(() => expect(card()).toBeNull())
    } finally {
      window.matchMedia = desktop
    }
  })

  // Back to Today would take the place of People's pages in a phone dock; the dock's house leads there.
  it('says no Back, so the dock keeps the places for everyone who reads Staff', async () => {
    for (const id of ['teacher', 'vice-principal']) {
      renderAs(id)
      await waitFor(() => expect(getDockPlace()?.kind).toBe('Staff'))
      expect(getDockPlace()?.back).toBeUndefined()
      cleanup()
    }
  })

  it('Add staff and Import only for the admin and the principal, and no More', async () => {
    for (const id of ['admin', 'principal', 'vice-principal', 'teacher']) {
      renderAs(id)
      await ready()
      const adds = screen.queryAllByRole('button', { name: /Add staff/ }).length > 0
      expect(adds).toBe(id === 'admin' || id === 'principal')
      expect(screen.queryAllByRole('button', { name: /^Import/ }).length > 0).toBe(adds)
      expect(screen.queryByRole('button', { name: /^More/ })).toBeNull()
      cleanup()
    }
  })
})

describe('the sample day adds up', () => {
  it('All 48 = In today 44 + Away 3 + Not marked 1, and the card says the same', async () => {
    renderAs('principal')
    await ready()
    await dayRead()
    const c = card()!
    expect(c.querySelector('p')!.textContent).toBe('44 of 48 are in. 3 are away and Paige Lawson isn\u2019t in yet.')
    const counts = ['All', 'In today', 'Away', 'Not marked'].map((label) => Number(preset(new RegExp(`^${label}\\s*\\d+$`))!.textContent!.replace(/\D/g, '')))
    expect(counts).toEqual([48, 44, 3, 1])
  })

  it('a search nobody matches keeps the day’s figures on the presets', async () => {
    search.value = { q: 'Residency' }
    renderAs('principal')
    await waitFor(() => expect(document.body.textContent).toContain('No staff match'), { timeout: 5000 })
    await waitFor(() => expect(preset(/^In today\s*44$/)).toBeTruthy(), { timeout: 5000 })
    const counts = ['All', 'In today', 'Away', 'Not marked'].map((label) => Number(preset(new RegExp(`^${label}\\s*\\d+$`))!.textContent!.replace(/\D/g, '')))
    expect(counts).toEqual([48, 44, 3, 1])
    expect(counts[0]).toBe(counts[1] + counts[2] + counts[3])
  })

  it('before the first period starts nobody is "not in" and only the people away are asked about', async () => {
    vi.setSystemTime(new Date('2027-02-10T00:19:00-07:00'))
    renderAs('principal')
    await waitFor(() => expect(card()?.textContent).toContain('goes to Kyle Lindgren'), { timeout: 5000 })
    expect(card()!.querySelector('p')!.textContent).toBe('3 are away. 1 of 48 not marked yet.')
    expect(card()!.querySelectorAll('[data-today-row="unmarked"]')).toHaveLength(0)
    expect(card()!.textContent).not.toContain('has no cover')
  })

  it('with nobody marked, the card names who is away and says the rest are not marked', async () => {
    server.use(http.get('/api/schools/:schoolId/staff-attendance', () => HttpResponse.json({ enabled: true, days: [] })))
    renderAs('principal')
    await waitFor(() => expect(card()?.textContent).toContain('goes to Kyle Lindgren'), { timeout: 5000 })
    expect(card()!.querySelector('p')!.textContent).toBe('3 are away. 45 of 48 not marked yet.')
    expect(card()!.querySelectorAll('[data-today-row="unmarked"]')).toHaveLength(0)
    expect(card()!.textContent).not.toContain('has no cover')
  })

  it('the card puts Paige Lawson first with her class that has no cover, then who has each away person’s classes', async () => {
    renderAs('principal')
    await ready()
    await dayRead()
    await waitFor(() => expect([...card()!.querySelectorAll('[data-today-row]')][0].textContent).toContain('has no cover'), { timeout: 5000 })
    const rows = [...card()!.querySelectorAll('[data-today-row]')].map((li) => li.textContent)
    expect(rows[0]).toBe('Paige LawsonNot in yet · staff start at 9:30 AMArt, 6 A, Period 2 in Room 107 has no coverFind a cover')
    expect(rows.slice(1).sort()).toEqual([
      'Allison PorterSick leave · back tomorrow, Feb 115 A goes to Kyle Lindgren',
      'Jasmine GarciaMorning off · back today11 B goes to Angelina Turner',
      'Ryan DoyleTraining · back Tuesday, Feb 1610 A goes to Paige Young, 11 B Science to Walter Lawson',
    ])
    expect(card()!.querySelectorAll('p')[1].textContent).toBe('Every class is covered except Art, 6 A, in Period 2.')
    const find = within(card()!).getByRole('button', { name: 'Find a cover' })
    expect(find.getAttribute('aria-disabled')).toBeNull()
    expect(document.getElementById(find.getAttribute('aria-describedby')!)!.textContent).toBe('Art, 6 A, Period 2 in Room 107 has no cover')
    fireEvent.click(find)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('a preset hides the card; Away turns the columns into Person · Away · Classes go to · Back', async () => {
    search.value = { show: 'leave' }
    renderAs('principal')
    await waitFor(() => expect(row(/Allison Porter/)).toBeTruthy(), { timeout: 5000 })
    expect(card()).toBeNull()
    expect(heads()).toEqual(['Person', 'Away', 'Classes go to', 'Back'])
    await waitFor(() => expect(within(row(/Allison Porter/)!).getByText('5 A goes to Kyle Lindgren')).toBeTruthy(), { timeout: 5000 })
    expect(within(row(/Ryan Doyle/)!).getByText('10 A goes to Paige Young, 11 B Science to Walter Lawson')).toBeTruthy()
    expect(within(row(/Allison Porter/)!).getByText('Sick leave')).toBeTruthy()
    expect(within(row(/Allison Porter/)!).getByText('Tomorrow, Feb 11')).toBeTruthy()
    expect(within(row(/Ryan Doyle/)!).getByText('Tuesday, Feb 16')).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.getByText(/3 of 48 away today/)).toBeTruthy()
  })

  it('on Away the quick look says who has the classes; Record leave opens Record leave for them, Message is drawn and does nothing yet', async () => {
    const allison = SAMPLE.staff.find((p) => p.firstName === 'Allison' && p.lastName === 'Porter')!
    search.value = { show: 'leave', sel: allison.id }
    renderAs('principal')
    const look = await screen.findByRole('complementary', { name: 'Staff quick look' }, { timeout: 5000 })
    await waitFor(() => expect(within(look).getByText('5 A goes to Kyle Lindgren')).toBeTruthy(), { timeout: 5000 })
    expect(within(look).getByText('Classes go to')).toBeTruthy()
    expect(within(look).getByText('Sick leave · back tomorrow, Feb 11')).toBeTruthy()
    fireEvent.click(within(look).getByRole('button', { name: 'Record leave' }))
    expect(navigate).toHaveBeenLastCalledWith({ to: '/leave', search: { rec: true, who: allison.id } })
    const message = within(look).getByRole('button', { name: 'Message' })
    navigate.mockReset()
    fireEvent.click(message)
    expect(navigate).not.toHaveBeenCalled()
    expect(within(look).queryByRole('link', { name: 'Message' })).toBeNull()
  })

  it('the quick look names the school year someone joined in, and the year’s leave as days only', async () => {
    const claire = SAMPLE.staff.find((p) => p.firstName === 'Claire' && p.lastName === 'Greene')!
    search.value = { sel: claire.id }
    renderAs('principal')
    const look = await screen.findByRole('complementary', { name: 'Staff quick look' }, { timeout: 5000 })
    await waitFor(() => expect(within(look).getByText('2019–20 (7 years)')).toBeTruthy(), { timeout: 5000 })
    await waitFor(() => expect(within(look).getByText(/7 days taken/)).toBeTruthy(), { timeout: 5000 })
    expect(within(look).queryByText(/Annual|Personal/)).toBeNull()
  })

  it('when everyone is in, the card is one quiet line', async () => {
    server.use(
      http.get('/api/schools/:schoolId/leave', () => HttpResponse.json({ items: [], truncated: false })),
      http.get('/api/schools/:schoolId/staff-attendance', () =>
        HttpResponse.json({ enabled: true, days: [{ ...staffAttendanceDay(), entries: SAMPLE.staff.map((p) => ({ staffId: p.id, status: 'present', checkIn: '08:30' })) }] }),
      ),
    )
    renderAs('admin')
    await ready()
    await waitFor(() => expect(card()?.textContent).toBe('All 48 are in today.'), { timeout: 5000 })
    expect(preset(/^In today\s*48$/)).toBeTruthy()
    // An empty preset steps out of the quiet desktop header (the table kit, DT-6).
    expect(preset(/^Away/)).toBeNull()
    expect(preset(/^Not marked/)).toBeNull()
  })
})

describe('A day off', () => {
  // The Saturday after the sample day, and the Monday holiday after that.
  it.each([['a weekend', 3], ['a holiday', 5]])('says there is no school on %s and counts nobody in or not yet in', async (_, days) => {
    vi.setSystemTime(Date.parse(SAMPLE.now.iso) + days * 86_400_000)
    renderAs('admin')
    await ready()
    await waitFor(() => expect(card()?.textContent).toBe('No school today.'), { timeout: 5000 })
    expect(preset(/^In today/)).toBeNull()
    expect(preset(/^Not marked/)).toBeNull()
    expect(heads()).not.toContain('Today')
  })
})

describe('Mark in', () => {
  for (const id of LEADERS) {
    it(`${id} marks Paige Lawson in with one tap; the counts move at once and Undo puts the day back`, async () => {
      search.value = { show: 'unmarked' }
      renderAs(id)
      const btn = await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 })
      expect(screen.getByText(/1 of 48 not marked yet/)).toBeTruthy()
      fireEvent.click(btn)
      await waitFor(() => expect(preset(/^In today\s*45$/)).toBeTruthy())
      expect(preset(/^Not marked\s*0$/)).toBeTruthy()
      await waitFor(() => expect(puts).toHaveLength(1))
      const paige = SAMPLE.staff.find((p) => p.firstName === 'Paige' && p.lastName === 'Lawson')!
      expect(puts[0].entries).toHaveLength(48)
      expect(puts[0].entries.find((e) => e.staffId === paige.id)).toEqual({ staffId: paige.id, status: 'present', checkIn: '10:48' })
      expect(puts[0].expectedVersion).toBe(3)
      await waitFor(() => expect(higToast).toHaveBeenCalled())
      const [said] = higToast.mock.calls[0] as [{ message: string; onUndo?: () => void }]
      expect(said.message).toBe('Paige Lawson marked in at 10:48 AM')
      act(() => said.onUndo!())
      await waitFor(() => expect(puts).toHaveLength(2))
      expect(puts[1].entries).toHaveLength(47)
      expect(puts[1].expectedVersion).toBe(4)
      await waitFor(() => expect(preset(/^Not marked\s*1$/)).toBeTruthy())
    })
  }

  it('is never offered for someone on approved leave today, nor outside Not marked', async () => {
    renderAs('admin')
    await ready()
    await dayRead()
    expect(screen.queryByRole('button', { name: /^Mark .* in$/ })).toBeNull()
    cleanup()
    search.value = { show: 'leave' }
    renderAs('admin')
    await waitFor(() => expect(row(/Allison Porter/)).toBeTruthy(), { timeout: 5000 })
    expect(screen.queryByRole('button', { name: /^Mark .* in$/ })).toBeNull()
    cleanup()
    search.value = { show: 'unmarked' }
    renderAs('admin')
    await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 })
    for (const name of AWAY) expect(screen.queryByRole('button', { name: `Mark ${name} in` })).toBeNull()
  })

  it('offline it is kept on the device as pending, never as saved, and sends when back online', async () => {
    search.value = { show: 'unmarked' }
    renderAs('principal')
    const btn = await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 })
    act(() => setOnline(false))
    await screen.findByText(/^No internet · as of .* · some things won’t load or save until you’re back online$/)
    expect(btn.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(btn)
    await waitFor(() => expect(within(row(/Paige Lawson/)!).getByText('Saved on this phone · sends when online')).toBeTruthy())
    expect(screen.queryByRole('link', { name: 'Mark Paige Lawson in' })).toBeNull()
    expect(preset(/^Not marked\s*1$/)).toBeTruthy()
    expect(preset(/^In today\s*44$/)).toBeTruthy()
    expect(higToast).not.toHaveBeenCalled()
    expect(puts).toHaveLength(0)
    expect(queuedSaves()).toHaveLength(1)

    act(() => setOnline(true))
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 5000 })
    const paige = SAMPLE.staff.find((p) => p.firstName === 'Paige' && p.lastName === 'Lawson')!
    expect(puts[0].entries).toHaveLength(48)
    expect(puts[0].entries.find((e) => e.staffId === paige.id)).toEqual({ staffId: paige.id, status: 'present', checkIn: '10:48' })
    expect(puts[0].expectedVersion).toBe(3)
    await waitFor(() => expect(preset(/^In today\s*45$/)).toBeTruthy(), { timeout: 5000 })
    expect(preset(/^Not marked\s*0$/)).toBeTruthy()
    expect(queuedSaves()).toHaveLength(0)
  })

  it.each(['online', 'offline'])('the first mark of a day goes as version 0 (%s), so a day saved meanwhile is refused', async (mode) => {
    server.use(http.get('/api/schools/:schoolId/staff-attendance', () => HttpResponse.json({ enabled: true, days: [] })))
    search.value = { show: 'unmarked' }
    renderAs('principal')
    const btn = await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 })
    if (mode === 'offline') {
      act(() => setOnline(false))
      await screen.findByText(/^No internet · as of .* · some things won’t load or save until you’re back online$/)
    }
    fireEvent.click(btn)
    if (mode === 'offline') act(() => setOnline(true))
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 5000 })
    expect(puts[0].expectedVersion).toBe(0)
  })

  it('a day saved by someone else first is read again, and Try again adds to theirs', async () => {
    server.use(http.put('/api/schools/:schoolId/staff-attendance/:date', () => HttpResponse.json({ message: 'Version conflict', code: 'STAFF_ATTENDANCE_VERSION_CONFLICT' }, { status: 409 }), { once: true }))
    search.value = { show: 'unmarked' }
    renderAs('principal')
    fireEvent.click(await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 }))
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert.textContent).toBe('Couldn’t mark Paige Lawson in. Someone else saved today first.')
    fireEvent.click(within(row(/Paige Lawson/)!).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 5000 })
    expect(puts[0].expectedVersion).toBe(3)
    expect(toasts.error).not.toHaveBeenCalled()
  })

  it('a kept mark the server refuses says so beside its button, which becomes Try again', async () => {
    server.use(http.put('/api/schools/:schoolId/staff-attendance/:date', () => HttpResponse.json({ message: 'Refused', code: 'VALIDATION_ERROR' }, { status: 400 }), { once: true }))
    search.value = { show: 'unmarked' }
    renderAs('principal')
    const btn = await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 })
    act(() => setOnline(false))
    await screen.findByText(/^No internet · as of .* · some things won’t load or save until you’re back online$/)
    fireEvent.click(btn)
    await waitFor(() => expect(screen.getByText('Saved on this phone · sends when online')).toBeTruthy())
    act(() => setOnline(true))
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert.textContent).toBe('Couldn’t mark Paige Lawson in. Nothing was saved.')
    expect(row(/Paige Lawson/)!.contains(alert)).toBe(true)
    expect(preset(/^Not marked\s*1$/)).toBeTruthy()
    const retry = within(row(/Paige Lawson/)!).getByRole('button', { name: 'Try again' })
    expect(retry.getAttribute('aria-describedby')).toBe(alert.id)
    fireEvent.click(retry)
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 5000 })
    await waitFor(() => expect(preset(/^In today\s*45$/)).toBeTruthy(), { timeout: 5000 })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('an online mark that fails says so beside its button, never in a toast, and Try again sends it', async () => {
    server.use(http.put('/api/schools/:schoolId/staff-attendance/:date', () => HttpResponse.json({ message: 'Down' }, { status: 503 }), { once: true }))
    search.value = { show: 'unmarked' }
    renderAs('admin')
    fireEvent.click(await screen.findByRole('link', { name: 'Mark Paige Lawson in' }, { timeout: 5000 }))
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert.textContent).toBe('Couldn’t mark Paige Lawson in. Nothing was saved.')
    expect(toasts.error).not.toHaveBeenCalled()
    expect(preset(/^Not marked\s*1$/)).toBeTruthy()
    fireEvent.click(within(row(/Paige Lawson/)!).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(puts).toHaveLength(1), { timeout: 5000 })
    await waitFor(() => expect(higToast).toHaveBeenCalled())
    expect(preset(/^In today\s*45$/)).toBeTruthy()
  })

  it('offline the card says when its figures are from, and Find a cover stays as drawn', async () => {
    renderAs('principal')
    await ready()
    await dayRead()
    expect(card()?.querySelector('p')?.textContent).toMatch(/^44 of 48 are in\./)
    await within(card()!).findByRole('button', { name: 'Find a cover' }, { timeout: 5000 })
    act(() => setOnline(false))
    await waitFor(() => expect(card()?.querySelector('p')?.textContent).toMatch(/^44 of 48 were in at \d{1,2}:\d{2}\s?[AP]M\.$/), { timeout: 5000 })
    expect(within(card()!).getByRole('button', { name: 'Find a cover' }).getAttribute('aria-disabled')).toBeNull()
  })
})

describe('See all on the Today card (rule 5b)', () => {
  /** Two more not in yet than the sample day: six rows, so the card shows three and See all 6. */
  function busierDay() {
    const late = ['Claire Greene', 'Paul Rivera'].map((n) => SAMPLE.staff.find((p) => `${p.firstName} ${p.lastName}` === n)!.id)
    server.use(
      http.get('/api/schools/:schoolId/staff-attendance', () => HttpResponse.json({ enabled: true, days: [{ ...staffAttendanceDay(), entries: staffAttendanceDay().entries.filter((e) => !late.includes(e.staffId)) }] })),
    )
  }

  it('filters the list in place to everyone who isn’t in, the count is spoken, and All returns to everyone', async () => {
    busierDay()
    renderAs('principal')
    await ready()
    await waitFor(() => expect(card()).not.toBeNull(), { timeout: 5000 })
    const see = await within(card()!).findByRole('link', { name: 'See all 6' }, { timeout: 5000 })
    expect([...card()!.querySelectorAll('[data-today-row]')]).toHaveLength(3)
    fireEvent.click(see)
    expect(navigate).toHaveBeenCalledTimes(1)
    const call = navigate.mock.calls[0][0] as { to: string; search: (prev: Record<string, unknown>) => Record<string, unknown>; replace?: boolean }
    expect(call.to).toBe('/staff')
    expect(call.replace).toBeUndefined()
    expect(call.search({ q: undefined })).toEqual({ q: undefined, show: 'notIn' })

    cleanup()
    navigate.mockReset()
    search.value = { show: 'notIn' }
    renderAs('principal')
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(7), { timeout: 5000 })
    expect(card()).toBeNull()
    for (const name of [...AWAY, 'Paige Lawson', 'Claire Greene', 'Paul Rivera']) expect(row(new RegExp(name))).toBeTruthy()
    expect(row(/Margaret Whitfield/)).toBeUndefined()
    const count = document.querySelector('[data-table-note]')!
    expect(count.textContent).toBe('6 of 48 not in today · Show all')
    for (const label of ['In today', 'Away', 'Not marked']) expect(preset(new RegExp(`^${label}`))!.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(preset(/^All/)!)
    const cleared = navigate.mock.calls.at(-1)![0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(cleared.search({ show: 'notIn' }).show).toBeUndefined()
  })
})

describe('Can’t sign in', () => {
  it('is the admin’s alone: the two with no login yet', async () => {
    search.value = { show: 'cantSignIn' }
    renderAs('admin')
    await waitFor(() => expect(row(/Rebecca Sanders/)).toBeTruthy(), { timeout: 5000 })
    expect(screen.getAllByRole('row')).toHaveLength(3)
    for (const name of NO_LOGIN) expect(row(new RegExp(name))).toBeTruthy()
    expect(card()).toBeNull()
    expect(screen.getByText(/2 of 48 have no login yet/)).toBeTruthy()
    cleanup()
    renderAs('principal')
    await ready()
    expect(preset(/Can't sign in/)).toBeNull()
  })
})

describe('parts that are drawn and not built yet', () => {
  it('the live app has no Import and no Find a cover, and still says which class has no cover', async () => {
    drawn.clear()
    renderAs('principal')
    await dayRead()
    await waitFor(() => expect(card()!.textContent).toContain('has no cover'), { timeout: 5000 })
    expect(screen.queryByRole('button', { name: 'Find a cover' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Import/ })).toBeNull()
  })
})

describe('one filled button at a time', () => {
  const failRoster = () => server.use(http.get('/api/staff', () => HttpResponse.json({ message: 'Down' }, { status: 500 })))
  const filled = (el: HTMLElement) => el.className.includes('bg-[rgb(var(--tint))]')

  it('a failed read says so in the list with Try again, and Add staff on top is quiet', async () => {
    failRoster()
    renderAs('admin')
    await screen.findByText('Couldn\'t load the staff list', {}, { timeout: 5000 })
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(filled(screen.getByRole('button', { name: 'Add staff' }))).toBe(false)
    expect(screen.queryByText(/Leave could not be read/)).toBeNull()
  })

  it('with the list read, Add staff on top is the filled one', async () => {
    renderAs('admin')
    await ready()
    expect(filled(screen.getByRole('button', { name: 'Add staff' }))).toBe(true)
  })

  it('on a phone a failed read keeps the search and presets above the error', async () => {
    setPhone()
    failRoster()
    renderAs('admin')
    await screen.findByText('Couldn\'t load the staff list', {}, { timeout: 5000 })
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('on a phone', () => {
  beforeEach(() => setPhone())

  it('a row pushes the profile', async () => {
    renderAs('principal')
    await ready()
    const paige = (await screen.findAllByText('Paige Lawson')).map((el) => el.closest('a')).find(Boolean)!
    fireEvent.click(paige)
    const id = SAMPLE.staff.find((p) => p.firstName === 'Paige' && p.lastName === 'Lawson')!.id
    expect(navigate).toHaveBeenLastCalledWith({ to: '/staff/$staffId', params: { staffId: id }, search: {} })
  })

  it('a colleague’s row has a plain Active word, never a time', async () => {
    renderAs('teacher')
    await ready()
    await waitFor(() => expect(screen.getAllByText('On now').length).toBeGreaterThan(0), { timeout: 5000 })
    expect(document.body.textContent).not.toMatch(/\d{1,2}:\d{2}|min ago|No login yet/)
  })
})
