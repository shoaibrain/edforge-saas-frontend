/**
 * People › Leave › Ask for leave on the sample school (Wed Feb 10, 2027), through the real hooks and
 * the handlers the captures use: who can ask, what is said before it is sent, and what is sent.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getResponse, http, HttpResponse, type RequestHandler } from 'msw'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { featureSwitchesKey } from '@edforge/api-client/features'
import { getDockPlace } from '@edforge/config/dock-place'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../test-utils/phone'
import { SAMPLE, sessionPersona } from '../../../../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'
import { askLeaveScenario } from '../../../../../test-utils/scenarios/ask-leave'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const net = vi.hoisted(() => ({ online: true }))
const world = vi.hoisted(() => ({ archetype: 'GENERIC', calendar: 'gregorian', search: {} as object }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => world.search,
  useRouter: () => ({ buildLocation: () => ({ publicHref: '/people/staff' }) }),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: world.archetype }) }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: (flag: string) => ['acadStudentLeaveQueue', 'acadLeaveAsk'].includes(flag) }))
vi.mock('@edforge/date-utils', async (orig) => {
  const real = await orig<{ useSchoolDate: () => object }>()
  return { ...real, useSchoolToday: () => TODAY, useSchoolDate: () => ({ ...real.useSchoolDate(), today: TODAY, calendar: world.calendar }) }
})
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useOnlineStatus: () => net.online }))

import LeavePage from '../leave'

const sent = vi.fn()
/** What is sent, watched on its way to the scenario's own answer. */
const watch = http.post('/api/staff/:staffId/leave', async ({ request, params }) => void sent(params.staffId, await request.clone().json()))
const cancelled = vi.fn()
const watchCancel = http.patch('/api/staff/:staffId/leave/:leaveId/cancel', async ({ request }) => void cancelled(await request.clone().json()))

function open(persona = 'staff', state = 'default', first: RequestHandler[] = []) {
  const { persona: me, globalRole, schoolRole } = sessionPersona(persona)
  server.use(...first, watch, watchCancel, ...askLeaveScenario(`people-leave-ask-for-leave:${state}`)!, ...sampleSchoolHandlers({ persona }))
  const user = { id: me.userId, email: 'me@school.example', name: 'Me', globalRole, tenantId: SAMPLE.tenant.id, assignments: schoolRole ? { [SCHOOL]: schoolRole } : {} }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(featureSwitchesKey(), { acadStudentLeave: true })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  render(<LeavePage />, { wrapper: Providers })
  return me.staffId!
}
const ask = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Ask for leave' }, { timeout: 4000 }))
  return screen.findByRole('dialog', { name: 'Ask for leave' })
}
const choose = (sheet: HTMLElement, name: string) => userEvent.click(within(sheet).getByRole('radio', { name }))
const chooseType = async (sheet: HTMLElement, name: string) => {
  await userEvent.click(within(sheet).getByRole('button', { name: /^Which leave/ }))
  await userEvent.click(within(sheet).getByRole('menuitemradio', { name }))
}
const button = (sheet: HTMLElement, name: string) => within(sheet).findByRole('button', { name })
const pickDates = async (sheet: HTMLElement, from: string, to: string) => {
  await choose(sheet, 'Pick dates')
  fireEvent.change(within(sheet).getByLabelText('From'), { target: { value: from } })
  fireEvent.change(within(sheet).getByLabelText('To'), { target: { value: to } })
}
const HELP = '1 school day · Friday, Feb 19 is a staff learning day, so it isn’t counted'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  net.online = true
  Object.assign(world, { archetype: 'GENERIC', calendar: 'gregorian', search: { whose: 'mine' } })
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('who can ask', () => {
  it.each(['teacher', 'vice-principal', 'accountant', 'counselor', 'nurse', 'staff', 'warden', 'driver'])('%s asks for their own', async (persona) => {
    const staffId = open(persona)
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await choose(sheet, 'Feb 18 to 19')
    await userEvent.click(await button(sheet, 'Ask for 1 day off'))
    await waitFor(() => expect(sent).toHaveBeenCalledWith(staffId, { leaveType: 'personal', startDate: '2027-02-18', endDate: '2027-02-18', durationType: 'full_day' }))
  })

  it.each(['admin', 'principal'])('%s decides leave, and has no ask', async (persona) => {
    open(persona)
    expect(await screen.findByRole('radio', { name: 'Staff' })).toBeChecked()
    expect(screen.queryByRole('button', { name: 'Ask for leave' })).toBeNull()
  })
})

