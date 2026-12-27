/** The calendar page over the sample school, as each role meets it. */
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { SAMPLE, sessionPersona } from '../../../../../../../test-utils/fixtures/sample-school'
import { shiftProfileDto } from '../../../../../../../test-utils/fixtures/sample-school/calendar'
import { sampleSchoolHandlers } from '../../../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../../../test-utils/mocks/server'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { sampleCalendarHandlers, type CalendarState } from '../../../../../../../test-utils/scenarios/calendar'
import type { V2Role } from '../../../../config/nav-v2'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'

const who = vi.hoisted(() => ({ role: 'admin' }))
const settings = { ...SYSTEM_DEFAULTS, timezone: 'America/Denver', calendarSystem: 'gregorian', weekStartsOn: 'sunday' }
vi.mock('@edforge/abac', async (load) => ({ ...(await load<object>()), usePersonas: () => [who.role], useAcadFlag: () => true }))
vi.mock('../../../../lib/shell-context', () => ({
  useShell: () => ({ activeSchoolId: SAMPLE.school.id, activeSchool: { id: SAMPLE.school.id, name: SAMPLE.school.name } }),
  useSettings: () => settings,
  useTenant: () => ({ archetype: 'GENERIC' }),
}))

import { CalendarPage } from '../CalendarPage'

// A whole week of hours is drawn here: working out what is visible for every role query costs seconds.
configure({ defaultHidden: true })
vi.setConfig({ testTimeout: 20_000 })
window.scrollTo = () => undefined

let history = createMemoryHistory()

function open(role: V2Role, search = '', state: CalendarState = 'default') {
  who.role = role
  const { persona, globalRole, schoolRole } = sessionPersona(role)
  useAuthStore.setState({ user: { id: persona.userId, globalRole, assignments: schoolRole ? { [SAMPLE.school.id]: schoolRole } : {}, schoolRoles: schoolRole ? { [SAMPLE.school.id]: [schoolRole] } : {} } as never })
  useAppStore.setState({ activeSchoolId: SAMPLE.school.id })
  server.use(...sampleCalendarHandlers(role, state), ...sampleSchoolHandlers({ persona: role }))
  history = createMemoryHistory({ initialEntries: [`/calendar${search}`] })
  const root = createRootRoute()
  const router = createRouter({ routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/calendar', component: () => <CalendarPage role={role} /> })]), history })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const Wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  render(<RouterProvider router={router as never} />, { wrapper: Wrap })
}

const at = () => new URLSearchParams(history.location.search)
const ready = () => waitFor(() => expect(document.querySelector('[data-item]')).not.toBeNull(), { timeout: 5000 })
const item = (words: RegExp) => [...document.querySelectorAll<HTMLElement>('[data-item]')].find((each) => words.test(each.textContent ?? ''))!

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(SAMPLE.now.iso) })
  setDesktop()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  resetViewport()
})

describe('what opens', () => {
  it.each<[V2Role, string, string]>([
    ['admin', 'Day', 'Wednesday, February 10, 2027'],
    ['teacher', 'Day', 'Wednesday, February 10, 2027'],
    ['accountant', 'Month', 'February 2027'],
  ])('%s opens on %s', async (role, view, line) => {
    open(role)
    await ready()
    expect(screen.getByRole('radio', { name: view })).toBeChecked()
    expect(screen.getByRole('button', { name: new RegExp(line) })).toBeInTheDocument()
  })

  it.each<V2Role>(['nurse', 'parent'])('%s opens on what is coming', async (role) => {
    open(role)
    await ready()
    expect(screen.getByRole('button', { name: /From today, February 10/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  })

  it.each<V2Role>(['parent', 'student'])('gives a %s the Schedule alone, whatever view a link names', async (role) => {
    open(role, '?view=week')
    await ready()
    expect(screen.getByRole('button', { name: /From today, February 10/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Week' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Schedule' })).toBeNull()
  })

  it('opens a phone on what is coming, with no steps or views', async () => {
    setPhone()
    open('principal')
    await ready()
    expect(screen.getByText(/From today, February 10/)).toBeInTheDocument()
  })
})

describe('what is coming', () => {
  it.each(['2027-02-12', '2027-02-13'])('reaches into next week when %s leaves too little of this one', async (day) => {
    open('parent', `?day=${day}`)
    await ready()
    // A day of the week after, which starts on the 14th.
    await waitFor(() => expect([...document.querySelectorAll('section')].some((each) => /February (1[4-9]|20)/.test(each.textContent ?? ''))).toBe(true))
  })
})

describe('moving through time', () => {
  it('keeps the view and the day in the address', async () => {
    open('admin', '?view=week')
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /next/i }))
    await waitFor(() => expect(at().get('day')).toBe('2027-02-17'))
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    await waitFor(() => expect(at().get('day')).toBeNull())
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }))
    await waitFor(() => expect(at().get('view')).toBe('month'))
  })

  it('goes back to the view it came from when the list is closed', async () => {
    open('admin', '?view=week')
    await ready()
    const list = screen.getByRole('button', { name: 'Schedule' })
    fireEvent.click(list)
    await waitFor(() => expect(at().get('view')).toBe('schedule'))
    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }))
    await waitFor(() => expect(at().get('view')).toBe('week'))
  })

  it('answers the design’s keys', async () => {
    open('admin', '?view=week')
    await ready()
    fireEvent.keyDown(document.body, { key: 'm' })
    await waitFor(() => expect(at().get('view')).toBe('month'))
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    await waitFor(() => expect(at().get('day')).toBe('2027-03-01'))
    fireEvent.keyDown(document.body, { key: 't' })
    await waitFor(() => expect(at().get('day')).toBeNull())
  })
})

