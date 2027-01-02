/**
 * The admin, principal and vice principal Today, wired to the school's
 * records: reads in, LeaderTodayView out, drawn by LeaderToday on the
 * Overview kit. What isn't read stays off; what can't be read says so.
 */
import { useCurrentUserProfile } from '../../../hooks/useCurrentUserAvatar'
import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { Banknote, Calendar, CalendarPlus, ClipboardCheck, FileText, MessageSquare, UserPlus, Users } from 'lucide-react'
import { useAcadFlag, usePermissionCheck } from '@edforge/abac'
import { Avatar, Figure, Skeleton, OfflineBanner, OverviewPill, buttonVariants, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useAttendanceToday, useStaffToday, useStudentClasses, useStudentsEnrolled, figureValue, known } from '@edforge/api-client/hooks'
import { schoolToday, weekDays } from '@edforge/date-utils'
import { getStudentAccounts, paymentKeys, useLateBills, usePaymentsSummary } from '@edforge/finance-services'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApprovalsPanel } from './approvals/ApprovalsPanel'
import { DECISIONS_HREF, useDecisionsPanel } from './approvals/useDecisionsPanel'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolClock } from './useSchoolClock'
import { useSeen } from './useSeen'
import { useWholeMoney } from '../../../components/home/phone/hooks'
import { useTouchWide } from '../../../hooks/useTouchWide'
import { LeaderToday, type LeaderTodayView, type TodayParts } from './LeaderToday'
import { counterTitle, counterWords, latestAtCounter, classOf, paymentsTaken, takenPayments, examsToWriteNeed, lateBillsNeed, leaderEyebrow, leaderJobs, type JobGlyph, type NeedWords } from './model/leader-page'
import { StudentAsks } from './approvals/StudentAsks'
import { dayIn, takenSince } from './useReceiptsToday'
import { useWaitingDecisions } from './useWaitingDecisions'
import { useExamsToWrite } from './useExamsToWrite'
import { allMarkedSentence, clock, leadFigures, leadSentence, noneMarkedSentence, quietWords, unmarkedStudents } from './model/words'
import { useLeaderDay } from './useLeaderDay'
import { useThisWeek, type ThisWeek } from './useThisWeek'
import { WEEK_TITLE, calmWeek } from './model/this-week'
import { useFollowUp, type FollowUp } from './useFollowUp'
import { useStaffAway, type StaffAway } from './useStaffAway'
import { useNightCheck } from './useNightCheck'
import { NightCard } from '../../../components/today/NightCard'
import { useBusCheck } from './useBusCheck'
import { STAFF_AWAY_TITLE } from './model/staff-away'
import { useTermName } from './useTermName'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { NoSchool } from './NoSchool'
import { PageTitle } from '../PageTitle'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { useFramePage } from '@edforge/config/dock-place'
import { dayHref } from './day-href'
import { useSchedulingAccess } from '../../../lib/scheduling/access'
import { useSaid } from './said'

const GLYPH: Record<JobGlyph, ReactNode> = {
  payment: <Banknote aria-hidden="true" />,
  admit: <UserPlus aria-hidden="true" />,
  message: <MessageSquare aria-hidden="true" />,
  cover: <Users aria-hidden="true" />,
  event: <CalendarPlus aria-hidden="true" />,
}

const FINANCE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-finance-soft text-area-finance-ink"><FileText aria-hidden="true" /></span>
const ACADEMICS_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-academics-soft text-area-academics-ink"><FileText aria-hidden="true" /></span>

const LEAVE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-people-soft text-area-people-ink"><Calendar aria-hidden="true" /></span>
const RESULTS_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-academics-soft text-area-academics-ink"><ClipboardCheck aria-hidden="true" /></span>
const REFUND_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-finance-soft text-area-finance-ink"><Banknote aria-hidden="true" /></span>
const UNREAD_TILE = 'grid h-9 w-9 place-items-center rounded-[10px] bg-background-tertiary text-text-secondary'

/** Where a design link opens on uat (placeHref); null while nothing there opens it, and then the button stays off (TD-1). */
export type PlaceHref = (to: string, params?: Readonly<Record<string, string>>) => string | null

function withHref<A extends { to: string; params?: Readonly<Record<string, string>> }>(a: A | undefined, href: PlaceHref): A | undefined {
  const to = a && href(a.to, a.params)
  return a && to ? { ...a, to } : undefined
}

