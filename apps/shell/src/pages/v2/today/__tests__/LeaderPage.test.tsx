import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
// Alder Ridge School at 10:48 AM, Wednesday February 10 2027: the admin's Today (admin23 dump).
// The sample school's day, a Wednesday. On the week's first day "this week" and "today" are one payments read.
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T17:48:00Z') }))
afterAll(() => vi.useRealTimers())

const attendance = vi.hoisted(() => ({ notMarked: 26, quiet: false, none: false, noTeacher: false }))
const flags = vi.hoisted(() => ({ sample: false }))
const school = vi.hoisted(() => ({ noYear: false, yearFailed: false, staffFailed: false, closed: false, askAgain: vi.fn() }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useAcadFlag: () => flags.sample }))
vi.mock('@edforge/api-client/hooks', async (orig) => {
  const real = await orig<typeof Hooks>()
  return {
    ...real,
    useStudentClasses: (_school: string, studentId?: string) => ({ data: studentId ? [{ courseId: 'c', sectionName: 'Art' }, { sectionName: 'Grade 10 A' }] : undefined }),
    useStudentsEnrolled: () => (school.noYear ? { state: 'loading' } : real.known(438)),
    useAttendanceToday: () => attendance.none ? { in: real.NOT_TAKEN, absent: real.NOT_TAKEN, remote: real.NOT_TAKEN, notMarked: real.NOT_TAKEN } : ({ in: real.known(attendance.notMarked ? 412 : 414), absent: real.known(24), remote: real.known(0), notMarked: real.known(attendance.notMarked) }),
    useStaffToday: () => (school.staffFailed ? { in: { state: 'unavailable' }, onStaff: { state: 'unavailable' } } : { in: real.known(44), onStaff: real.known(48) }),
  }
})
const counterRead = { failed: false, refetch: vi.fn() }
vi.mock('@edforge/finance-services', async () => {
  const { known } = await import('@edforge/api-client/hooks')
  return {
    usePaymentsSummary: (_s: string, p: { from: string; to: string }) =>
      p.from === p.to && counterRead.failed
        ? { data: undefined, isError: true, refetch: counterRead.refetch }
        : { data: p.from === p.to ? { totalCount: 16, netCollected: 38400, completed: { count: 14 }, partiallyRefunded: { count: 0 } } : { totalCount: 60, netCollected: 273200 } },
    useLateBills: () => ({ count: known(24), amount: known(143280) }),
    paymentKeys: { all: ['payments'] },
  }
})
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQueryClient: () => ({ refetchQueries: school.askAgain }), useQuery: () => ({ data: [{ name: 'Fall term', startDate: '2026-08-24', endDate: '2026-11-24' }, { name: 'Winter term', startDate: '2026-11-30', endDate: '2027-02-26' }] }) }))
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ data: school.noYear || school.yearFailed ? undefined : { yearId: 'y' }, isLoading: false, isError: school.yearFailed, refetch: school.askAgain }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', weekStartsOn: 'sunday' }) }))
const screenIs = vi.hoisted(() => ({ phone: false }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useIsPhone: () => screenIs.phone }))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [{ id: 's' }, { id: 't' }], isLoading: false }) }))
vi.mock('../../../../components/home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('../useLeaderDay', () => ({
  useLeaderDay: () => school.closed ? { state: 'no-school', rows: [], offClock: [] } : ({
    state: 'ready', offClock: [], inSession: 26,
    rows: attendance.noTeacher ? [
      { key: 'p2', time: '10:20 AM', name: 'Period 2', st: 'next', items: [{ key: 'nt', title: 'Grade 8 B has no teacher', sub: 'Ana is away.', tone: 'warning' }] },
      { key: 'p7', time: '2:30 PM', name: 'Period 7', st: 'end', quiet: 'Nothing is waiting for you before dismissal.', items: [] },
    ] : attendance.quiet ? [{ key: 'p1', time: '9:30 AM', name: 'Period 1', st: 'past', quiet: 'Every Period 1 class has taken attendance.', items: [] }] : [{ key: 'p1', time: '9:30 AM', name: 'Period 1', st: 'past', items: [{ key: 'nm', title: 'Grade 9 B and Grade 7 A didn’t take attendance', sub: 'Period 1 ended at 10:15 AM. Their teachers are Richard Brennan and Bella Rivera.', tone: 'warning', action: { label: 'See the 2 classes', look: 'tonal', to: 'classes/list#not-marked' } }] }],
  }),
}))