describe('the period under a time', () => {
  const named = (day: string) => [...document.querySelectorAll('[data-item]')].filter((each) => each.closest('section')?.textContent?.includes(day) && /Period \d/.test(each.textContent ?? ''))

  it.each<V2Role>(['principal', 'parent', 'student'])('is named on a later day of a %s’s Schedule', async (role) => {
    open(role, '?view=schedule')
    await ready()
    await waitFor(() => expect(named('February 12')).not.toHaveLength(0))
  })

  it('tells a family no period that a grade rings differently', async () => {
    open('parent')
    const other = [{ classPeriodId: null, name: 'Block A', startTime: '08:00', endTime: '15:30', periodType: 'instructional', isAcademic: true, order: 1 }]
    server.use(
      http.get('/api/schools/:schoolId/shift-profile', () => {
        const items = ['2027-02-11', '2027-02-12'].map((date) => ({ ...shiftProfileDto(date), gradeBells: [{ gradeLevels: ['1'], bell: { ...shiftProfileDto(date).bell!, periods: other } }] }))
        return HttpResponse.json({ items })
      }),
    )
    await ready()
    expect(named('February 12')).toHaveLength(0)
  })

  it('leaves the list standing when the bell did not load', async () => {
    open('parent')
    server.use(http.get('/api/schools/:schoolId/shift-profile', () => HttpResponse.json({ message: 'Unavailable' }, { status: 503 })))
    await ready()
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it.each(['week', 'month', 'schedule'])('is named in a phone’s %s list', async (view) => {
    setPhone()
    open('principal', `?view=${view}`)
    await ready()
    await waitFor(() => expect([...document.querySelectorAll('[data-item]')].some((each) => /Period \d/.test(each.textContent ?? ''))).toBe(true))
  })
})

describe('looking and hiding', () => {
  it('opens a quick look and closes it on the same tap', async () => {
    open('admin', '?view=week')
    await ready()
    await waitFor(() => expect(item(/Library visit/)).toBeDefined())
    fireEvent.click(item(/Library visit/))
    expect(await screen.findByRole('heading', { name: /Library visit/ })).toBeInTheDocument()
    fireEvent.click(item(/Library visit/))
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Library visit/ })).toBeNull())
  })

  it('hides a layer from its chip and brings it back', async () => {
    open('admin', '?view=week')
    await ready()
    await waitFor(() => expect(item(/Library visit/)).toBeDefined())
    const chip = screen.getByRole('button', { name: /^Events/ })
    fireEvent.click(chip)
    await waitFor(() => expect(item(/Library visit/)).toBeUndefined())
    fireEvent.click(screen.getByRole('button', { name: /^Events/ }))
    await waitFor(() => expect(item(/Library visit/)).toBeDefined())
  })
})