describe('the sheet', () => {
  it('starts with nothing chosen, and its button sends nothing', async () => {
    open()
    const sheet = await ask()
    expect(within(sheet).getByRole('button', { name: 'Which leave Choose' })).toBeInTheDocument()
    expect(within(sheet).getByText('Pick a leave and a day')).toBeInTheDocument()
    const go = await button(sheet, 'Ask for leave')
    expect(go).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(go)
    expect(sent).not.toHaveBeenCalled()
  })

  it('names the closed day, says who decides, and sends the reason', async () => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await choose(sheet, 'Feb 18 to 19')
    expect(await within(sheet).findByText(HELP)).toBeInTheDocument()
    expect(within(sheet).getByText('Margaret Whitfield').closest('p')).toHaveTextContent('Goes to Margaret Whitfield. You’ll see the answer here and in your notifications.')
    await userEvent.type(within(sheet).getByRole('textbox', { name: /Why/ }), 'Parent-teacher meeting')
    await userEvent.click(await button(sheet, 'Ask for 1 day off'))
    await waitFor(() => expect(sent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ reason: 'Parent-teacher meeting' })))
  })

  it('lists the school’s own leave types, the four common ones first; Escape closes the list and not the sheet', async () => {
    open()
    const sheet = await ask()
    const field = within(sheet).getByRole('button', { name: 'Which leave Choose' })
    await userEvent.click(field)
    const menu = within(sheet).getByRole('menu', { name: 'Which leave' })
    expect(within(menu).getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual([
      'Sick', 'Personal', 'Annual', 'Unpaid', 'Bereavement', 'Family', 'Jury duty', 'Maternity', 'Military', 'Paternity', 'Sabbatical', 'Training', 'Other',
    ])
    expect(within(menu).getByRole('menuitemradio', { name: 'Sick' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{Escape}')
    expect(within(sheet).queryByRole('menu')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Ask for leave' })).toBeInTheDocument()
    expect(field).toHaveFocus()
    await chooseType(sheet, 'Bereavement')
    await choose(sheet, 'Tomorrow')
    await userEvent.click(await button(sheet, 'Ask for 1 day off'))
    await waitFor(() => expect(sent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ leaveType: 'bereavement' })))
  })

  it('counts next week without its holiday and its staff day', async () => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Annual')
    await choose(sheet, 'Next week')
    expect(await within(sheet).findByText('3 school days · the school is closed on 2 of them, so they aren’t counted')).toBeInTheDocument()
    await userEvent.click(await button(sheet, 'Ask for 3 days off'))
    await waitFor(() => expect(sent).toHaveBeenCalledWith(expect.anything(), { leaveType: 'annual', startDate: '2027-02-16', endDate: '2027-02-18', durationType: 'full_day' }))
  })

  it('takes any two dates', async () => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await pickDates(sheet, '2027-03-04', '2027-03-05')
    expect(await within(sheet).findByText('2 school days · Thursday, Mar 4 and Friday, Mar 5')).toBeInTheDocument()
    expect(await button(sheet, 'Ask for 2 days off')).not.toHaveAttribute('aria-disabled')
  })

  it.each([
    ['a day gone by', '2027-02-08', '2027-02-11', 'Pick today or a later day.'],
    ['the last before the first', '2027-03-05', '2027-03-04', 'The last day is before the first.'],
    ['a mistyped year', '2027-03-05', '9027-03-05', 'Pick days within the next year.'],
    ['a weekend', '2027-02-13', '2027-02-14', 'The school is closed on the days you picked.'],
  ])('%s: says so beside the days once pressed, and sends nothing', async (_, from, to, says) => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await pickDates(sheet, from, to)
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Ask for leave' })).not.toHaveAttribute('aria-disabled'))
    expect(within(sheet).queryByRole('alert')).toBeNull()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Ask for leave' }))
    expect(within(sheet).getByRole('alert')).toHaveTextContent(says)
    expect(sent).not.toHaveBeenCalled()
  })

  it('half a day is for one school day', async () => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Sick')
    await choose(sheet, 'Next week')
    await choose(sheet, 'Morning')
    await userEvent.click(await button(sheet, 'Ask for half a day off'))
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Half a day is for one school day. Pick one day.')
    await choose(sheet, 'Tomorrow')
    expect(await within(sheet).findByText('Half a school day · Thursday, Feb 11')).toBeInTheDocument()
    await userEvent.click(await button(sheet, 'Ask for half a day off'))
    await waitFor(() => expect(sent).toHaveBeenCalledWith(expect.anything(), { leaveType: 'sick', startDate: '2027-02-11', endDate: '2027-02-11', durationType: 'half_day_am' }))
  })

  it('says when the school calendar did not load, and still asks', async () => {
    open('staff', 'default', [http.get('/api/schools/:schoolId/calendar-dates', ({ request }) => (new URL(request.url).searchParams.get('endDate') === '2027-02-20' ? HttpResponse.json({}, { status: 400 }) : undefined))])
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await choose(sheet, 'Feb 18 to 19')
    expect(await within(sheet).findByText(/The school calendar didn’t load/)).toBeInTheDocument()
    expect(await button(sheet, 'Ask for 2 days off')).toBeInTheDocument()
  })

  it('keeps what was written when it is closed and opened again', async () => {
    open()
    let sheet = await ask()
    await chooseType(sheet, 'Personal')
    await userEvent.type(within(sheet).getByRole('textbox', { name: /Why/ }), 'Move')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    sheet = await ask()
    expect(within(sheet).getByRole('button', { name: 'Which leave Personal' })).toBeInTheDocument()
    expect(within(sheet).getByRole('textbox', { name: /Why/ })).toHaveValue('Move')
  })

  it('offline: says so, and sends nothing', async () => {
    open()
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    net.online = false
    await choose(sheet, 'Feb 18 to 19')
    expect(sheet).toHaveTextContent('No internet. Ask when you’re back online.')
    const go = await button(sheet, 'Ask for 1 day off')
    expect(go).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(go)
    expect(sent).not.toHaveBeenCalled()
  })

  it('opens from the dock on a phone', async () => {
    setPhone()
    open()
    await screen.findByRole('heading', { level: 2, name: /You’ve been away 7 school days/ }, { timeout: 4000 })
    act(() => getDockPlace()!.jobs!['Ask for leave']!.onPress())
    expect(await screen.findByRole('dialog', { name: 'Ask for leave' })).toBeInTheDocument()
  })

  it('reads in Nepali, in the archetype’s words and the school’s own calendar', async () => {
    Object.assign(world, { archetype: 'PABSON', calendar: 'bikram_sambat' })
    await initI18n().changeLanguage('ne')
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'बिदा माग्नुहोस्' }, { timeout: 4000 }))
    const sheet = await screen.findByRole('dialog', { name: 'बिदा माग्नुहोस्' })
    await userEvent.click(within(sheet).getByRole('radio', { name: 'भोलि' }))
    expect(await within(sheet).findByText(/^१ विद्यालय दिन · बिहीबार/)).toBeInTheDocument()
    expect(sheet.textContent).not.toMatch(/leaveBoard|leaveTypes/)
  })
})