const awayRead = vi.hoisted(() => ({ failed: false, retry: vi.fn() }))
vi.mock('../useThisWeek', () => ({
  useThisWeek: (_s: string, _d: string, on: boolean) => !on ? { state: 'off' } : {
    state: 'ready',
    view: {
      summary: 'Exams begin Friday. Teachers hand them in Thursday by 4 PM.',
      rows: [{ key: 'x', on: '2027-02-12', day: 'Friday', date: 'Feb 12', title: 'Winter term exams begin', sub: 'Grades 6 to 12 · until Feb 22' }],
      foot: { text: '21 events in the next 7 days', label: 'See the calendar', to: 'calendar/week', aria: 'See the calendar at this week' },
    },
  },
}))
vi.mock('../useExamsToWrite', () => ({
  useExamsToWrite: (_s: string, _d: string, { canRead }: { canRead: boolean }) => (!canRead ? null : attendance.quiet ? [] : [{ examName: 'Winter term exams', startDate: '2027-02-12', papersNotWritten: 4, papersWithoutWriter: 4 }]),
}))
const waits = vi.hoisted(() => ({ asked: [] as { canRead: boolean; refunds: boolean }[], on: false, answered: true, unread: { results: false, refunds: false }, retry: vi.fn() }))
vi.mock('../useWaitingDecisions', () => ({
  useWaitingDecisions: (_s: string, { canRead, refunds }: { canRead: boolean; refunds: boolean }) => {
    waits.asked.push({ canRead, refunds })
    return canRead && waits.on
      ? { results: { key: 'results-to-publish', title: 'Unit test 2 results are ready to publish', action: { label: 'Check and publish', to: 'exam', params: { examId: 'e' } } }, refunds: refunds ? { key: 'refunds-waiting', title: '1 refund is waiting', action: { label: 'Review 1 refund', to: 'approvals' } } : null, answered: true, unread: waits.unread, retry: waits.retry }
      : { results: null, refunds: null, answered: canRead && waits.answered, unread: waits.unread, retry: waits.retry }
  },
}))
vi.mock('../useStaffAway', () => ({
  useStaffAway: (_s: string, _d: string, { canRead }: { canRead: boolean }) => !canRead ? { state: 'off' } : awayRead.failed ? { state: 'failed', retry: awayRead.retry } : {
    state: 'ready',
    view: {
      summary: '3 are away, 1 isn’t in yet.',
      rows: [
        { key: 'a', staffId: 'ap', name: 'Allison Porter', sub: 'Off sick · back tomorrow', subject: 'Spanish' },
        { key: 'b', staffId: 'pl', name: 'Paige Lawson', sub: 'Not signed in yet', warning: true, subject: 'Art' },
      ],
      foot: { text: '44 of 48 in today', label: 'See all', to: 'staff', aria: 'See all staff, in People' },
    },
  },
}))

const inbox = vi.hoisted(() => ({ on: false }))
vi.mock('../approvals/useDecisionsPanel', () => ({ DECISIONS_HREF: '#decisions', useDecisionsPanel: () => ({ on: inbox.on, open: false, money: true, close: () => {} }) }))
vi.mock('../approvals/ApprovalsPanel', () => ({ ApprovalsPanel: () => null }))

const followRead = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('../useFollowUp', () => ({ useFollowUp: (_s: string, _d: string, { canRead }: { canRead: boolean }) => (!canRead ? { state: 'off' } : followRead.value ?? { state: 'loading' }) }))

const night = vi.hoisted(() => ({ value: {} as { missing?: object[]; retry?: () => void; settled?: boolean } }))
vi.mock('../useNightCheck', () => ({
  useNightCheck: () => ({ on: true, missing: [], notTaken: [], today: '2027-02-10', lastNight: '2027-02-09', settled: true, ...night.value }),
}))
// The card's own words and states are MissingBoarders.test.tsx's; here, that the page hands it the check.
vi.mock('../../../../components/today/NightCard', () => ({
  NightCard: ({ night, buses = [], busHref }: { night: { missing: { students: { name?: string }[] }[]; retry?: () => void }; buses?: { key: string; title: string }[]; busHref?: string }) => (
    <div>
      {buses.map((b) => <p key={b.key}>{b.title}{busHref && <a href={busHref}>Open trips</a>}</p>)}
      {night.missing.flatMap((g) => g.students).map((s) => <h2 key={s.name}>{s.name} is missing</h2>)}
      {night.retry && <button type="button" onClick={night.retry}>Try again</button>}
    </div>
  ),
}))