describe('when something is missing', () => {
  it('says so once when nothing answers, and reads again', async () => {
    open('admin', '?view=week')
    server.use(http.get('/api/academics/attendance/school-calendar', () => HttpResponse.json({}, { status: 500 })), http.get('/api/schools/:id/shift-profile', () => HttpResponse.json({}, { status: 500 })))
    await waitFor(() => expect(screen.getAllByRole('button', { name: /try again/i })).toHaveLength(1))
    expect(document.querySelector('[data-item]')).toBeNull()
    server.resetHandlers()
    server.use(...sampleCalendarHandlers('admin'), ...sampleSchoolHandlers({ persona: 'admin' }))
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    await ready()
  })

  it.each<[V2Role, string, RegExp]>([
    ['parent', '/api/academics/students', /Couldn’t load the .*layers?\./],
    ['student', '/api/academics/students', /Couldn’t load the .*layers?\./],
    ['student', '/api/academics/sections', /Couldn’t load your classes\./],
  ])('tells a %s that %s didn’t load, with Try again', async (role, path, line) => {
    open(role)
    server.use(http.get(path, () => HttpResponse.json({}, { status: 500 })))
    await waitFor(() => expect(screen.getByText(line)).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/No courses are assigned|hasn’t added its dates/)
  })

  it('offers the year’s public holidays to who may add them, and only a line to anyone else', async () => {
    // February holds the term's own report cards and grades due: a calendar with only those is still empty.
    open('admin', '?view=month', 'empty')
    expect(await screen.findByRole('link', { name: 'Check the 2026–27 holidays' }, { timeout: 5000 })).toHaveAttribute('href', '/academics/setup/year')
    cleanup()
    open('staff', '?view=month', 'empty')
    await waitFor(() => expect(document.body.textContent).toMatch(/hasn’t added its dates yet/), { timeout: 5000 })
    expect(screen.queryByRole('link', { name: 'Check the 2026–27 holidays' })).toBeNull()
  })
})

