/**
 * People › Leave › Record leave on the sample school (Wed Feb 10, 2027), through the real hooks: who can
 * record, who can be picked, what is said before it is saved, what is sent, and what a failure leaves behind.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, type RequestHandler } from 'msw'
import { useState, type ReactNode } from 'react'
import { createLeaveRequestWithValidationSchema, type LeaveRequestResponseDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone, setTablet } from '../../../../../test-utils/phone'
import { SAMPLE, name, sessionPersona, staffDto, staffNamed } from '../../../../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../../../../test-utils/mocks/sample-school'
import { server } from '../../../../../test-utils/mocks/server'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const PAUL = staffNamed('Paul Rivera')
const net = vi.hoisted(() => ({ online: true }))
const world = vi.hoisted(() => ({ archetype: 'GENERIC', calendar: 'gregorian', search: {} as Record<string, unknown>, rerender: () => {} }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => ({ search }: { search: (prev: object) => Record<string, unknown> }) => {
    world.search = search(world.search)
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

const created = vi.fn()
const approved = vi.fn()
const cancelled = vi.fn()
/** What the server holds for Paul, and what it refuses next. */
const held: { leaves: LeaveRequestResponseDto[]; refuse: Set<'create' | 'answer' | 'approve' | 'cancel'> } = { leaves: [], refuse: new Set() }
const no = () => HttpResponse.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 })
const answer = (id: unknown, status: LeaveRequestResponseDto['status']) => {
  const leave = held.leaves.find((l) => l.leaveId === id)
  if (!leave) return HttpResponse.json({ statusCode: 404, message: 'Leave request not found' }, { status: 404 })
  leave.status = status
  return HttpResponse.json(leave)
}
const handlers: RequestHandler[] = [
  http.get('/api/staff/:staffId/leave', () => HttpResponse.json({ items: held.leaves, hasMore: false })),
  http.post('/api/staff/:staffId/leave', async ({ request, params }) => {
    const body = createLeaveRequestWithValidationSchema.parse(await request.json())
    created(params.staffId, body)
    if (held.refuse.has('create')) return no()
    const leave = { leaveId: `new-${created.mock.calls.length}`, staffId: String(params.staffId), staffName: 'Paul Rivera', status: 'pending', ...body } as LeaveRequestResponseDto
    held.leaves.push(leave)
    return held.refuse.has('answer') ? no() : HttpResponse.json(leave, { status: 201 })
  }),
  http.patch('/api/staff/:staffId/leave/:leaveId/approve', async ({ request, params }) => {
    approved(params.leaveId, await request.json())
    return held.refuse.has('approve') ? no() : answer(params.leaveId, 'approved')
  }),
  http.patch('/api/staff/:staffId/leave/:leaveId/cancel', async ({ params }) => {
    cancelled(params.leaveId)
    return held.refuse.has('cancel') ? no() : answer(params.leaveId, 'cancelled')
  }),
]

function Page() {
  const [, set] = useState(0)
  world.rerender = () => set((v) => v + 1)
  return <LeavePage />
}
function open(persona = 'principal', first: RequestHandler[] = []) {
  const { persona: me, globalRole, schoolRole } = sessionPersona(persona)
  server.use(...first, ...handlers, ...sampleSchoolHandlers({ persona }))
  const user = { id: me.userId, email: 'me@school.example', name: 'Me', globalRole, tenantId: SAMPLE.tenant.id, assignments: schoolRole ? { [SCHOOL]: schoolRole } : {} }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const Providers = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, permissionsBySchool: null } as never}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  render(<Page />, { wrapper: Providers })
}
const sheet = () => screen.findByRole('dialog', { name: 'Record leave' }, { timeout: 4000 })
const forPaul = async (persona?: string) => {
  world.search = { rec: true, who: PAUL.id }
  open(persona)
  const panel = await sheet()
  await within(panel).findByText('Wednesday, Feb 10, 2027', {}, { timeout: 4000 })
  return panel
}
const choose = (panel: HTMLElement, label: string) => userEvent.click(within(panel).getByRole('radio', { name: label }))
const chooseType = async (panel: HTMLElement, name: string) => {
  await userEvent.click(within(panel).getByRole('button', { name: /^Which leave/ }))
  await userEvent.click(within(panel).getByRole('menuitemradio', { name }))
}
const press = async (panel: HTMLElement, label: string) => userEvent.click(await within(panel).findByRole('button', { name: label }))
const pickDates = async (panel: HTMLElement, from: string, to: string) => {
  await choose(panel, 'Pick dates')
  fireEvent.change(within(panel).getByLabelText('From'), { target: { value: from } })
  fireEvent.change(within(panel).getByLabelText('To'), { target: { value: to } })
}
const says = (panel: HTMLElement, text: string) => waitFor(() => expect(panel).toHaveTextContent(text))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  setDesktop({ width: 1440, height: 900 })
  net.online = true
  held.leaves = []
  held.refuse = new Set()
  Object.assign(world, { archetype: 'GENERIC', calendar: 'gregorian', search: {} })
})
afterEach(async () => {
  cleanup()
  resetViewport()
  await initI18n().changeLanguage('en')
})