const buses = vi.hoisted(() => ({ value: { items: [] } as { items: { key: string; title: string; sub: string }[]; retry?: () => void } }))
vi.mock('../useBusCheck', () => ({ useBusCheck: () => ({ settled: true, ...buses.value }) }))

import { LeaderPage } from '../LeaderPage'

describe('LeaderPage (admin)', () => {
  it('says attendance couldn’t load when the current year read fails, with a way to ask again', () => {
    school.yearFailed = true
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('Couldn\'t load attendance. The rest of Today is up to date.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again|retry/i }))
    expect(school.askAgain).toHaveBeenCalled()
    school.yearFailed = false
  })

  it.each(['admin', 'principal', 'vice-principal'] as const)('opens today’s absent students from the attendance sentence, for the %s', (persona) => {
    render(<LeaderPage persona={persona} schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('link', { name: '412 of 438 students are in' })).toHaveAttribute('href', '/students?show=today')
  })

  it('says no class has taken attendance yet, rather than a blank lead, before the first mark', () => {
    attendance.none = true
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'No class has taken attendance yet' })).toBeInTheDocument()
    attendance.none = false
  })

  it('names what couldn’t load, with one way to read it again', () => {
    school.staffFailed = true
    school.askAgain.mockClear()
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('Couldn\'t load staff attendance.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(school.askAgain).toHaveBeenCalled()
    school.staffFailed = false
  })

  it('names a failed staff read once, in the Staff away block', () => {
    school.staffFailed = true
    awayRead.failed = true
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('Couldn\'t load staff attendance. The rest of Today is up to date.')).toBeInTheDocument()
    expect(screen.getAllByText(/Couldn't load staff attendance/)).toHaveLength(1)
    school.staffFailed = false
    awayRead.failed = false
  })

  it('draws the title, the lead, the figures, the day, the jobs, late invoices and the counter', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.getByText('· Winter term').parentElement?.textContent).toMatch(/, 20\d\d · Winter term$/)
    expect(screen.getByText('This morning, so far')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '412 of 438 students are in' })).toBeInTheDocument()
    for (const v of ['$273,200', '44 of 48', '26']) expect(screen.getByText(v)).toBeInTheDocument()
    expect(screen.getByText('Grade 9 B and Grade 7 A didn’t take attendance')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the 2 classes' })).toHaveAttribute('href', '/classes/list#not-marked')
    expect(screen.getByRole('navigation', { name: 'Your usual jobs' }).textContent).toBe('Take a paymentAdmit a studentMessage parents')
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See 24 late invoices' })).toHaveAttribute('href', '/accounts/by-bill#late')
    expect(screen.getByText('14 payments, $38,400, as of 10:48 AM.')).toBeInTheDocument()
  })

  it('draws the day, not a loading page that never ends, when no school year is current', () => {
    school.noYear = true
    const { container } = render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    expect(screen.getByText('Grade 9 B and Grade 7 A didn’t take attendance')).toBeInTheDocument()
    school.noYear = false
  })

  it('gives the vice principal no money: no payment job, no late invoices, no counter', () => {
    render(<LeaderPage persona="vice-principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByText('Take a payment')).toBeNull()
    expect(screen.queryByText('24 invoices are late')).toBeNull()
    expect(screen.queryByText(/payments, \$/)).toBeNull()
    expect(screen.queryByText('$273,200')).toBeNull()
  })

  it('leaves a button off while nothing on uat opens its place (TD-1)', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => (to.startsWith('accounts') || to === 'admit' ? null : `/${to}`)} />)
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'See 24 late invoices' })).toBeNull()
    expect(screen.queryByText('Admit a student')).toBeNull()
  })

  it('says the counter couldn’t load in its own place, with Try again, and keeps the rest of Today', () => {
    counterRead.failed = true
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'The counter this morning' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn\'t load payments. The rest of Today is up to date.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(counterRead.refetch).toHaveBeenCalled()
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    counterRead.failed = false
  })
})