function pill(a: NeedWords['action'], href: PlaceHref) {
  const to = a && href(a.to, a.params)
  return a && to ? <OverviewPill href={to}>{a.label}</OverviewPill> : undefined
}

function openOf(a: NeedWords['action'], href: PlaceHref) {
  const to = a && href(a.to, a.params)
  return a && to ? { href: to, label: a.label } : undefined
}

function footOf(f: { text?: string; label: string; to: string; aria: string } | undefined, href: PlaceHref) {
  const to = f && href(f.to)
  return f && to ? { text: f.text, label: f.label, to, aria: f.aria } : undefined
}

// The office's Trips page shows both a call for help and who is still on board.
const BUS_PAGE = '/people/transport'

const FOLLOW_UP_TITLE = 'Students to follow up'

/** The vice principal's calls to make: who is out with no word from home. */
function followUpBlock(f: FollowUp, href: PlaceHref): LeaderTodayView['blocks'] {
  const block = { key: 'follow-up', title: FOLLOW_UP_TITLE, rows: [] }
  if (f.state === 'off') return []
  if (f.state === 'loading') return [{ ...block, loading: true }]
  if (f.state === 'failed') return [{ ...block, failed: { what: 'student attendance', retry: f.retry } }]
  if (f.state === 'none-marked') return [{ ...block, quiet: { text: 'No class has taken attendance yet.' } }]
  const { absent, noWord, late } = f.day
  // With a class still to mark, nobody is out only so far.
  if (absent === 0 && late === 0) return [{ ...block, quiet: f.complete ? { text: 'No one is absent or late today.', done: true } : { text: 'No one is marked absent or late yet.' } }]
  const out = `${absent} ${absent === 1 ? 'is' : 'are'} absent`
  const students = href('students')
  // Without the leave requests a family may have written, so only what the record says is claimed.
  const unexplained = f.certain ? 'no word from home' : 'no reason recorded'
  const explained = f.certain ? 'all with word from home' : 'all with a reason recorded'
  return [{
    ...block,
    summary: absent === 0 ? `No one is ${f.complete ? '' : 'marked '}absent${f.complete ? '' : ' yet'}. ${late} came in late.` : noWord.length === 0 ? f.unlisted ? `${out}.` : `${out}, ${explained}.` : `${out}, ${noWord.length} with ${unexplained}.`,
    rows: f.shown.map((s) => ({ key: s.studentId, round: true, lead: <Avatar name={s.name} personKind="student" />, title: s.grade ? `${s.name}, ${s.grade}` : s.name, sub: f.certain ? 'No word from home' : 'No reason recorded', subTone: 'warning' as const })),
    // The students list reads the daily register: with nobody on it, it would open empty.
    foot: students && f.listed > 0 ? { text: late > 0 && absent > 0 ? `${late} came in late` : undefined, label: 'See all', to: `${students}?show=today`, aria: 'See all students absent or late today' } : undefined,
  }]
}

function staffBlock(away: StaffAway, href: PlaceHref): LeaderTodayView['blocks'] {
  if (away.state === 'failed') return [{ key: 'staff', title: STAFF_AWAY_TITLE, rows: [], failed: { what: 'staff attendance', retry: away.retry } }]
  if (away.state === 'loading') return [{ key: 'staff', title: STAFF_AWAY_TITLE, rows: [], loading: true }]
  if (away.state !== 'ready' || !away.view) return []
  const v = away.view
  return [{
    key: 'staff',
    title: STAFF_AWAY_TITLE,
    summary: v.summary,
    rows: v.rows.map((r) => ({
      key: r.key, round: true, lead: <Avatar name={r.name} photoUrl={r.photoUrl} personKind="staff" />, title: r.name, sub: r.sub, subTone: r.warning ? 'warning' as const : undefined, value: r.subject,
      href: href('staff-profile', { staffId: r.staffId }) ?? undefined,
    })),
    foot: footOf(v.foot, href),
  }]
}

const NEW_EVENT = '/academics/setup/year?select=event:new'

