/**
 * People › Leave › My leave on the sample school (Wed Feb 10, 2027), through
 * the real hooks and the shared handlers: who has it, what it says of the
 * person's own year, and each state it can be in.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type RequestHandler } from 'msw'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { featureSwitchesKey } from '@edforge/api-client/features'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import type { SchoolRole } from '@edforge/types'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'
import { SAMPLE, sessionPersona } from '../../../../../test-utils/fixtures/sample-school'
import { ownLeave } from '../../../../../test-utils/fixtures/sample-school/day'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const route = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))
const net = vi.hoisted(() => ({ online: true }))
const flags = vi.hoisted(() => ({ on: [] as string[] }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/people/staff' }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeature: (key: string) => flags.on.includes(key) }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object }>()
  return { ...real, useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: 'gregorian' }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))

import LeavePage from '../leave'

function open(persona: string, { roles, handlers = [], students = true }: { roles?: Partial<Record<string, SchoolRole>>; handlers?: RequestHandler[]; students?: boolean } = {}) {
  const { persona: me, globalRole, schoolRole } = sessionPersona(persona)
  server.use(...handlers, ...sampleSchoolHandlers({ persona }))
  const user = { id: me.userId, email: 'me@school.example', name: 'Me', globalRole, tenantId: SAMPLE.tenant.id, assignments: roles ?? (schoolRole ? { [SCHOOL]: schoolRole } : {}) }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(featureSwitchesKey(), { acadStudentLeave: students })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return render(<LeavePage />, { wrapper: Providers })
}
const LEAD = 'You’ve been away 7 school days this year. 3 more are approved, and 1 is waiting on Margaret Whitfield.'
const lead = (text: string) => screen.findByRole('heading', { level: 2, name: text }, { timeout: 4000 })
const rows = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('listitem').map((r) => r.textContent)
const own = (answer: Parameters<typeof http.get>[1]) => http.get('/api/staff/:staffId/leave', answer)
const holding = (leaves: ReturnType<typeof ownLeave>) => ({ handlers: [own(() => HttpResponse.json({ items: leaves, hasMore: false }))] })
const TEACHER = sessionPersona('teacher').persona.staffId!
const YEAR = ownLeave(TEACHER)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  route.search = {}
  net.online = true
  flags.on = ['acadStaffSelfLeave']
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('who has My leave', () => {
  it.each(['accountant', 'counselor', 'nurse', 'staff', 'warden', 'driver'])('%s: only their own, with no control', async (persona) => {
    const school = vi.fn()
    open(persona, { handlers: [http.get('/api/schools/:schoolId/leave', () => void school()), http.get('/api/academics/leave-requests', () => void school())] })
    expect(await lead(LEAD)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(school).not.toHaveBeenCalled()
  })

  it.each(['teacher', 'vice-principal'])('%s: beside what they read of others', async (persona) => {
    route.search = { whose: 'mine' }
    open(persona)
    expect(await lead(LEAD)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'My leave' })).toBeChecked()
  })

  it.each(['admin', 'principal'])('%s decides leave and has none: a link to it opens Staff', async (persona) => {
    route.search = { whose: 'mine' }
    open(persona)
    expect(await screen.findByRole('radio', { name: 'Staff' })).toBeChecked()
    expect(screen.queryByRole('radio', { name: 'My leave' })).toBeNull()
  })

  it('a teacher who is also the principal here decides, so has no My leave', async () => {
    route.search = { whose: 'mine' }
    open('teacher', { roles: { [SCHOOL]: 'Principal' } })
    expect(await screen.findByRole('radio', { name: 'Staff' })).toBeChecked()
    expect(screen.queryByRole('radio', { name: 'My leave' })).toBeNull()
  })

  it.each<[string, Partial<Record<string, SchoolRole>>]>([
    ['no role at any school', {}],
    ['an empty role here', { [SCHOOL]: '' as SchoolRole }],
    ['a role only at another school', { elsewhere: 'Staff' }],
    ['a parent', { [SCHOOL]: 'Parent' }],
    ['a student', { [SCHOOL]: 'Student' }],
  ])('%s gets nothing, and nothing is read', async (_, roles) => {
    const asked = vi.fn()
    open('staff', { roles, handlers: [http.get('/api/*', () => void asked())] })
    expect(await screen.findByText("You can't open Leave")).toBeInTheDocument()
    expect(asked).not.toHaveBeenCalled()
  })

  it('with Students not switched on, a teacher has their own leave alone', async () => {
    open('teacher', { students: false })
    expect(await lead(LEAD)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).toBeNull()
  })
})

describe('what it says', () => {
  it('the year in one line, in days, and in what is ahead and over', async () => {
    open('staff')
    await lead(LEAD)
    expect(screen.getByText('Year 2026–27')).toBeInTheDocument()
    const year = screen.getByRole('img', { name: 'This year: 7 days taken, 3 approved ahead, 1 asked and waiting' })
    expect(year.textContent).toBe('December14151617February23418March232425')
    expect(within(screen.getByRole('region', { name: 'Coming up' })).getAllByRole('link').map((r) => r.textContent)).toEqual(['Personal · Feb 18Asked today · 1 school day · goes to Margaret WhitfieldWaiting', 'Annual · Mar 23 to 253 school days · approved Jan 26Approved'])
    expect(rows('Earlier this year')).toEqual(['Personal · Feb 2 to 43 days', 'Annual · Dec 14 to 174 days'])
    expect(screen.queryByText(/allowance|days left|balance/i)).toBeNull()
  })

  it.each<[string, (typeof YEAR)[number]['startDate'][], string]>([
    ['only leave taken', ['2026-12-14'], 'You’ve been away 4 school days this year.'],
    ['taken and waiting', ['2026-12-14', '2027-02-18'], 'You’ve been away 4 school days this year. 1 school day is waiting on Margaret Whitfield.'],
    ['nothing taken yet', ['2027-02-18', '2027-03-23'], 'You haven’t been away this year. 3 school days are approved, and 1 is waiting on Margaret Whitfield.'],
    ['only approved', ['2027-03-23'], 'You haven’t been away this year. 3 school days are approved.'],
  ])('%s', async (_, starts, says) => {
    open('staff', holding(YEAR.filter((l) => starts.includes(l.startDate))))
    expect(await lead(says)).toBeInTheDocument()
  })

  it('names the principal in words when the school’s record can’t be read', async () => {
    open('staff', { handlers: [http.get('/api/schools/:schoolId', () => HttpResponse.json({}, { status: 403 }))] })
    expect(await lead('You’ve been away 7 school days this year. 3 more are approved, and 1 is waiting on the principal.')).toBeInTheDocument()
  })

  it('reads every page of a long record', async () => {
    open('staff', {
      handlers: [
        own(({ request }) => {
          const second = new URL(request.url).searchParams.get('cursor') === 'next'
          return HttpResponse.json(second ? { items: YEAR.slice(2), hasMore: false } : { items: YEAR.slice(0, 2), hasMore: true, lastEvaluatedKey: 'next' })
        }),
      ],
    })
    expect(await lead(LEAD)).toBeInTheDocument()
  })

  it('reads in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    open('staff')
    expect(await screen.findByRole('region', { name: 'आउँदै' }, { timeout: 4000 })).toHaveTextContent('पर्खिँदै')
    expect(screen.getByRole('heading', { level: 2, name: /यो वर्ष तपाईं ७ विद्यालय दिन अनुपस्थित/ })).toBeInTheDocument()
  })
})

describe('asking for leave', () => {
  it('has no page yet: a real school sees no button and no promise of one', async () => {
    flags.on = []
    open('staff')
    await lead(LEAD)
    expect(screen.queryByRole('button', { name: 'Ask for leave' })).toBeNull()
    expect(screen.queryByText(/take back a request/)).toBeNull()
    expect(getDockPlace()?.jobs).toEqual({})
  })

  it('the captures draw it: in the header on a desktop, in the dock on a phone', async () => {
    open('staff')
    await lead(LEAD)
    expect(screen.getByRole('button', { name: 'Ask for leave' })).toHaveClass('filled')
    expect(screen.getByText(/take back a request/)).toBeInTheDocument()
    cleanup()
    setPhone()
    open('staff')
    await lead(LEAD)
    expect(screen.queryByRole('button', { name: 'Ask for leave' })).toBeNull()
    expect(getDockPlace()?.jobs).toHaveProperty('Ask for leave')
  })
})

describe('states', () => {
  it('empty: says so, with the one button inside it', async () => {
    open('staff', holding([]))
    expect(await lead('No leave yet this year')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ask for leave' })).toHaveLength(1)
    expect(screen.queryByRole('img', { name: /This year/ })).toBeNull()
  })

  it('a login with no staff record reads no leave', async () => {
    const asked = vi.fn()
    open('staff', { handlers: [http.get('/api/users/:userId', ({ params }) => HttpResponse.json({ userId: params.userId, firstName: 'A', lastName: 'B' })), own(() => void asked())] })
    expect(await lead('No leave yet this year')).toBeInTheDocument()
    expect(asked).not.toHaveBeenCalled()
  })

  it('error: says what didn’t load and tries again', async () => {
    open('staff', { handlers: [own(() => HttpResponse.json({ message: 'no' }, { status: 400 }))] })
    const alert = await screen.findByRole('alert', undefined, { timeout: 4000 })
    expect(alert).toHaveTextContent("Couldn't load your leave")
    expect(screen.getByRole('button', { name: 'Ask for leave' })).not.toHaveClass('filled')
    server.use(...sampleSchoolHandlers({ persona: 'staff' }))
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await lead(LEAD)).toBeInTheDocument()
  })

  it('loading: no number is guessed', async () => {
    const { container } = open('staff', { handlers: [own(() => new Promise<never>(() => undefined))] })
    await waitFor(() => expect(container.querySelector('[aria-busy="true"]')).not.toBeNull())
    expect(screen.queryByText(/away/)).toBeNull()
  })

  it('offline: when it was read, and nothing can be asked', async () => {
    net.online = false
    open('staff')
    await lead(LEAD)
    expect(screen.getByText(/^No internet · as of .* · leave can’t be changed until you’re back$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ask for leave' })).toBeInTheDocument()
  })
  it('what is coming up opens the person’s own leave; what is over does not', async () => {
    open('staff')
    await lead(LEAD)
    const links = within(screen.getByRole('region', { name: 'Coming up' })).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    await userEvent.click(links[0]!)
    expect(route.navigate).toHaveBeenCalledWith({ to: '/staff/$staffId', params: { staffId: expect.any(String) }, search: { tab: 'leave' } })
    expect(within(screen.getByRole('region', { name: 'Earlier this year' })).queryByRole('link')).toBeNull()
  })
})

describe('taking a request back', () => {
  const cancels = () => {
    const sent = vi.fn()
    return { sent, handler: http.patch('/api/staff/:staffId/leave/:leaveId/cancel', async ({ request }) => {
      sent(await request.json())
      return HttpResponse.json(YEAR[0])
    }) }
  }
  const button = () => within(screen.getByRole('region', { name: 'Coming up' })).getByRole('button', { name: 'Take it back, Personal · Feb 18' })

  it('is offered on the waiting request alone, and sends only after a yes', async () => {
    const { sent, handler } = cancels()
    open('staff', { handlers: [handler] })
    await lead(LEAD)
    expect(screen.getAllByRole('button', { name: /^Take it back, / })).toHaveLength(1)
    await userEvent.click(button())
    const sheet = await screen.findByRole('alertdialog')
    expect(sheet).toHaveTextContent('Take back this leave?')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Keep it' }))
    expect(sent).not.toHaveBeenCalled()
    await userEvent.click(button())
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }))
    await waitFor(() => expect(sent).toHaveBeenCalledWith({ cancellationReason: 'Taken back by the person who asked' }))
  })

  it('says it did not save, keeps the box open and tries again', async () => {
    let tries = 0
    open('staff', { handlers: [http.patch('/api/staff/:staffId/leave/:leaveId/cancel', () => (++tries === 1 ? HttpResponse.json({ message: 'no' }, { status: 400 }) : HttpResponse.json(YEAR[0])))] })
    await lead(LEAD)
    await userEvent.click(button())
    const box = await screen.findByRole('alertdialog')
    await userEvent.click(within(box).getByRole('button', { name: 'Take it back' }))
    await waitFor(() => expect(box).toHaveTextContent('Your request is still waiting on Margaret Whitfield.'))
    await userEvent.click(within(box).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(tries).toBe(2)
  })

  it('approved in the meantime: says who approved it, and offers only Close', async () => {
    let approved = false
    const leaves = () => YEAR.map((l) => (approved && l.status === 'pending' ? { ...l, status: 'approved' as const, approvedByName: 'Dana Cole' } : l))
    open('staff', {
      handlers: [
        own(() => HttpResponse.json({ items: leaves(), hasMore: false })),
        http.patch('/api/staff/:staffId/leave/:leaveId/cancel', () => {
          approved = true
          return HttpResponse.json({ message: 'decided' }, { status: 403 })
        }),
      ],
    })
    await lead(LEAD)
    await userEvent.click(button())
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }))
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('Dana Cole approved Personal · Feb 18'))
    const box = screen.getByRole('alertdialog')
    expect(within(box).getAllByRole('button').map((b) => b.textContent)).toEqual(['Close'])
    await userEvent.click(within(box).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Take it back/ })).toBeNull())
  })

  const yes = async () => {
    await lead(LEAD)
    await userEvent.click(button())
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }))
  }
  /** The year, with the waiting request as `now` says, or a failed read. */
  const reads = (now: () => 'pending' | 'cancelled' | 'approved' | 'unread') =>
    own(() => {
      const status = now()
      if (status === 'unread') return HttpResponse.json({ message: 'down' }, { status: 400 })
      return HttpResponse.json({ items: YEAR.map((l) => (l.status === 'pending' ? { ...l, status } : l)), hasMore: false })
    })
  const cancel = (answer: () => Response) => http.patch('/api/staff/:staffId/leave/:leaveId/cancel', answer)

  it('taken back but the answer was lost: the read says so, and it counts as done', async () => {
    let status: 'pending' | 'cancelled' = 'pending'
    open('staff', { handlers: [reads(() => status), cancel(() => ((status = 'cancelled'), HttpResponse.error()))] })
    await yes()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.queryByRole('button', { name: /^Take it back/ })).toBeNull()
  })

  it('the answer and the read both lost: says it is not known', async () => {
    let status: 'pending' | 'unread' = 'pending'
    open('staff', { handlers: [reads(() => status), cancel(() => ((status = 'unread'), HttpResponse.error()))] })
    await yes()
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('No answer came back, so this may have been saved.'))
    expect(screen.getByRole('alertdialog')).not.toHaveTextContent('still waiting')
  })

  it('cannot be checked first: nothing is sent', async () => {
    const { sent, handler } = cancels()
    let status: 'pending' | 'unread' = 'pending'
    open('staff', { handlers: [handler, reads(() => status)] })
    await lead(LEAD)
    await userEvent.click(button())
    status = 'unread'
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }))
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('couldn’t be checked, so nothing was sent.'))
    expect(sent).not.toHaveBeenCalled()
  })

  it('approved with no approver named: names nobody as the approver', async () => {
    let status: 'pending' | 'approved' = 'pending'
    open('staff', { handlers: [reads(() => status), cancel(() => ((status = 'approved'), HttpResponse.json({ message: 'decided' }, { status: 403 })))] })
    await yes()
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('Personal · Feb 18 was approved a moment ago'))
    expect(screen.getByRole('alertdialog')).not.toHaveTextContent('Margaret Whitfield approved')
  })

  it('taken back with the refresh failing: the row loses its button', async () => {
    let status: 'pending' | 'unread' = 'pending'
    const saved = { ...YEAR.find((l) => l.status === 'pending')!, status: 'cancelled' as const }
    open('staff', { handlers: [reads(() => status), cancel(() => ((status = 'unread'), HttpResponse.json(saved)))] })
    await yes()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Take it back/ })).toBeNull())
  })

  it('approved before the yes: nothing is cancelled', async () => {
    const { sent, handler } = cancels()
    let approved = false
    open('staff', { handlers: [handler, own(() => HttpResponse.json({ items: YEAR.map((l) => (approved && l.status === 'pending' ? { ...l, status: 'approved' as const } : l)), hasMore: false }))] })
    await lead(LEAD)
    await userEvent.click(button())
    approved = true
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }))
    await waitFor(() => expect(screen.getByRole('alertdialog')).toHaveTextContent('This leave is already approved'))
    expect(sent).not.toHaveBeenCalled()
  })

  it('is off with no internet, and absent where the school has not switched asking on', async () => {
    net.online = false
    open('staff')
    await lead(LEAD)
    expect(button()).toBeDisabled()
    cleanup()
    net.online = true
    flags.on = []
    open('staff')
    await lead(LEAD)
    expect(screen.queryByRole('button', { name: /^Take it back/ })).toBeNull()
  })
})