describe('sending it', () => {
  const send = async () => {
    const sheet = await ask()
    await chooseType(sheet, 'Personal')
    await choose(sheet, 'Feb 18 to 19')
    await userEvent.click(await button(sheet, 'Ask for 1 day off'))
    return sheet
  }

  it('closes, says who decides, shows it waiting, and Undo takes it back', async () => {
    open('staff', 'sent')
    await send()
    expect(await screen.findByText('Asked for Feb 18. Margaret Whitfield decides.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const ahead = () => screen.getByRole('region', { name: 'Coming up' })
    await waitFor(() => expect(ahead()).toHaveTextContent('Personal · Feb 18Asked today · 1 school day · goes to Margaret WhitfieldWaiting'))
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(cancelled).toHaveBeenCalledWith({ cancellationReason: 'Taken back by the person who asked' }))
    expect(await screen.findByText('Request taken back. Margaret Whitfield has nothing to decide.')).toBeInTheDocument()
    await waitFor(() => expect(ahead()).not.toHaveTextContent('Feb 18'))
  })

  it('says when it could not be taken back', async () => {
    open('staff', 'sent', [http.patch('/api/staff/:staffId/leave/:leaveId/cancel', () => HttpResponse.json({}, { status: 400 }))])
    await send()
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Couldn’t take it back. Margaret Whitfield still has it.')).toBeInTheDocument()
  })

  it('a failed send keeps the ask, says so beside the button, and tries again', async () => {
    let fail = true
    open('staff', 'sent', [http.post('/api/staff/:staffId/leave', () => (fail ? HttpResponse.json({}, { status: 500 }) : undefined))])
    const sheet = await send()
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Didn’t send. Your ask is still here, and Margaret Whitfield hasn’t got it.')
    expect(within(sheet).getByRole('button', { name: 'Which leave Personal' })).toBeInTheDocument()
    fail = false
    await userEvent.click(await button(sheet, 'Try again'))
    expect(await screen.findByText('Asked for Feb 18. Margaret Whitfield decides.')).toBeInTheDocument()
    expect(sent).toHaveBeenCalledTimes(1)
  })

  it('a send that arrived but was not answered is not sent twice', async () => {
    let lost = true
    const arrived = askLeaveScenario('people-leave-ask-for-leave:sent')!
    open('staff', 'sent', [
      http.post('/api/staff/:staffId/leave', async ({ request }) => {
        if (!lost) return undefined
        lost = false
        await getResponse(arrived, request.clone(), { baseUrl: new URL(request.url).origin })
        return HttpResponse.json({}, { status: 502 })
      }),
      arrived[0]!,
    ])
    const sheet = await send()
    await userEvent.click(await button(sheet, 'Try again'))
    expect(await screen.findByText('Asked for Feb 18. Margaret Whitfield decides.')).toBeInTheDocument()
    expect(sent).not.toHaveBeenCalled()
  })
})