describe('who can record', () => {
  it.each(['admin', 'principal'])('%s records a sick day in one go', async (persona) => {
    const panel = await forPaul(persona)
    await says(panel, 'Paul Rivera off today, sick.')
    await press(panel, 'Record and approve 1 day')
    await waitFor(() => expect(approved).toHaveBeenCalledWith('new-1', { approvalNotes: 'Recorded by the office' }))
    expect(created).toHaveBeenCalledExactlyOnceWith(PAUL.id, { leaveType: 'sick', startDate: TODAY, endDate: TODAY, durationType: 'full_day' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Record leave' })).toBeNull())
    expect(await screen.findByText('Paul Rivera is off today.')).toBeInTheDocument()
  })

  it.each(['vice-principal', 'teacher', 'accountant', 'staff'])('%s has no panel, even from a link', async (persona) => {
    world.search = { rec: true, who: PAUL.id }
    open(persona)
    expect(await screen.findByRole('heading', { name: 'Leave' }, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Record leave' })).toBeNull()
  })
})

describe('who can be picked', () => {
  it('starts on a name to type, with the rest left out and the button off', async () => {
    open()
    await userEvent.click(await screen.findByRole('button', { name: 'Record leave' }))
    const panel = await sheet()
    expect(within(panel).getByRole('combobox', { name: 'Who' })).toHaveFocus()
    expect(panel).toHaveTextContent('Suspended and left staff aren’t listed.')
    expect(panel).toHaveTextContent('Pick who is away')
    expect(within(panel).queryByRole('radiogroup')).toBeNull()
    expect(within(panel).getByRole('button', { name: 'Record leave' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('finds by name, says what they do, and lets someone else be chosen', async () => {
    world.search = { rec: true }
    open()
    await userEvent.type(within(await sheet()).getByRole('combobox', { name: 'Who' }), 'rivera')
    const options = await screen.findAllByRole('option', {}, { timeout: 4000 })
    expect(options.map((o) => o.textContent)).toContain('Paul RiveraMiddle School')
    expect(options.every((o) => /Rivera/.test(o.textContent!))).toBe(true)
    expect(screen.getByRole('listbox', { name: 'Matching staff' })).toBeInTheDocument()
    await userEvent.click(options.find((o) => /Paul/.test(o.textContent!))!)
    const panel = await sheet()
    expect(panel).toHaveTextContent('Paul Rivera · History')
    expect(within(panel).getByRole('button', { name: 'Which leave Sick' })).toHaveFocus()
    await press(panel, 'Choose someone else')
    expect(within(panel).getByRole('combobox', { name: 'Who' })).toHaveFocus()
    expect(within(panel).queryByRole('radiogroup')).toBeNull()
  })

  it('lists a name by the start of any of its words, and nothing before a letter is typed', async () => {
    world.search = { rec: true }
    open()
    const who = within(await sheet()).getByRole('combobox', { name: 'Who' })
    expect(screen.queryByRole('listbox')).toBeNull()
    await userEvent.type(who, 'pa')
    const names = (await screen.findAllByRole('option', {}, { timeout: 4000 })).map((o) => o.textContent)
    expect(names).toEqual(expect.arrayContaining([expect.stringContaining('Paul Rivera'), expect.stringContaining('Gary Patterson')]))
    expect(names.every((said) => /(^| )Pa/.test(said!))).toBe(true)
  })

  it('offers every leave type the school uses, the common ones first', async () => {
    const panel = await forPaul()
    await userEvent.click(within(panel).getByRole('button', { name: /^Which leave/ }))
    const types = within(panel).getAllByRole('menuitemradio').map((o) => o.textContent)
    expect(types.slice(0, 5)).toEqual(['Sick', 'Personal', 'Annual', 'Unpaid', 'Bereavement'])
    expect(types).toHaveLength(13)
  })

  it('leaves out the suspended and those who left, and says when no one matches', async () => {
    const status = { 'Paul Rivera': 'suspended', 'Kyle Lindgren': 'terminated' } as Record<string, 'suspended' | 'terminated'>
    world.search = { rec: true }
    open('principal', [http.get('/api/staff', () => HttpResponse.json({ items: SAMPLE.staff.map((s) => ({ ...staffDto(s), employmentStatus: status[name(s)] ?? 'active' })), hasMore: false }))])
    const who = within(await sheet()).getByRole('combobox', { name: 'Who' })
    await userEvent.type(who, 'rivera')
    await screen.findAllByRole('option', {}, { timeout: 4000 })
    expect(screen.queryByRole('option', { name: /Paul Rivera/ })).toBeNull()
    await userEvent.clear(who)
    await userEvent.type(who, 'lindgren')
    expect(await screen.findByText('No one by that name')).toBeInTheDocument()
  })
})

describe('what it says before it is saved', () => {
  it('several days: the span, the school days and the leave', async () => {
    const panel = await forPaul()
    await chooseType(panel, 'Annual')
    await choose(panel, 'This week')
    await says(panel, 'Wednesday, Feb 10 to Friday, Feb 12 · 3 school days')
    await says(panel, 'Paul Rivera away 3 days, Wed to Fri, annual leave.')
    await userEvent.type(within(panel).getByRole('textbox', { name: /Why/ }), ' A family visit ')
    await press(panel, 'Record and approve 3 days')
    await waitFor(() => expect(created).toHaveBeenCalledWith(PAUL.id, { leaveType: 'annual', startDate: TODAY, endDate: '2027-02-12', durationType: 'full_day', reason: 'A family visit' }))
    expect(await screen.findByText('Paul Rivera is away Feb 10 to 12.')).toBeInTheDocument()
  })

  it.each([
    ['Afternoon', 'Today', 'off this afternoon, sick.', 'half_day_pm'],
    ['Morning', 'Tomorrow', 'off tomorrow morning, sick.', 'half_day_am'],
  ])('half a day: %s, %s', async (part, day, line, durationType) => {
    const panel = await forPaul()
    await choose(panel, day)
    await choose(panel, part)
    await says(panel, `Paul Rivera ${line}`)
    await press(panel, 'Record and approve half a day')
    await waitFor(() => expect(created).toHaveBeenCalledWith(PAUL.id, expect.objectContaining({ durationType })))
  })

  it('half a day of several asks for one day', async () => {
    const panel = await forPaul()
    await choose(panel, 'This week')
    await choose(panel, 'Morning')
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Half a day is for one school day. Pick one day.')
    expect(within(panel).getByRole('button', { name: 'Record leave' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('a closed first day is named, and nothing can be recorded', async () => {
    const panel = await forPaul()
    await pickDates(panel, '2027-02-13', '2027-02-16')
    expect(await within(panel).findByText('School is closed on Saturday, Feb 13. Start on a school day.')).toBeInTheDocument()
    expect(within(panel).getByLabelText('From')).toHaveAttribute('aria-invalid', 'true')
    expect(panel).toHaveTextContent('Pick a school day to start on')
    await press(panel, 'Record leave')
    expect(created).not.toHaveBeenCalled()
  })

  it('a day already gone can be recorded, and a holiday inside is not counted', async () => {
    const panel = await forPaul()
    await pickDates(panel, '2027-02-12', '2027-02-16')
    await says(panel, 'Friday, Feb 12 to Tuesday, Feb 16 · 2 school days')
    await pickDates(panel, '2027-02-08', '2027-02-08')
    await says(panel, 'Paul Rivera off on Monday, Feb 8, sick.')
    await press(panel, 'Record and approve 1 day')
    expect(await screen.findByText('Leave recorded for Paul Rivera.')).toBeInTheDocument()
  })

  it('offline the line says when, and the button is off', async () => {
    const panel = await forPaul()
    net.online = false
    await chooseType(panel, 'Personal')
    expect(panel).toHaveTextContent('No internet. Record it when you’re back online.')
    const go = within(panel).getByRole('button', { name: 'Record and approve 1 day' })
    expect(go).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(go)
    expect(created).not.toHaveBeenCalled()
  })
})

describe('when it doesn’t go through', () => {
  it('nothing saved: the panel keeps what was chosen, and tries again', async () => {
    held.refuse.add('create')
    const panel = await forPaul()
    await chooseType(panel, 'Unpaid')
    await press(panel, 'Record and approve 1 day')
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Didn’t record it. Nothing was saved and no one was told.')
    held.refuse.clear()
    await press(panel, 'Try again')
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1))
    expect(created).toHaveBeenLastCalledWith(PAUL.id, expect.objectContaining({ leaveType: 'unpaid' }))
  })

  it('saved but its answer lost: a second try finds it instead of making another', async () => {
    held.refuse.add('answer')
    const panel = await forPaul()
    await press(panel, 'Record and approve 1 day')
    held.refuse.clear()
    await press(panel, 'Try again')
    await waitFor(() => expect(approved).toHaveBeenCalledWith('new-1', expect.anything()))
    expect(created).toHaveBeenCalledTimes(1)
  })

  it('saved and not approved: says it is waiting, and approves that one', async () => {
    held.refuse.add('approve')
    const panel = await forPaul()
    await press(panel, 'Record and approve 1 day')
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Didn’t approve it. The leave is saved and waiting for an answer.')
    held.refuse.clear()
    await press(panel, 'Try again')
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(2))
    expect(created).toHaveBeenCalledTimes(1)
    expect(held.leaves).toMatchObject([{ status: 'approved' }])
  })

  it('saved, not approved, then changed: the first one is taken back', async () => {
    held.refuse.add('approve')
    const panel = await forPaul()
    await press(panel, 'Record and approve 1 day')
    await within(panel).findByRole('alert')
    held.refuse.clear()
    await chooseType(panel, 'Personal')
    await press(panel, 'Try again')
    await waitFor(() => expect(held.leaves).toMatchObject([{ status: 'cancelled', leaveType: 'sick' }, { status: 'approved', leaveType: 'personal' }]))
  })

  it('Undo takes it back, and says so when it can’t', async () => {
    const panel = await forPaul()
    await press(panel, 'Record and approve 1 day')
    held.refuse.add('cancel')
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Couldn’t take it back. Paul Rivera still has the leave.')).toBeInTheDocument()
    expect(cancelled).toHaveBeenCalledWith('new-1')
  })
})

describe('on an iPad, on a phone and in Nepali', () => {
  it.each([['iPad', setTablet], ['phone', setPhone]] as const)('the same panel on an %s', async (_, size) => {
    size()
    const panel = await forPaul()
    await says(panel, 'Paul Rivera off today, sick.')
    await press(panel, 'Record and approve 1 day')
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1))
  })

  it('a school in Nepal: its own word for the leave, its calendar and its language', async () => {
    await initI18n().changeLanguage('ne')
    Object.assign(world, { archetype: 'PABSON', calendar: 'bikram_sambat', search: { rec: true, who: PAUL.id } })
    open()
    const panel = await screen.findByRole('dialog', { name: 'बिदा राख्नुहोस्' }, { timeout: 4000 })
    await userEvent.click(await within(panel).findByRole('button', { name: /^कुन बिदा/ }, { timeout: 4000 }))
    await userEvent.click(within(panel).getByRole('menuitemradio', { name: 'भैपरी' }))
    await says(panel, 'Paul Rivera आज भैपरी बिदामा।')
    expect(panel).toHaveTextContent('बुधबार')
    expect(panel).not.toHaveTextContent(/leaveBoard|Feb/)
    expect(await within(panel).findByRole('button', { name: '१ दिन राख्नुहोस् र स्वीकृत गर्नुहोस्' })).toBeInTheDocument()
  })
})