describe('LeaderPage (principal)', () => {
  it('draws the buttons with no page behind them only where their flags are on', () => {
    const nowhere = (to: string) => (to.startsWith('timetable') || to.startsWith('send-to') || to === 'exam' ? null : `/${to}`)
    const names = ['Find a cover', 'Message parents', 'Assign 4 teachers']
    const { unmount } = render(<LeaderPage persona="principal" schoolId="s" href={nowhere} />)
    for (const name of names) expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    unmount()
    flags.sample = true
    render(<LeaderPage persona="principal" schoolId="s" href={nowhere} />)
    for (const name of names) expect(screen.getByRole('link', { name })).toHaveAttribute('href', '#')
    flags.sample = false
  })

  it('offers no Find a cover while it is switched off, even where the address is a real page', () => {
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByRole('link', { name: 'Find a cover' })).not.toBeInTheDocument()
  })

  it('draws Staff away in place of the counter, each row opening the person', () => {
    render(<LeaderPage persona="principal" schoolId="s" href={(to, p) => `/${to}${p?.staffId ? `/${p.staffId}` : ''}`} />)
    expect(screen.getByRole('heading', { name: 'Staff away' })).toBeInTheDocument()
    expect(screen.getByText('3 are away, 1 isn’t in yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Allison Porter/ })).toHaveAttribute('href', '/staff-profile/ap')
    expect(screen.getByText('Not signed in yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /44 of 48 in today/ })).toHaveAttribute('href', '/staff')
    expect(screen.queryByText(/payments, \$/)).toBeNull()
  })

  it('draws This week after Staff away, its rows opening the day', () => {
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
    expect(screen.getByText('Exams begin Friday. Teachers hand them in Thursday by 4 PM.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Winter term exams begin/ })).toHaveAttribute('href', '/calendar/day?view=day&date=2083-10-29')
    expect(screen.getByRole('link', { name: /Add an event/ })).toHaveAttribute('href', '/academics/setup/year?select=event:new')
    expect(screen.getByRole('link', { name: /21 events in the next 7 days/ })).toHaveAttribute('href', '/calendar/week')
  })

  it('gives the admin This week on a phone, See the calendar opening the calendar where no week view is', () => {
    screenIs.phone = true
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => (to === 'calendar/week' ? null : `/${to}`)} />)
    expect(screen.getByRole('link', { name: /See the calendar/ })).toHaveAttribute('href', '/calendar/day')
    screenIs.phone = false
  })

  it('puts the exams with no writer under Not on the clock, for leaders only', () => {
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('4 exams aren’t written yet')).toBeInTheDocument()
    expect(screen.getByText('Winter term exams begin Friday, Feb 12')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Assign 4 teachers' })).toHaveAttribute('href', '/exam')
  })

  it('says a quiet morning as drawn: every student marked, nothing else needs you', () => {
    attendance.notMarked = 0
    attendance.quiet = true
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'All 438 students are marked' })).toBeInTheDocument()
    expect(screen.getByText('Every Period 1 class has taken attendance.')).toBeInTheDocument()
    expect(screen.getByText('Nothing else needs you today. Exams begin Friday.')).toBeInTheDocument()
    expect(screen.queryByText('Not on the clock')).toBeNull()
    attendance.notMarked = 26
    attendance.quiet = false
  })

  it('says it is offline under the title and keeps the day', () => {
    const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('status', { name: '' }).textContent).toBe("No internet. Some things won't load or save until you are back online.")
    expect(screen.getByText('Grade 9 B and Grade 7 A didn’t take attendance')).toBeInTheDocument()
    line.mockRestore()
  })

  it('gives the admin no Staff away and no This week', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByRole('heading', { name: 'Staff away' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'This week' })).toBeNull()
    expect(screen.queryByText('4 exams aren’t written yet')).toBeNull()
  })

  it('gives the admin This week after the counter once everyone is marked, and stops chasing late invoices', () => {
    attendance.notMarked = 0
    attendance.quiet = true
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
    expect(screen.getByText('Nothing else needs you today. Exams begin Friday.')).toBeInTheDocument()
    expect(screen.queryByText('24 invoices are late')).not.toBeInTheDocument()
    attendance.notMarked = 26
    attendance.quiet = false
  })

  it('opens the late invoices on the Invoices list while the by-bill view is not built', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => (to === 'accounts/by-bill#late' ? null : `/${to}`)} />)
    expect(screen.getByRole('link', { name: 'See 24 late invoices' })).toHaveAttribute('href', '/finance/invoices?late=true')
  })

  it('says staff attendance couldn’t load in its own place', () => {
    awayRead.failed = true
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'Staff away' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn\'t load staff attendance. The rest of Today is up to date.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(awayRead.retry).toHaveBeenCalled()
    awayRead.failed = false
  })
})

