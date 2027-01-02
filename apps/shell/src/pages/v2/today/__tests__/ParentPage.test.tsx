// The design's parent at Alder Ridge School, 10:48 AM on Wednesday February 10 2027: two children.
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { initI18n } from '@edforge/i18n'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { sampleSchoolHandlers, switchesOn } from '../../../../../../../test-utils/mocks/sample-school'
import { sampleScenarios } from '../../../../../../../test-utils/mocks/sample-school-scenarios'
import { SAMPLE } from '../../../../../../../test-utils/fixtures/sample-school'

const zone = vi.hoisted(() => ({ is: 'America/Denver' }))
const childPage = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<object>()), useAcadFlag: (flag: string) => flag === 'acadChildPage' && childPage.on }))
vi.mock('../../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: zone.is, currency: 'USD', currencyConfigured: true, locale: 'en-US', dateFormat: 'MMM D, YYYY' }),
  useShell: () => ({ activeSchoolYear: undefined }),
}))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('../../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ date: 'Wednesday, February 10, 2027' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))

import { ParentPage } from '../ParentPage'

const hrefs: Record<string, string> = { 'family-fees': '/parent-portal/fees' }

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  return { client, ...render(
    <QueryClientProvider client={client}>
      <ParentPage schoolId={SAMPLE.school.id} href={(to) => hrefs[to] ?? null} />
    </QueryClientProvider>,
  ) }
}

const card = async (name: string) => within((await screen.findByRole('heading', { level: 2, name }, { timeout: 5000 })).closest('section')!)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => server.use(...sampleSchoolHandlers({ persona: 'parent' })))

