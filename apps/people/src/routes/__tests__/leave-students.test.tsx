/**
 * People › Leave › Students on the sample school (Wed Feb 10, 2027), through
 * the real hooks and the shared handlers: who is offered whose leave, what
 * each of them reads, and each state the page can be in.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { featureSwitchesKey } from '@edforge/api-client/features'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import type { SchoolRole } from '@edforge/types'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'
import { SAMPLE } from '../../../../../test-utils/fixtures/sample-school'
import { STUDENT_LEAVE } from '../../../../../test-utils/fixtures/sample-school/day'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const net = vi.hoisted(() => ({ online: true }))
/** The school's `acadStudentLeave` switch. */
const flag = vi.hoisted(() => ({ on: true }))
const go = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/people/staff' }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: () => true }))
vi.mock('@edforge/config/school-context-channel', async (orig) => ({ ...(await orig<object>()), navigateApp: go }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object; formatSchoolTime: (value: string | Date, options?: object) => string }>()
  return { ...real, formatSchoolTime: (value: string | Date, options?: object) => real.formatSchoolTime(value, { ...options, timeZone: 'America/Denver' }), useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: 'gregorian' }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))

import LeavePage from '../leave'

type Who = 'TenantAdmin' | SchoolRole
function open(who: Who) {
  const admin = who === 'TenantAdmin'
  const user = { id: 'me', email: 'me@school.example', name: 'Me', globalRole: admin ? 'TenantAdmin' : 'StandardUser', tenantId: SAMPLE.tenant.id, assignments: admin ? {} : { [SCHOOL]: who } }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(featureSwitchesKey(), { acadStudentLeave: flag.on })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<LeavePage />, { wrapper: Providers })
}
const section = (name: string | RegExp) => screen.findByRole('region', { name }, { timeout: 4000 })
const people = (el: HTMLElement) => within(el).getAllByRole('link').map((a) => a.textContent)
const queue = (answer: Parameters<typeof http.get>[1]) => server.use(http.get('/api/academics/leave-requests', answer))
const answerWith = (items: typeof STUDENT_LEAVE) =>
  queue(({ request }) => {
    const status = new URL(request.url).searchParams.get('status')
    return HttpResponse.json({ items: items.filter((l) => l.status === status) })
  })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  route.search = { whose: 'students' }
  net.online = true
  flag.on = true
  server.use(...sampleSchoolHandlers({ persona: 'principal' }))
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('whose leave each role is offered', () => {
  it.each([
    ['TenantAdmin', ['Staff', 'Students']],
    ['Principal', ['Staff', 'Students']],
    ['VicePrincipal', ['Staff', 'Students', 'My leave']],
  ] as const)('%s: %j', async (who, offered) => {
    open(who)
    expect(people(await section(/^Waiting for you/))).toHaveLength(5)
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(offered)
    expect(screen.getByRole('radio', { name: 'Students' })).toBeChecked()
  })

  it('a teacher: opens on the students of their classes, with their own leave beside it and no staff leave', async () => {
    server.use(...sampleSchoolHandlers({ persona: 'teacher' }))
    route.search = {}
    open('Teacher')
    expect(people(await section(/^Waiting for you/))).toEqual(['Zoe Morris 8 BSick · Feb 10 to 12 · 3 school daysAsked today 6:55 AM', 'Olivia Gordon 8 BFamily · Feb 16 · 1 school dayAsked 2 days ago'])
    expect(people(await section('In 11 A'))).toEqual(['Andre King 11 AFamily · Feb 16 to 17 · 2 school daysWaiting for 11 A’s homeroom teacher'])
    expect(screen.getByText('8 B and 11 A · 2 waiting for you')).toBeInTheDocument()
    expect(screen.getByText('Zoe’s leave started today and is still waiting for you.')).toBeInTheDocument()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Students', 'My leave'])
    expect(screen.getByRole('radio', { name: 'Students' })).toBeChecked()
    expect(screen.queryByText('Angelina Turner')).toBeNull()
  })

  it('with the switch off a leader has no control, and no request is read', async () => {
    const asked = vi.fn()
    queue(() => {
      asked()
      return HttpResponse.json({ items: [] })
    })
    flag.on = false
    open('Principal')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Leave' })).toBeInTheDocument())
    expect(screen.queryByRole('radio', { name: 'Students' })).toBeNull()
    expect(asked).not.toHaveBeenCalled()
  })
})