describe('LeaderPage (vice principal), Students to follow up', () => {
  const vp = () => render(<LeaderPage persona="vice-principal" schoolId="s" href={(to) => `/${to}`} />)
  const ready = (day: { absent: number; noWord: unknown[]; late: number }, certain = true) => ({ state: 'ready', day, certain, complete: true, listed: day.absent + day.late, shown: [{ studentId: 'oe', name: 'Owen Edwards', grade: 'Kindergarten' }] })

  it('says how many are out and unexplained, names who to call, and opens Absent today', () => {
    followRead.value = ready({ absent: 24, noWord: new Array(17).fill({}), late: 6 })
    vp()
    expect(screen.getByText('24 are absent, 17 with no word from home.')).toBeInTheDocument()
    expect(screen.getByText('Owen Edwards, Kindergarten')).toBeInTheDocument()
    expect(screen.getByText('6 came in late')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /6 came in late/ })).toHaveAttribute('href', '/students?show=today')
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles.indexOf('Students to follow up')).toBeLessThan(titles.indexOf('Staff away'))
  })

  it.each([
    [{ state: 'none-marked' }, 'No class has taken attendance yet.'],
    [ready({ absent: 0, noWord: [], late: 0 }), 'No one is absent or late today.'],
    [{ ...ready({ absent: 0, noWord: [], late: 0 }), complete: false }, 'No one is marked absent or late yet.'],
    [{ state: 'failed', retry: () => {} }, "Couldn't load student attendance"],
  ])('draws the quiet and failed states', (value, words) => {
    followRead.value = value
    vp()
    expect(screen.getByText(new RegExp(words))).toBeInTheDocument()
  })

  it('says nothing of them all when the day counts more absent than the list names', () => {
    followRead.value = { ...ready({ absent: 2, noWord: [], late: 0 }), shown: [], listed: 0, unlisted: true }
    vp()
    expect(screen.getByText('2 are absent.')).toBeInTheDocument()
    expect(screen.queryByText(/all with/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'See all students absent or late today' })).toBeNull()
  })

  it('says nobody is absent but some came late, once', () => {
    followRead.value = ready({ absent: 0, noWord: [], late: 6 })
    vp()
    expect(screen.getByText('No one is absent. 6 came in late.')).toBeInTheDocument()
    expect(screen.queryByText('6 came in late')).toBeNull()
  })

  it('says only what is recorded when leave requests are unread', () => {
    followRead.value = ready({ absent: 24, noWord: new Array(17).fill({}), late: 6 }, false)
    vp()
    expect(screen.getByText('24 are absent, 17 with no reason recorded.')).toBeInTheDocument()
    expect(screen.getByText('No reason recorded')).toBeInTheDocument()
    expect(screen.queryByText(/word from home/i)).toBeNull()
  })

  it('is the vice principal’s alone', () => {
    followRead.value = ready({ absent: 24, noWord: [], late: 6 })
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByText('Students to follow up')).toBeNull()
  })
})