describe('a parent’s Today', () => {
  it('says the arrival time as the school wrote it, even when its time zone couldn’t be read', async () => {
    zone.is = 'UTC'
    show()
    expect(await (await card('Ethan')).findByText('At school since 8:56 AM')).toBeInTheDocument()
    zone.is = 'America/Denver'
  })

  it('has a card for each child: the mark, homework, exams and what is owed', async () => {
    show()
    const ethan = await card('Ethan')
    expect(ethan.getByText('Grade 8 B')).toBeInTheDocument()
    expect(ethan.getByText('At school since 8:56 AM')).toBeInTheDocument()
    expect(await ethan.findByText('2 assignments due Thursday')).toBeInTheDocument()
    expect(ethan.getByText('Winter term exams begin Friday')).toBeInTheDocument()
    expect(ethan.getByText('$4,500 due')).toBeInTheDocument()
    expect(ethan.getByText('January tuition · 11 days late')).toBeInTheDocument()
    expect(ethan.getByRole('link', { name: 'See fees' }).getAttribute('href')).toMatch(/^\/parent-portal\/fees\?child=.+/)
    // The drawn Pay is on in the capture build alone.
    expect(ethan.queryByRole('link', { name: /^Pay / })).toBeNull()
    // Nor has a parent a calendar on uat to open.
    expect(screen.queryByRole('link', { name: /See the calendar|Winter term exams/ })).toBeNull()

    const anna = await card('Anna')
    expect(anna.getByText('Came in at 10:05 AM, marked late')).toBeInTheDocument()
    expect(anna.getByText('Fees paid up')).toBeInTheDocument()
    expect(anna.getAllByRole('link')).toHaveLength(4)
    expect(anna.getByRole('link', { name: /^Ask for leave for / }).getAttribute('href')).toMatch(/^\/home\?leave=./)
  })

  it('opens a child’s own page from the top of their card, where that page is on', async () => {
    childPage.on = true
    show()
    const ethan = (await card('Ethan')).getByRole('link', { name: 'Ethan' })
    expect(ethan.getAttribute('href')).toMatch(/^\/academics\/students\/[^/?]+$/)
    expect((await card('Anna')).getByRole('link', { name: 'Anna' }).getAttribute('href')).not.toBe(ethan.getAttribute('href'))
    childPage.on = false
  })

  it('opens each child’s own attendance, grades, timetable and fees', async () => {
    show()
    const childOf = (link: HTMLElement) => new URL(link.getAttribute('href')!, 'http://x').searchParams.get('child')
    const ids: string[] = []
    for (const name of ['Ethan', 'Anna']) {
      const nav = within((await card(name)).getByRole('navigation', { name: `${name}'s pages` }))
      const links = ['attendance', 'grades', 'timetable'].map((page) => nav.getByRole('link', { name: `${name}'s ${page}` }))
      expect(links.map((l) => l.getAttribute('href')!.split('?')[0])).toEqual(['/parent-portal/attendance', '/parent-portal/grades', '/parent-portal/schedule'])
      expect(new Set(links.map(childOf)).size).toBe(1)
      ids.push(childOf(links[0])!)
    }
    expect(ids[0]).not.toBe(ids[1])
    expect(childOf((await card('Ethan')).getByRole('link', { name: 'See fees' }))).toBe(ids[0])
  })

  it('lists what is coming up for them, with the meeting not yet booked', async () => {
    show()
    expect(await screen.findByText('For Ethan and Anna.', undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('Parent-teacher meeting, Grade 8 B')).toBeInTheDocument()
    expect(await screen.findByText(/you haven’t booked a time yet/)).toBeInTheDocument()
    expect(screen.getByText('Winter term exams begin')).toBeInTheDocument()
  })

  it('does not pass a failed classes read off as nothing due', async () => {
    server.use(http.get('*/academics/students/:studentId/sections', () => HttpResponse.error()))
    show()
    const ethan = await card('Ethan')
    expect(await ethan.findByText("Couldn't load Ethan’s day. The rest of Today is up to date.", undefined, { timeout: 5000 })).toBeInTheDocument()
    expect(ethan.getByText('$4,500 due')).toBeInTheDocument()
  })

  it('says whose day could not be read, and still draws the other', async () => {
    server.use(...sampleScenarios['shell-today-today:error'])
    show()
    expect(await screen.findByText("Couldn't load Anna’s day. The rest of Today is up to date.", undefined, { timeout: 5000 })).toBeInTheDocument()
    expect((await card('Ethan')).getByText('$4,500 due')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: "Anna's pages" })).toBeInTheDocument()
  })

  it('drops a child’s ask and residence once the server refuses this parent', async () => {
    let refuse = false
    server.use(
      http.get('/api/tenants/my/settings', () => HttpResponse.json({ regional: {}, featureSwitches: { ...switchesOn(), acadResidential: true, acadResidentialFamily: true } })),
      http.get('*/residential/students/:studentId/room', () => refuse
        ? HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })
        : HttpResponse.json({ room: { residenceName: 'Girls’ residence', roomName: 'G-12', bed: '1', roommates: [] }, passes: [{ leaveId: 'p', status: 'requested', familyAgreement: 'waiting', reason: 'Home', expectedOut: '2027-02-23T23:00:00Z', expectedReturn: '2027-02-25T15:00:00Z' }] })),
    )
    const { client } = show()
    const ethan = await card('Ethan')
    expect(await ethan.findByText('Asks to go home')).toBeInTheDocument()
    refuse = true
    await act(() => client.invalidateQueries({ queryKey: ['child-passes'] }))
    await waitFor(() => expect(ethan.queryByText('Asks to go home')).toBeNull())
    expect(ethan.queryByText(/Girls’ residence/)).toBeNull()
  })
})

describe('a parent on a closed day', () => {
  it('is told there is no school, by the calendar’s name for the day, in each child’s card', async () => {
    server.use(http.get('*/calendar-dates', () => HttpResponse.json({ items: [{ date: '2027-02-10', isInstructionalDay: false, calendarEvents: [{ eventType: 'holiday', description: 'Founders’ Day' }] }] })))
    show()
    expect((await card('Ethan')).getByText('No school today, Founders’ Day')).toBeInTheDocument()
    expect((await card('Anna')).getByText('No school today, Founders’ Day')).toBeInTheDocument()
  })
})