describe('what it says', () => {
  it('who is asking, for which school days, and what is approved ahead', async () => {
    open('Principal')
    expect(people(await section(/^Waiting for you/))).toEqual([
      'Zoe Morris 8 BSick · Feb 10 to 12 · 3 school daysAsked today 6:55 AM',
      'Kyle Rivera 7 ATravel · Feb 16 to 18 · 3 school daysAsked yesterday',
      'Andre King 11 AFamily · Feb 16 to 17 · 2 school daysAsked yesterday',
      'Olivia Gordon 8 BFamily · Feb 16 · 1 school dayAsked 2 days ago',
      'Brady Miller 9 AFamily · Feb 18 to 22 · 2 school daysAsked today 7:40 AM',
    ])
    expect(people(await section('Approved, coming up'))).toEqual(['Susanna Lindgren 9 BSick · Feb 10 to 11 · 2 school days', 'Owen Wright 8 BTravel · Feb 25 to 26 · 2 school days'])
    expect(screen.getByText('5 waiting · 2 away today · February 2027')).toBeInTheDocument()
    expect(screen.getByText('Zoe Morris’s leave started today and is still waiting.')).toBeInTheDocument()
    expect(screen.getByRole('gridcell', { name: 'Wednesday, Feb 10' }).textContent).toBe('10Zoe · 8 BSusanna · 9 B')
    expect(screen.getByText(/^As of /)).not.toHaveTextContent('offline')
  })

  it('without one that started today, names the next to start', async () => {
    answerWith(STUDENT_LEAVE.filter((l) => l.fromDate > TODAY))
    open('Principal')
    expect(await screen.findByText('Kyle Rivera’s leave is the next to start, on Tuesday, Feb 16.', undefined, { timeout: 4000 })).toBeInTheDocument()
  })

  it('a waiting row opens the request, and an approved one the student', async () => {
    open('Principal')
    const row = within(await section(/^Waiting for you/)).getAllByRole('link')[0]!
    expect(row).toHaveAttribute('href', `/people/leave?whose=students&req=${STUDENT_LEAVE[0]!.leaveId}`)
    await userEvent.click(row)
    const next = route.navigate.mock.calls.at(-1)![0] as { search: (prev: object) => object }
    expect(next.search({ whose: 'students' })).toEqual({ whose: 'students', req: STUDENT_LEAVE[0]!.leaveId })
    const ahead = within(await section(/^Approved/)).getAllByRole('link')[0]!
    await userEvent.click(ahead)
    expect(go).toHaveBeenCalledWith(expect.stringMatching(/^\/academics\/students\//))
  })

  describe('answering', () => {
    const ask = STUDENT_LEAVE[0]!
    const sent = vi.fn()
    const request = async (status = 200) => {
      server.use(http.patch('/api/academics/students/:studentId/leave-requests/:leaveId', async ({ request: r, params }) => {
        sent(params.studentId, params.leaveId, await r.json())
        return status === 200 ? HttpResponse.json({ ...ask, status: 'approved' }) : HttpResponse.json({ statusCode: status, message: 'No' }, { status })
      }))
      route.search = { whose: 'students', req: ask.leaveId }
      open('Principal')
      return screen.findByRole('dialog', { name: /^Leave request for/ }, { timeout: 4000 })
    }

    it('approves with the version that was read', async () => {
      const panel = await request()
      await userEvent.click(within(panel).getByRole('button', { name: /^Approve/ }))
      await waitFor(() => expect(sent).toHaveBeenCalledExactlyOnceWith(ask.studentId, ask.leaveId, { action: 'approve', version: ask.version }))
      expect(await screen.findByText(/^Approved\./)).toBeInTheDocument()
    })

    it('turns down with a reason the family sees, or none', async () => {
      const panel = await request()
      await userEvent.click(within(panel).getByRole('button', { name: 'Turn down' }))
      expect(panel).toHaveTextContent('optional')
      expect(panel).not.toHaveTextContent('the family sees')
      await userEvent.click(within(panel).getByRole('button', { name: 'Turn down' }))
      await waitFor(() => expect(sent).toHaveBeenLastCalledWith(ask.studentId, ask.leaveId, { action: 'reject', version: ask.version }))
    })

    it('a refusal keeps the panel and says nothing changed', async () => {
      const panel = await request(409)
      await userEvent.click(within(panel).getByRole('button', { name: /^Approve/ }))
      expect(await within(panel).findByRole('alert')).toHaveTextContent('Didn’t approve it. Nothing changed: the request is still waiting.')
    })

    const answeredBy = (by: string, patch = 409) => {
      const done = { ...ask, status: 'approved' as const, decidedBy: by, decidedAt: '2027-02-10T14:52:00.000Z', version: ask.version + 1 }
      let taken = false
      server.use(
        http.get('/api/academics/students/:studentId/leave-requests', () => HttpResponse.json({ items: [taken ? done : ask] })),
        http.get('/api/academics/leave-requests', ({ request: r }) => {
          const status = new URL(r.url).searchParams.get('status')
          return HttpResponse.json({ items: STUDENT_LEAVE.map((l) => (taken && l.leaveId === ask.leaveId ? done : l)).filter((l) => l.status === status) })
        }),
        http.get('/api/users/:userId/display-name', ({ params }) => HttpResponse.json({ userId: params.userId, displayName: 'Daniel Okafor' })),
        http.patch('/api/academics/students/:studentId/leave-requests/:leaveId', () => {
          taken = true
          return HttpResponse.json({ statusCode: patch, message: 'No' }, { status: patch })
        }),
      )
      route.search = { whose: 'students', req: ask.leaveId }
      open('Principal')
      return screen.findByRole('dialog', { name: /^Leave request for/ }, { timeout: 4000 })
    }

    it('someone else answered first: says who and what, with nothing left to press', async () => {
      const panel = await answeredBy('someone-else')
      await userEvent.click(within(panel).getByRole('button', { name: 'Turn down' }))
      await userEvent.click(within(panel).getByRole('button', { name: 'Turn down' }))
      await waitFor(() => expect(within(panel).getByRole('status')).toHaveTextContent('Someone changed this; here’s the latest. Daniel Okafor approved it at 7:52 AM, while you had it open.'))
      expect(panel).toHaveTextContent('by Daniel Okafor · 7:52 AM')
      expect(within(panel).queryByRole('button', { name: /^Approve|^Turn down|^Try again/ })).toBeNull()
    })

    it('an approval that landed with the reply lost counts as approved', async () => {
      const panel = await answeredBy('me', 500)
      await userEvent.click(within(panel).getByRole('button', { name: /^Approve/ }))
      expect(await screen.findByText(/^Approved\./)).toBeInTheDocument()
    })
  })

  it('reads in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    open('Principal')
    const waiting = await section(/तपाईंको जवाफ पर्खिँदै/)
    expect(people(waiting)[0]).toContain('३ विद्यालय दिन')
    expect(screen.getByRole('radio', { name: 'विद्यार्थी' })).toBeChecked()
  })
})

describe('the control', () => {
  it('writes the choice in the address and keeps the month', async () => {
    route.search = { whose: 'students', month: '2027-03-01' }
    open('Principal')
    await userEvent.click(await screen.findByRole('radio', { name: 'Staff' }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/leave', search: { whose: undefined, month: '2027-03-01' }, replace: true })
  })

  it('keeps the keyboard’s place when the arrows switch it', async () => {
    const view = open('Principal')
    route.navigate.mockImplementation(({ search }) => {
      route.search = search
      view.rerender(<LeavePage />)
    })
    ;(await screen.findByRole('radio', { name: 'Students' })).focus()
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Staff' })).toBeChecked())
    expect(screen.getByRole('radio', { name: 'Staff' })).toHaveFocus()
    route.navigate.mockReset()
  })
})

describe('states', () => {
  it('empty: says what arrives here', async () => {
    answerWith([])
    open('Principal')
    expect(await screen.findByRole('heading', { name: 'No student leave waiting' })).toBeInTheDocument()
    expect(screen.getByText('February 2027')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
  })

  it('offers Record leave, with or without requests', async () => {
    const list = open('Principal')
    await section(/^Waiting for you/)
    expect(screen.getByRole('button', { name: /^Record leave/ })).toBeInTheDocument()
    list.unmount()
    answerWith([])
    open('Principal')
    await screen.findByRole('heading', { name: 'No student leave waiting' })
    expect(screen.getByRole('button', { name: /^Record leave/ })).toBeInTheDocument()
  })

  it('error: says what didn’t load and tries again', async () => {
    queue(() => HttpResponse.json({ statusCode: 400, message: 'no' }, { status: 400 }))
    open('Principal')
    const alert = await screen.findByRole('alert', undefined, { timeout: 4000 })
    expect(alert).toHaveTextContent("Couldn't load student leave")
    expect(getDockPlace()?.asks).toBe(true)
    server.use(...sampleSchoolHandlers({ persona: 'principal' }))
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await section(/^Waiting for you/)).toBeInTheDocument()
  })

  it('loading: no count is guessed', () => {
    queue(() => new Promise<never>(() => undefined))
    const { container } = open('Principal')
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByText(/waiting|away today/)).toBeNull()
  })

  it('offline: says when it was read, and never that changes are kept', async () => {
    net.online = false
    open('Principal')
    await section(/^Waiting for you/)
    expect(screen.getByText(/^No internet · as of .* · leave can’t be changed until you’re back$/)).toBeInTheDocument()
    expect(screen.queryByText(/save/)).toBeNull()
  })

  it('a phone has the lists alone', async () => {
    setPhone()
    open('Principal')
    await section(/^Waiting for you/)
    expect(screen.queryByRole('grid')).toBeNull()
  })
})