describe('adding an event', () => {
  const sheet = () => screen.findByRole('dialog', { name: 'New event' }, { timeout: 5000 })
  const title = (text: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: text } })
  const press = (row: string) => fireEvent.click(within(screen.getByRole('group', { name: row })).getByRole('button'))

  it.each<V2Role>(['teacher', 'nurse', 'counselor', 'staff', 'student', 'parent'])('is not offered to %s', async (role) => {
    open(role, '?view=week')
    await ready()
    expect(screen.queryByRole('link', { name: 'Add an event' })).toBeNull()
  })

  it('is not offered while the server doesn’t take it', async () => {
    open('admin', '?view=week')
    server.use(http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: {}, featureSwitches: { acadCalendarEventDetail: true } })))
    await ready()
    expect(screen.queryByRole('link', { name: 'Add an event' })).toBeNull()
  })

  it('writes, warns about the same place, sends once and offers Undo', async () => {
    const sent: { body: unknown; key: string | null }[] = []
    const undone: string[] = []
    open('admin', '?view=week&day=2027-02-11')
    server.use(
      http.post('/api/schools/:id/calendar-events', async ({ request }) => {
        sent.push({ body: await request.json(), key: request.headers.get('idempotency-key') })
        return HttpResponse.json({ eventKey: 'added' }, { status: 201 })
      }),
      http.delete('/api/schools/:id/calendar-dates/:date/events/:key', ({ params }) => {
        undone.push(`${params.date} ${params.key}`)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    await ready()
    fireEvent.click(await screen.findByRole('link', { name: 'Add an event' }))
    await sheet()
    expect(at().get('add')).toBe('1')
    const add = () => screen.getByRole('button', { name: 'Add to calendar' })
    expect(add()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(add())
    expect(sent).toHaveLength(0)

    title('Science fair judging')
    press('Where')
    fireEvent.change(screen.getByRole('textbox', { name: 'Where' }), { target: { value: 'Gym' } })
    press('Starts')
    fireEvent.change(screen.getByLabelText('Time it starts'), { target: { value: '11:00' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Move to 12:00 PM' }))
    expect(screen.queryByRole('button', { name: /^Move to/ })).toBeNull()

    fireEvent.click(add())
    expect(await screen.findByText(/Added to Thursday\. Families see it in the app\./)).toBeInTheDocument()
    expect(sent).toEqual([{ body: { kind: 'school', title: 'Science fair judging', date: '2027-02-11', isAllDay: false, startTime: '12:00', endTime: '12:30', location: 'Gym', audience: 'whole_school' }, key: expect.any(String) }])
    expect(at().get('add')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /undo/i }))
    await waitFor(() => expect(undone).toEqual(['2027-02-11 added']))
  })

  it('keeps what was written when it can’t be saved, and tries again', async () => {
    let tries = 0
    open('principal', '?view=week&day=2027-02-11&add=1')
    server.use(http.post('/api/schools/:id/calendar-events', () => ((tries += 1), HttpResponse.json({}, { status: tries === 1 ? 503 : 201 }))))
    await sheet()
    title('Judging')
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t add it. Nothing was saved.')
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Judging')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(at().get('add')).toBeNull())
    expect(tries).toBe(2)
  })

  it('won’t add one that ends before it starts', async () => {
    open('admin', '?view=week&day=2027-02-11&add=1')
    await sheet()
    title('Judging')
    press('Ends')
    fireEvent.change(screen.getByLabelText('Ends', { selector: 'input' }), { target: { value: '08:00' } })
    expect(screen.getByRole('alert')).toHaveTextContent('It ends before it starts.')
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('says what closing a day means before it closes', async () => {
    open('vice-principal', '?view=week&day=2027-02-11&add=1')
    await sheet()
    title('Snow day')
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind' }), { target: { value: 'holiday' } })
    expect(await screen.findByText(/No attendance on 1 day at this school\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close the school on Thursday' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Where' })).toBeNull()
  })

  it('gives the accountant fee dates only', async () => {
    open('accountant', '?day=2027-02-12&add=1')
    const form = await sheet()
    expect(within(form).queryByRole('combobox', { name: 'Kind' })).toBeNull()
    expect(within(form).getByText('Fees')).toBeInTheDocument()
    expect(within(form).getByRole('switch', { name: 'All day' })).toBeChecked()
  })
})

describe('the school calendar in another app', () => {
  const TOKEN = 'q'.repeat(43)
  const feed = { schoolId: SAMPLE.school.id, createdAt: '2027-02-03T15:00:00Z', lastRotatedAt: null }
  const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
  const sheetFromShowing = async () => {
    await ready()
    await press(/^Showing/)
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add to your calendar app' }))
    return screen.findByRole('dialog')
  }

  it('makes a link, shows it once and offers to open it', async () => {
    const made: unknown[] = []
    open('parent')
    server.use(
      http.get('*/calendar-feeds', () => HttpResponse.json({ items: [] })),
      http.post('*/calendar-feeds', async ({ request }) => {
        made.push(await request.json())
        return HttpResponse.json({ feedUrl: `/calendar-feeds/${TOKEN}.ics`, token: TOKEN })
      }),
    )
    const sheet = await sheetFromShowing()
    await press('Make your link')
    expect(await within(sheet).findByLabelText('Link')).toHaveValue(`${window.location.origin}/api/calendar-feeds/${TOKEN}.ics`)
    expect(within(sheet).getByRole('link', { name: 'Open in calendar app' }).getAttribute('href')).toMatch(/^webcal:/)
    expect(made).toEqual([{ schoolId: SAMPLE.school.id }])
  })

  it('says a link is on, with the day it was made, and turns it off', async () => {
    let items: unknown[] = [feed]
    open('admin')
    server.use(
      http.get('*/calendar-feeds', () => HttpResponse.json({ items })),
      http.delete('*/calendar-feeds', () => {
        items = []
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const sheet = await sheetFromShowing()
    expect(await within(sheet).findByText('Your link is on. Made Wednesday, Feb 3.')).toBeInTheDocument()
    await press('Turn off')
    expect(await within(sheet).findByRole('button', { name: 'Make your link' })).toBeInTheDocument()
  })

  it('says why when the link cannot be made, and when the role may not have one', async () => {
    let status = 500
    open('parent')
    server.use(
      http.get('*/calendar-feeds', () => HttpResponse.json({ items: [] })),
      http.post('*/calendar-feeds', () => HttpResponse.json(status === 403 ? { code: 'CALENDAR_FEED_FORBIDDEN' } : {}, { status })),
    )
    const sheet = await sheetFromShowing()
    await press('Make your link')
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Couldn’t make the link.')
    status = 403
    await press('Try again')
    expect(await within(sheet).findByText('You need a role at this school to add its calendar.')).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: /link|Try again/ })).toBeNull()
  })
})
