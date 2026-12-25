/**
 * People › Leave › a waiting request, opened on the sample school (Wed Feb 10, 2027) through the real hooks:
 * what it says, who may answer, what is sent, and what a failure leaves behind.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { useState, type ReactNode } from 'react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../test-utils/phone'
import { SAMPLE, sessionPersona } from '../../../../../test-utils/fixtures/sample-school'
import { STAFF_LEAVE } from '../../../../../test-utils/fixtures/sample-school/day'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const net = vi.hoisted(() => ({ online: true }))
const world = vi.hoisted(() => ({ archetype: 'GENERIC', calendar: 'gregorian', search: {} as Record<string, unknown>, rerender: () => {}, left: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => (to: { to: string; search: object | ((prev: object) => object) }) => {
    if (to.to !== '/leave') return void world.left(to)
    world.search = (typeof to.search === 'function' ? to.search(world.search) : to.search) as Record<string, unknown>
    world.rerender()
  },
  useSearch: () => world.search,
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/people/staff' }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: world.archetype }) }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object }>()
  return { ...real, useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: world.calendar }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))

import LeavePage from '../leave'

const ASK = STAFF_LEAVE.find((l) => l.staffName === 'Angelina Turner')!
const REASON = 'My sister’s wedding in Boulder. I travel on Friday morning.'
const past = (id: string, startDate: string, endDate: string): LeaveRequestResponseDto => ({ ...ASK, leaveId: id, startDate, endDate, leaveType: 'sick', status: 'approved' })
const approved = vi.fn()
const refused = vi.fn()
const held: { ask: LeaveRequestResponseDto; refuse?: 'before' | 'after'; stale?: boolean } = { ask: ASK }

function Page() {
  const [, set] = useState(0)
  world.rerender = () => set((v) => v + 1)
  return <LeavePage />
}
async function open(persona = 'principal', named: RegExp = /^Leave request/) {
  const { persona: me, globalRole, schoolRole } = sessionPersona(persona)
  server.use(
    http.get('/api/schools/:schoolId/leave', () => HttpResponse.json({ items: STAFF_LEAVE.map((l) => (l.leaveId === ASK.leaveId && !held.stale ? held.ask : l)), truncated: false })),
    http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: [held.ask, past('p1', '2026-12-10', '2026-12-10'), past('p2', '2027-01-14', '2027-01-15')], hasMore: false })),
    http.patch('/api/staff/:staffId/leave/:leaveId/approve', async ({ request, params }) => {
      approved(params.staffId, params.leaveId, await request.json())
      if (held.refuse !== 'before') held.ask = { ...held.ask, status: 'approved' }
      return held.refuse ? HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }) : HttpResponse.json(held.ask)
    }),
    http.patch('/api/staff/:staffId/leave/:leaveId/reject', async ({ request, params }) => {
      refused(params.staffId, params.leaveId, await request.json())
      if (held.refuse !== 'before') held.ask = { ...held.ask, status: 'rejected' }
      return held.refuse ? HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }) : HttpResponse.json(held.ask)
    }),
    ...sampleSchoolHandlers({ persona }),
  )
  const user = { id: me.userId, email: 'me@school.example', name: 'Me', globalRole, tenantId: SAMPLE.tenant.id, assignments: schoolRole ? { [SCHOOL]: schoolRole } : {} }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  render(<Page />, { wrapper: Providers })
  // A phone lists the request twice: what waits, then the month by week.
  await userEvent.click((await screen.findAllByRole('link', { name: /^Angelina Turner/ }, { timeout: 4000 }))[0]!)
  return screen.findByRole('dialog', { name: named })
}
const button = (panel: HTMLElement, name: string) => within(panel).findByRole('button', { name })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  net.online = true
  held.ask = { ...ASK, reason: REASON }
  held.refuse = undefined
  held.stale = undefined
  Object.assign(world, { archetype: 'GENERIC', calendar: 'gregorian', search: {} })
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('what it says', () => {
  it('who asks, for which school days and why, their year, and who else is away', async () => {
    const panel = await open()
    expect(panel).toHaveTextContent('Teacher · English · asked 2 days ago')
    expect(panel).toHaveTextContent('Personal leave, 2 school days')
    expect(panel).toHaveTextContent('Friday, Feb 12 and Tuesday, Feb 16')
    expect(panel).toHaveTextContent(`“${REASON}”`)
    expect(panel).toHaveTextContent('The reason is seen by the school’s leaders and Angelina only.')
    await waitFor(() => expect(panel).toHaveTextContent('Her leave this year3 days taken · 1 in December, 2 in January5 with this'))
    expect(panel).toHaveTextContent('Ryan DoyleTraining till Feb 12')
    expect(screen.getByRole('link', { name: /^Angelina Turner/ })).toHaveAttribute('aria-current', 'true')
  })

  it('someone whose record has no gender: the heading says nobody’s', async () => {
    held.ask = { ...ASK, staffId: STAFF_LEAVE.find((l) => l.staffName === 'Ryan Doyle')!.staffId }
    const panel = await open()
    expect(await within(panel).findByRole('heading', { name: 'Leave this year' })).toBeInTheDocument()
  })

  it('half a day says which half, and no reason leaves no line about it', async () => {
    held.ask = { ...ASK, startDate: '2027-02-12', endDate: '2027-02-12', durationType: 'half_day_am', reason: undefined }
    const panel = await open()
    expect(panel).toHaveTextContent('Personal leave, half a school day')
    expect(panel).toHaveTextContent('Friday, Feb 12, morning')
    expect(panel).not.toHaveTextContent(/The reason|“/)
    expect(await button(panel, 'Approve half a day')).toBeInTheDocument()
  })
})

describe('who answers', () => {
  it.each(['admin', 'principal'])('%s approves it', async (persona) => {
    const panel = await open(persona)
    await userEvent.click(await button(panel, 'Approve 2 days'))
    await waitFor(() => expect(approved).toHaveBeenCalledExactlyOnceWith(ASK.staffId, ASK.leaveId, {}))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Leave request/ })).toBeNull())
    expect(await screen.findByText('Approved. Angelina Turner’s leave is on the board.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('region', { name: /^Waiting for you/ })).not.toHaveTextContent('Angelina'))
  })

  it('an answered request stays marked, and Record leave quiet, until the list comes back without it', async () => {
    held.stale = true
    const panel = await open()
    await userEvent.click(await button(panel, 'Approve 2 days'))
    expect(await screen.findByText(/^Approved\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Angelina Turner/ })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('button', { name: 'Record leave' })).not.toHaveClass('filled')
  })

  it('a vice principal reads it, and sees who will', async () => {
    const panel = await open('vice-principal')
    await waitFor(() => expect(panel).toHaveTextContent('Waiting for Margaret Whitfield, the principal, to decide.'))
    expect(within(panel).getAllByRole('button')).toHaveLength(1)
  })

  it('turning down asks why first, sends the reason, and offers no Undo the server can’t keep', async () => {
    const panel = await open()
    await userEvent.click(await button(panel, 'Turn down'))
    const why = within(panel).getByRole('textbox', { name: /^Why/ })
    expect(why).toHaveFocus()
    expect(panel).toHaveTextContent('Why Angelina sees this')
    expect(refused).not.toHaveBeenCalled()
    await userEvent.type(why, 'Two teachers are already away that Friday')
    await userEvent.click(await button(panel, 'Turn down'))
    await waitFor(() => expect(refused).toHaveBeenCalledExactlyOnceWith(ASK.staffId, ASK.leaveId, { rejectionReason: 'Two teachers are already away that Friday' }))
    expect(await screen.findByText(/^Turned down\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(approved).not.toHaveBeenCalled()
  })

  it('Turn down stays off until a reason is typed, and Back returns to the request', async () => {
    const panel = await open()
    await userEvent.click(await button(panel, 'Turn down'))
    await userEvent.click(await button(panel, 'Back'))
    expect(within(panel).queryByRole('textbox')).toBeNull()
    await waitFor(() => expect(within(panel).getByRole('button', { name: 'Turn down' })).toHaveFocus())
    await userEvent.click(await button(panel, 'Turn down'))
    const send = await button(panel, 'Turn down')
    expect(send).toHaveAttribute('aria-disabled', 'true')
    await userEvent.type(within(panel).getByRole('textbox'), '   ')
    await userEvent.click(send)
    expect(send).toHaveAttribute('aria-disabled', 'true')
    await userEvent.type(within(panel).getByRole('textbox'), 'Exams')
    expect(send).not.toHaveAttribute('aria-disabled')
    expect(refused).not.toHaveBeenCalled()
  })
})

describe('when it can’t be saved', () => {
  it('a refusal keeps the panel, says nothing changed, and tries again', async () => {
    held.refuse = 'before'
    const panel = await open()
    await userEvent.click(await button(panel, 'Approve 2 days'))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Didn’t approve it. Nothing changed: Angelina still sees it as waiting.')
    held.refuse = undefined
    await userEvent.click(await button(panel, 'Try again'))
    expect(await screen.findByText(/^Approved\./)).toBeInTheDocument()
  })

  it('turning down that fails keeps the reason, and says so', async () => {
    held.refuse = 'before'
    const panel = await open()
    await userEvent.click(await button(panel, 'Turn down'))
    await userEvent.type(within(panel).getByRole('textbox'), 'Exams')
    await userEvent.click(await button(panel, 'Turn down'))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Didn’t turn it down. Nothing changed: Angelina still sees it as waiting.')
    expect(within(panel).getByRole('textbox')).toHaveValue('Exams')
  })

  it('an answer that was lost on the way back counts as approved', async () => {
    held.refuse = 'after'
    const panel = await open()
    await userEvent.click(await button(panel, 'Approve 2 days'))
    expect(await screen.findByText(/^Approved\./)).toBeInTheDocument()
    expect(approved).toHaveBeenCalledTimes(1)
  })

  it('offline: approving is off and says when', async () => {
    net.online = false
    const panel = await open()
    expect(panel).toHaveTextContent('No internet. Decide when you’re back online.')
    const yes = await button(panel, 'Approve 2 days')
    expect(yes).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(yes)
    expect(approved).not.toHaveBeenCalled()
  })
})

describe('on an iPad, on a phone and in Nepali', () => {
  it.each([['iPad', setTablet], ['phone', setPhone]] as const)('the same request on an %s', async (_, size) => {
    size()
    const panel = await open()
    await userEvent.click(await button(panel, 'Approve 2 days'))
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1))
  })

  it('closes, and the row is no longer marked', async () => {
    const panel = await open()
    await userEvent.click(await button(panel, 'Close'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('link', { name: /^Angelina Turner/ })).not.toHaveAttribute('aria-current')
  })

  it('a school in Nepal: its own word for the leave, in its language', async () => {
    await initI18n().changeLanguage('ne')
    world.archetype = 'PABSON'
    const panel = await open('principal', /^Angelina Turner को बिदा अनुरोध$/)
    expect(panel).toHaveTextContent('भैपरी बिदा, २ विद्यालय दिन')
    expect(panel).not.toHaveTextContent(/leaveBoard|Feb/)
  })
})