function weekBlock(week: ThisWeek, href: PlaceHref, calm: boolean, title: string = WEEK_TITLE): LeaderTodayView['blocks'] {
  if (week.state === 'failed') return [{ key: 'week', title, rows: [], failed: { what: 'this week’s events', retry: week.retry } }]
  if (week.state === 'loading') return [{ key: 'week', title, rows: [], loading: true }]
  if (week.state !== 'ready' || !week.view) return []
  const v = calm ? calmWeek(week.view) : week.view
  const calendar = href('calendar/day')
  return [{
    key: 'week',
    title,
    summary: v.summary,
    rows: v.rows.map((r) => ({ key: r.key, date: { day: r.day, date: r.date }, title: r.title, sub: r.sub, href: dayHref(calendar, r.on) })),
    // Until the calendar opens at a week, "See the calendar" opens the calendar.
    foot: footOf(v.foot && { ...v.foot, to: href(v.foot.to) ? v.foot.to : 'calendar/day' }, href),
  }]
}

const PARTS: TodayParts = {
  Filled: ({ to, children }) => <a className={buttonVariants({ variant: 'filled', className: 'touch:text-base phone:text-base' })} href={to}>{children}</a>,
}
const QUIET_PARTS: typeof PARTS = { ...PARTS, Filled: ({ to, children }) => <OverviewPill href={to}>{children}</OverviewPill> }