describe('LeaderPage, decisions with no hour', () => {
  const draw = (persona: 'admin' | 'principal' | 'vice-principal') => {
    inbox.on = true
    waits.on = true
    waits.asked = []
    render(<LeaderPage persona={persona} schoolId="s" href={(to) => (to === 'exam' ? '/exam/e' : null)} />)
    inbox.on = false
    waits.on = false
  }
  it('gives the principal results and refunds, each with its way in', () => {
    draw('principal')
    expect(screen.getByRole('link', { name: 'Check and publish' })).toHaveAttribute('href', '/exam/e')
    expect(screen.getByRole('link', { name: 'Review 1 refund' })).toHaveAttribute('href', '#decisions')
  })
  it('gives a vice principal no refunds', () => {
    draw('vice-principal')
    expect(screen.getByText('Unit test 2 results are ready to publish')).toBeTruthy()
    expect(screen.queryByText('1 refund is waiting')).toBeNull()
  })
  it('gives the admin results to publish and the refund they may approve', () => {
    draw('admin')
    expect(screen.getByRole('link', { name: 'Check and publish' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Review 1 refund' })).toBeTruthy()
  })
  it('keeps a source the inbox couldn’t read in its place, with a way to ask again', () => {
    waits.unread = { results: false, refunds: true }
    draw('principal')
    waits.unread = { results: false, refunds: false }
    expect(screen.getByText('Couldn’t check refunds just now')).toBeTruthy()
    expect(screen.getByText(/^One may be waiting\./)).toBeTruthy()
    expect(screen.queryByText('1 refund is waiting')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(waits.retry).toHaveBeenCalled()
  })
})

describe('LeaderPage, when nothing else needs a leader', () => {
  const summary = (on: boolean, answered: boolean) => {
    attendance.quiet = true
    inbox.on = on
    waits.answered = answered
    const view = render(<LeaderPage persona="principal" schoolId="s" href={() => null} />)
    const said = screen.queryByText(/Nothing else needs you today/) !== null
    view.unmount()
    attendance.quiet = false
    inbox.on = false
    waits.answered = true
    return said
  }
  it('says so where there is no inbox', () => {
    expect(summary(false, false)).toBe(true)
  })
  it('says so once the inbox has answered, and not before', () => {
    expect(summary(true, true)).toBe(true)
    expect(summary(true, false)).toBe(false)
  })
})

describe('LeaderPage, students with no mark', () => {
  it('says how many are not marked, beside who is in', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    // 438 enrolled, 412 in, 24 absent.
    expect(document.body.textContent).toContain('2 not marked yet')
  })
})

describe('LeaderPage, what is below the day', () => {
  it('holds This week as loading until it comes into view, never leaving it out', () => {
    let show = () => {}
    vi.stubGlobal('IntersectionObserver', class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) { show = () => seen([{ isIntersecting: true }]) }
      observe() {}
      disconnect() {}
    })
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
    expect(screen.queryByText('Winter term exams begin')).not.toBeInTheDocument()
    act(() => show())
    expect(screen.getByText('Winter term exams begin')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('reads This week on a closed day, which has no column to watch', () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    school.closed = true
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('Winter term exams begin')).toBeInTheDocument()
    school.closed = false
    vi.unstubAllGlobals()
  })
})

describe('LeaderPage, boarders to check on', () => {
  const missing = { residenceId: 'h 1', residenceName: 'Cedar House', night: '2027-02-09', students: [{ studentId: 'a', name: 'Alex Rowe' }] }

  it.each(['admin', 'principal', 'vice-principal'] as const)('shows the %s the night alert', (persona) => {
    night.value = { missing: [missing] }
    render(<LeaderPage persona={persona} schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { name: 'Alex Rowe is missing' })).toBeInTheDocument()
    night.value = {}
  })
})

describe('LeaderPage, buses to act on', () => {
  const help = { key: 'help-t', title: 'The driver on North route asked for help', sub: 'At 4:12 PM · Trip home' }

  it('lists a call for help, leading to Trips only where the bus pages are on', () => {
    buses.value = { items: [help] }
    flags.sample = true
    const { unmount } = render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText(help.title)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open trips' })).toHaveAttribute('href', '/people/transport')
    unmount()
    flags.sample = false
    render(<LeaderPage persona="principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText(help.title)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open trips' })).not.toBeInTheDocument()
    buses.value = { items: [] }
  })

  it('says the buses couldn’t be checked', () => {
    buses.value = { items: [], retry: vi.fn() }
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('Couldn\'t check the buses.')).toBeInTheDocument()
    buses.value = { items: [] }
  })
})

describe('LeaderPage, saying nothing else needs you', () => {
  it.each(['admin', 'principal'] as const)('waits for the night checks before telling the %s so', (persona) => {
    attendance.quiet = true
    attendance.notMarked = 0
    night.value = { settled: false }
    const { unmount } = render(<LeaderPage persona={persona} schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByText(/Nothing else needs you today/)).not.toBeInTheDocument()
    unmount()
    night.value = {}
    render(<LeaderPage persona={persona} schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText(/Nothing else needs you today/)).toBeInTheDocument()
    attendance.quiet = false
    attendance.notMarked = 26
  })
})

describe('LeaderPage, a line that says nothing waits', () => {
  const draw = (persona: 'admin' | 'principal' | 'vice-principal') => render(<LeaderPage persona={persona} schoolId="s" href={(to) => `/${to}`} />)

  it.each(['admin', 'principal'] as const)('is not said to the %s while a class has no teacher', (persona) => {
    attendance.quiet = true
    attendance.notMarked = 0
    attendance.noTeacher = true
    draw(persona)
    expect(screen.getByText('Grade 8 B has no teacher')).toBeInTheDocument()
    expect(screen.queryByText(/Nothing else needs you today/)).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing is waiting for you before dismissal.')).not.toBeInTheDocument()
    attendance.noTeacher = false
    attendance.quiet = false
    attendance.notMarked = 26
  })

  it('is not said while who to follow up couldn’t be read', () => {
    attendance.quiet = true
    followRead.value = { state: 'failed', retry: () => {} }
    draw('vice-principal')
    expect(screen.queryByText(/Nothing else needs you today/)).not.toBeInTheDocument()
    followRead.value = undefined
    attendance.quiet = false
  })
})