export function LeaderPage({ persona, schoolId, href: placed }: { persona: 'admin' | 'principal' | 'vice-principal'; schoolId: string; href: PlaceHref }) {
  const { said } = useSaid()
  const { date } = useHomeGreeting()
  const findCover = useAcadFlag('acadTodayFindCover')
  const messageParents = useAcadFlag('acadTodayMessageParents')
  const assignWriters = useAcadFlag('acadTodayAssignWriters')
  // Leave is decided on Today itself where the inbox is on (shell/today/approvals); elsewhere it opens Leave.
  const { on: inboxOn, open: deciding, money: sees, close } = useDecisionsPanel(schoolId)
  // A part with no page behind it is drawn only where its flag is on (the capture build), and leads nowhere there.
  const href = useCallback<PlaceHref>((to, params) => {
    // The server's side of Cover a class isn't switched on, so no way into the sheet is offered until the flag is.
    if (to === 'timetable/cover' && !findCover) return null
    const drawn = to === 'timetable/cover' || (to === 'send-to-families/notice' && messageParents) || (to === 'exam' && assignWriters)
    // The By bill view isn't built yet, so the late invoices open on the Invoices list, narrowed to them.
    const late = to === 'accounts/by-bill#late' && placed('accounts') ? '/finance/invoices?late=true' : null
    if ((to === 'leave/leave' || to === 'approvals') && inboxOn) return DECISIONS_HREF
    // Results with no page of their own yet are published from the panel.
    return placed(to, params) ?? late ?? (drawn ? '#' : to === 'exam' && inboxOn ? DECISIONS_HREF : null)
  }, [placed, findCover, messageParents, assignWriters, inboxOn])
  // The attendance sentence opens today's absent students, with a guardian to call.
  const students = placed('students')
  const absentToday = students && `${students}?show=today`
  const check = usePermissionCheck()
  const settings = useSettings()
  const { zone, unread } = useSchoolZone()
  const today = schoolToday(zone)
  useFramePage()
  const now = useSchoolClock(zone)
  const money = useWholeMoney()
  const canMoney = persona !== 'vice-principal' && check({ action: 'view', resource: 'billing', schoolId })
  const canStaff = check({ action: 'view', resource: 'staff', schoolId })
  const { canEditCalendar } = useSchedulingAccess(schoolId)

  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const { isError: yearFailed, refetch: askYear } = year
  const enrolled = useStudentsEnrolled(schoolId, yearId)
  const attendance = useAttendanceToday(schoolId, yearId, today)
  const staff = useStaffToday(schoolId, { canRead: canStaff })
  const week = weekDays(today, settings.weekStartsOn === 'monday' ? 1 : 0)
  // The headline and the day are read first. Everything else is asked once they are drawn.
  const headed = !year.isLoading && !(yearId && enrolled.state === 'loading')
  // Already read by the frame for the person's picture, so a leader who teaches costs no request.
  const ownStaffId = useCurrentUserProfile().data?.staffId
  const day = useLeaderDay(schoolId, today, now, { canStaff, yearId, later: headed, timeless: unread, decidesLeave: persona !== 'vice-principal', studentLeaveHere: persona !== 'admin', teaches: persona === 'admin' ? undefined : ownStaffId })
  const usable = headed && day.state !== 'loading'
  const desked = canMoney && persona === 'admin' && usable
  // What sits below the day is read when it comes into view.
  const [sideRef, sideSeen] = useSeen()
  const collected = usePaymentsSummary(schoolId, { from: week[0], to: today }, { enabled: desked })
  const { data: till, isError: tillFailed, refetch: refetchTill } = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: desked && sideSeen })
  // The latest at the counter.
  const latest = useQuery({
    queryKey: [...paymentKeys.all, 'today-latest', schoolId, today, till?.completed.count, till?.partiallyRefunded.count],
    // All of today's: the server can't order payments saved with only their day among themselves.
    queryFn: () => takenPayments(till!, async (status) => ({ items: await takenSince(schoolId, status, today, dayIn(zone)) })),
    enabled: desked && sideSeen && !!till,
    staleTime: 60_000,
  })
  // Each payer's class, for the two rows.
  const atCounter = latestAtCounter(latest.data, today, zone, unread)
  const firstStudent = atCounter[0]?.studentId
  const firstClass = classOf(useStudentClasses(desked ? schoolId : undefined, atCounter[0]?.studentId, yearId).data)
  const secondClass = classOf(useStudentClasses(desked ? schoolId : undefined, atCounter[1]?.studentId, yearId).data)
  // The latest-due account, for "up to 72 days late".
  const oldest = useQuery({
    queryKey: ['today', 'oldest-late', schoolId],
    queryFn: () => getStudentAccounts(schoolId, { sort: 'daysLate', limit: 1 }),
    enabled: desked,
    staleTime: 5 * 60_000,
  })
  const late = useLateBills(schoolId, { canRead: desked })
  const night = useNightCheck(schoolId, today, { canRead: usable })
  const bus = useBusCheck(schoolId, today, { canRead: usable, zone })
  // With the bus pages off the address only leads home, so no button is drawn.
  const busPages = useAcadFlag('acadBusPages')
  const away = useStaffAway(schoolId, today, { canRead: canStaff && persona !== 'admin' && usable && sideSeen })
  const followUp = useFollowUp(schoolId, today, { canRead: persona === 'vice-principal' && usable, yearId })
  const toWrite = useExamsToWrite(schoolId, today, { canRead: persona !== 'admin' && usable })
  const waiting = useWaitingDecisions(schoolId, { canRead: inboxOn && usable, refunds: persona !== 'vice-principal' && sees, money, today, timeZone: zone })
  // An admin's morning is quiet once everyone is marked: nothing is chased, and the side column looks ahead.
  const closed = day.state === 'no-school'
  const quiet = !closed && persona === 'admin' && allMarkedSentence(attendance, enrolled) !== null
  // On a phone or iPad it always does: This week is the visible way to the calendar, which the dock no longer carries (design 2.0.5).
  const isPhone = useIsPhone()
  const onDock = useTouchWide() || isPhone
  const weekShown = persona !== 'admin' || quiet || onDock || closed
  // A closed day draws no side column to watch, and the week is what it shows.
  const ahead = useThisWeek(schoolId, today, weekShown && usable && (sideSeen || closed))
  const term = useTermName(schoolId, today, { canRead: usable })
  // The time the page's figures are from: the last moment the day was read while online.
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && day.state === 'ready') readAt.current = now

  // A part with its own block says for itself that it didn't load. What has none is named once, above the day.
  const client = useQueryClient()
  const headline = !closed && !yearFailed && !day.attendanceFailed ? [enrolled, attendance.in, attendance.absent] : []
  const unreadParts = [...new Set([
    headline.some((f) => f.state === 'unavailable') && 'student attendance',
    !closed && [staff.in, staff.onStaff].some((f) => f.state === 'unavailable') && 'staff attendance',
    ...(day.unread ?? []),
    ([late.count, late.amount].some((f) => f.state === 'unavailable') || oldest.isError) && 'late invoices',
    (collected.isError || latest.isError) && 'payments',
    inboxOn && waiting.failed && 'approvals',
    // The Staff away block names its own failed read.
  ].filter((x): x is string => !!x && !(x === 'staff attendance' && away.state === 'failed')))]
  const unreadLine = unreadParts.length ? `Couldn't load ${unreadParts.length > 1 ? `${unreadParts.slice(0, -1).join(', ')} and ${unreadParts.at(-1)}` : unreadParts[0]}.` : undefined
  const readAgain = useCallback(() => void client.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' }), [client])

  const view = useMemo<LeaderTodayView>(() => {
    // A disabled read can still hold another page's cached answer: money shows only where this person sees it.
    const office = canMoney && persona === 'admin'
    const exams = persona !== 'admin' && toWrite ? examsToWriteNeed(toWrite, today) : null
    // Nothing on the day asks anything of the leader, and every exam paper is known to be written.
    // With no current year read, the overview is never asked, so a failed year read is a failed attendance read.
    const attendanceRetry = yearFailed ? () => void askYear() : day.attendanceFailed
    // "Nothing else needs you" is said only once the children's checks have answered and found nothing.
    const clear = online && night.settled && bus.settled && !night.missing.length && !night.notTaken.length && !night.retry && !bus.items.length && !bus.retry
    const nothingWaits = clear && !exams && !attendanceRetry && (!inboxOn || waiting.answered) && !waiting.results && !waiting.refunds && day.state === 'ready' && day.settled !== false && !unreadLine && day.rows.every((r) => r.items.every((it) => !it.action && it.tone !== 'warning'))
    // An admin has no exam papers to chase: theirs is quiet once everyone is marked, overdue bills left alone as drawn.
    const calm = nothingWaits && (persona === 'admin' ? quiet : !!toWrite)
      && followUp.state !== 'failed' && followUp.state !== 'loading' && away.state !== 'failed' && away.state !== 'loading'
    const need = office && !quiet ? lateBillsNeed(late.count, late.amount, money, oldest.data?.items?.[0]?.daysLate) : null
    const collecting = office && !collected.data && !collected.isError
    const counting = office && !till && !tillFailed
    const desk = office && till ? counterWords({ count: paymentsTaken(till), total: till.netCollected, asOf: unread ? undefined : now, latest: latestAtCounter(latest.data, today, zone, unread) }, money) : null
    // Held as loading until it has been looked at.
    const unseenWeek = !sideSeen && weekShown ? { state: 'loading' as const } : ahead
    const unseenStaff = !sideSeen && canStaff && persona !== 'admin' ? { state: 'loading' as const } : away
    // A source the inbox couldn't read keeps its place, with a way to ask again (pending/today/needs-you).
    const onlyOne = !unreadLine && waiting.unread.results !== waiting.unread.refunds
    const unreadNeed = (key: string, what: string, icon: ReactNode) => ({
      key, tile: <span className={UNREAD_TILE}>{icon}</span>, title: `Couldn’t check ${what} just now`,
      sub: onlyOne ? 'One may be waiting. Everything else here is up to date.' : 'One may be waiting.',
      action: <OverviewPill onSelect={waiting.retry}>Try again</OverviewPill>,
    })
    const needRow = (n: NeedWords | null, tile: ReactNode) =>
      n ? [{ key: n.key, tile, title: n.key === 'late-bills' ? <Figure name="late" value={figureValue(late.amount) ?? null}>{n.title}</Figure> : n.title, sub: n.sub, subTone: n.subTone, action: pill(n.action, href), open: openOf(n.action, href) }] : []
    return {
      // With no current year (404) the year's reads are never asked, so they are not waited for.
      loading: day.state === 'loading' || year.isLoading || (!!yearId && enrolled.state === 'loading'),
      eyebrow: leaderEyebrow(now) ?? '',
      closed: closed ? <NoSchool schoolId={schoolId} today={today} /> : undefined,
      sentence: allMarkedSentence(attendance, enrolled) ?? leadSentence(attendance.in, enrolled) ?? (day.state === 'ready' ? noneMarkedSentence(attendance, enrolled) : null) ?? '',
      sentenceHref: absentToday || undefined,
      unread: unreadLine ? { line: unreadLine, retry: readAgain } : undefined,
      figures: [
        // Its place is held while it is read, so the line doesn't move under the eye.
        ...(collecting ? [{ value: <Skeleton className="w-20" />, label: 'collected this week' }] : []),
        ...leadFigures({
          notMarked: day.state !== 'no-school' && !allMarkedSentence(attendance, enrolled) ? unmarkedStudents(enrolled, attendance.in, attendance.absent, attendance.remote) : undefined,
          collectedWeek: office && collected.data ? money(collected.data.netCollected) : null,
          staffIn: [staff.in, staff.onStaff],
          inSession: day.inSession != null ? known(day.inSession) : undefined,
        }),
      ],
      rows: day.rows.map((r) => ({ ...r, quiet: r.quiet === quietWords.dismissal && !nothingWaits ? undefined : r.quiet, items: r.items.map((it) => ({ ...it, action: withHref(it.action, href) })) })),
      unchecked: [
        ...(bus.retry ? [{ what: 'the buses', retry: bus.retry }] : []),
      ],
      jobs: leaderJobs(persona, { takesPayments: canMoney }).flatMap((j) => {
        // The calendar page only shows the year. A new event is written in the year's own editor, by who may write it.
        const to = j.key === 'event' ? (canEditCalendar ? NEW_EVENT : null) : href(j.to)
        return to && !(closed && j.key === 'cover') ? [{ key: j.key, label: j.label, to, icon: GLYPH[j.glyph] }] : []
      }),
      needs: [
        ...needRow(day.closedLeave ?? null, LEAVE_TILE),
        ...(waiting.unread.results ? [unreadNeed('results-unread', 'results', <ClipboardCheck aria-hidden="true" />)] : needRow(waiting.results, RESULTS_TILE)),
        ...(waiting.unread.refunds ? [unreadNeed('refunds-unread', 'refunds', <Banknote aria-hidden="true" />)] : needRow(waiting.refunds, REFUND_TILE)),
        ...needRow(exams, ACADEMICS_TILE),
        ...needRow(need, FINANCE_TILE),
      ],
      // A day with no school has nobody to chase, cover or count: what still waits, then what is coming up.
      blocks: closed ? weekBlock(ahead, href, false, 'Coming up') : [...(attendanceRetry ? [{ key: 'attendance', title: 'Attendance', rows: [], failed: { what: 'attendance', retry: attendanceRetry } }] : []), ...(desk
        ? [{
            key: 'counter', title: desk.title, summary: <Figure name="paymentsToday" value={till ? paymentsTaken(till) : null}>{desk.summary}</Figure>, foot: footOf(desk.foot, href),
            rows: desk.rows.map((r) => ({ key: r.key, round: true, lead: <Avatar name={r.title} personKind="student" />, title: [r.title, r.studentId === firstStudent ? firstClass : secondClass].filter(Boolean).join(', '), sub: r.sub, value: r.value, strong: true, href: href('receipt', { paymentId: r.key }) ?? undefined })),
          }, ...(quiet || onDock ? weekBlock(unseenWeek, href, calm) : [])]
        : office && tillFailed
          ? [{ key: 'counter', title: counterTitle(unread ? undefined : now), rows: [], failed: { what: 'payments', retry: () => void refetchTill() } }, ...(onDock ? weekBlock(unseenWeek, href, false) : [])]
          : counting
            ? [{ key: 'counter', title: counterTitle(unread ? undefined : now), rows: [], loading: true }, ...(onDock ? weekBlock(unseenWeek, href, false) : [])]
            : [...followUpBlock(followUp, href), ...staffBlock(unseenStaff, href), ...weekBlock(unseenWeek, href, calm)])],
    }
  }, [night, bus, year.isLoading, yearFailed, askYear, yearId, toWrite, today, followUp, away, ahead, attendance, collected.isError, latest.data, oldest.data, zone, unread, persona, late.count, late.amount, money, till, tillFailed, refetchTill, closed, schoolId, now, enrolled, collected.data, staff.in, staff.onStaff, day, canMoney, canEditCalendar, href, quiet, onDock, absentToday, waiting, inboxOn, online, unreadLine, readAgain, firstStudent, firstClass, secondClass, sideSeen, weekShown, canStaff])

  // While the night alert shows, its button is the page's one filled button.
  const alerting = night.missing.length > 0 || night.notTaken.length > 0 || bus.items.length > 0
  const parts = useMemo<TodayParts>(() => ({ ...(alerting ? QUIET_PARTS : PARTS), Asks: ({ to }) => <StudentAsks schoolId={schoolId} today={today} all={to} /> }), [alerting, schoolId, today])

  return (
    <>
      <PageTitle today title={said('Today')} line={term ? <>{date} <span className="text-text-tertiary">· {term}</span></> : date} />
      {/* The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`). */}
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} limits className="mb-5" />
      </div>
      {/* A missing boarder stands above everything the day holds. */}
      <NightCard night={night} buses={bus.items} busHref={busPages ? BUS_PAGE : undefined} className="mb-5" />
      <LeaderToday view={view} parts={parts} sideRef={sideRef} />
      {inboxOn && (
        <ApprovalsPanel
          open={deciding}
          onClose={close}
          schoolId={schoolId}
          today={today}
          asOf={clock(now)}
          money={sees}
          href={placed}
          formatMoney={money}
        />
      )}
    </>
  )
}
