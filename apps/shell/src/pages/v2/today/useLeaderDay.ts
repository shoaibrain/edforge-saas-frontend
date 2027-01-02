/**
 * The leader's day from the school's records: the bell schedule with today's
 * own times, every class's meetings, attendance per class, the office's staff
 * marks and staff leave. The rows and the side list come from the pure model,
 * so this hook only reads and hands over. A read that fails leaves its items
 * off the page; it never turns into "nothing needs you".
 */
import { schoolDayOf } from '@edforge/date-utils'
import { useMemo } from 'react'
import { useApprovalsInbox, useBusAideGaps, useLeaveForToday, useNoticesNotRead, useRangeEvents, useSchoolDay, useSchoolTimetable, useSectionsSummary, useStaffAttendance, type DayEvent, type DayEventProposed, type ReadState } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { withDatedTimes } from '../../../lib/teacher-day'
import { daySpine } from './model/day-spine'
import { hangDay } from './model/hang'
import { eventItems } from './model/day-events'
import { eventSpan } from './model/coming-up'
import { useAllStaff } from './useAllStaff'
import { busAideItems, closedLeaveNeed, coverItems, coverUnreadItems, leaveItem, noTeacherItems, notMarkedItems, ownClassItems, studentLeaveItem, type StaffMark } from './model/leader-items'
import { leaderRows, type LeaderItem, type LeaderRowView } from './model/leader-view'
import { QUIET_FOLD, quietWords } from './model/words'

export interface LeaderDay {
  /** 'loading' until the spine can be drawn; 'failed' when the day itself can't be read. */
  state: 'loading' | 'ready' | 'failed' | 'no-school'
  rows: LeaderRowView[]
  /** Items with no hour: Not on the clock. */
  offClock: LeaderItem[]
  /** Classes meeting now, when the timetable was read. */
  inSession?: number
  /** Set when the classes or their attendance didn't come: reads them again. */
  attendanceFailed?: () => void
  /** The parts the day is built from that didn't load, by name. */
  unread?: string[]
  /** False while any of the day's reads is still out. */
  settled?: boolean
  /** Staff leave still waiting on a day with no school, which has no home time to hang it on. */
  closedLeave?: ReturnType<typeof closedLeaveNeed>
}

const ok = (s: ReadState) => s === 'ready'
const lost = (s: ReadState) => s === 'failed' || s === 'missing'
// A refusal with an error is the server or a firewall saying no; without one, this person was never meant to ask.
const broke = (r: { state: ReadState; error?: unknown }) => r.state === 'failed' || (r.state === 'refused' && !!r.error)

export function useLeaderDay(schoolId: string, today: string, now: string, { canStaff = true, yearId, later = true, timeless = false, decidesLeave = true, studentLeaveHere = true, teaches }: { canStaff?: boolean; yearId?: string; later?: boolean; timeless?: boolean; decidesLeave?: boolean; /** False where the drawing leaves student leave to the panel (an admin's day). */ studentLeaveHere?: boolean; teaches?: string } = {}): LeaderDay {
  const timetable = useSchoolTimetable(schoolId, today)
  const bell = useClassPeriods(schoolId)
  const classes = useSectionsSummary(schoolId, { date: today })
  // The overview says which classes are expected to take attendance: a subject class isn't when the school marks once a day.
  const register = useSchoolDay(schoolId, yearId, today, { canRead: !!yearId })
  // What the first screen doesn't wait for is asked once it is drawn.
  const next = later && timetable.state !== 'loading' && !bell.isLoading
  const marks = useStaffAttendance(schoolId, { from: today, to: today }, { canRead: canStaff && next })
  const { away, waiting } = useLeaveForToday(schoolId, today, { canRead: canStaff && next })
  // The same inbox the frame counts and the panel decides from, so the three never disagree.
  const studentLeaveOn = useFeature('acadStudentLeave')
  const inbox = useApprovalsInbox(schoolId, { canRead: next && studentLeaveOn })
  const [from, to] = eventSpan(today)
  const events = useRangeEvents(schoolId, from, to)
  const aideGaps = useBusAideGaps(schoolId, today, { canRead: canStaff && next })
  const agendas = useFeature('acadEventAgenda')
  const dayItems = useMemo(() => (events.data ? events.byDate.get(today) ?? [] : undefined) as (DayEvent & DayEventProposed)[] | undefined, [events.data, events.byDate, today])
  // Names are only needed where an event says who runs it.
  const namesNeeded = !!dayItems?.some((e) => e.responsibleStaffIds?.length)
  const staffList = useAllStaff(schoolId, { canRead: canStaff && next && namesNeeded })
  const noticeIds = useMemo(() => (dayItems ?? []).flatMap((e) => (e.noticeId ? [e.noticeId] : [])), [dayItems])
  const notSeen = useNoticesNotRead(schoolId, noticeIds, { canRead: canStaff && next })

  return useMemo(() => {
    if (timetable.state === 'loading' || bell.isLoading) return { state: 'loading', rows: [], offClock: [] }
    if (!ok(timetable.state) || !timetable.data) return { state: 'failed', rows: [], offClock: [] }
    if (timetable.data.isSchoolDay === false) {
      const closedLeave = decidesLeave && ok(waiting.state) && waiting.data ? closedLeaveNeed(waiting.data.items, today) : null
      return { state: 'no-school', rows: [], offClock: [], closedLeave, unread: broke(waiting) ? ['leave requests'] : undefined }
    }

    const periods = timetable.data.periods
    const spine = daySpine(withDatedTimes(bell.data?.items ?? [], timetable.data.periods), now)
    const items: LeaderItem[] = []
    // What a row with nothing on it may say, only where the read behind it was read.
    const inboxRead = ok(inbox.state) ? inbox.data : undefined
    const studentsKnown = !studentLeaveOn || (!!inboxRead && !inbox.stale && !inboxRead.unavailable?.includes('student_leave'))
    // False while a class that keeps a register in the period, with or without a teacher, hasn't taken it.
    let registers: (periodId: string, period: string) => string | undefined = () => undefined
    const known = { marked: false, waiting: decidesLeave && ok(waiting.state) && !!waiting.data && studentsKnown }
    if (ok(classes.state) && classes.data) {
      const list = classes.data.items
      // Until the overview says which classes take attendance, none is named: it could be one that doesn't.
      if (ok(register.state)) {
        const sections = register.data?.sectionCompletion?.sections
        const expected = sections && new Map(sections.map((x) => [x.sectionId, x.expected ?? x.keepsDailyRegister]))
        const due = expected ? list.filter((c) => expected.get(c.sectionId) !== false) : list
        // Their own classes first on each hour, and one of theirs that ended unmarked isn't chased twice.
        const own = teaches ? ownClassItems(periods, list, teaches, now, expected) : undefined
        items.push(...(own?.items ?? []), ...notMarkedItems(periods, own ? due.filter((c) => !own.unmarked.has(c.sectionId)) : due, now, timeless, due.every((c) => c.attendance.state === 'not_started')))
        known.marked = true
        const state = new Map(list.map((c) => [c.sectionId, c.attendance.state]))
        // A class that keeps no register is never spoken for.
        registers = (periodId, period) => {
          const here = periods.filter((m) => m.classPeriodId === periodId)
          const due = here.filter((m) => expected?.get(m.sectionId) !== false)
          if (!due.length || !due.every((m) => ['complete', 'empty'].includes(state.get(m.sectionId) ?? ''))) return undefined
          return due.length === here.length ? quietWords.marked(period) : quietWords.registers(period)
        }
      }
    }
    const leave = ok(away.state) && away.data ? new Set(away.data.items.filter((l) => l.status === 'approved').map((l) => l.staffId)) : undefined
    let marked: Map<string, StaffMark['status']> | undefined
    if (ok(marks.state) && marks.data?.enabled) {
      const day: StaffMark[] = marks.data.days.find((d) => d.date === today)?.entries ?? []
      // With the covers unread, nobody is known to be without a teacher.
      if (!timetable.data.coverUnavailable) {
        items.push(...noTeacherItems(periods, day, classes.data?.items ?? [], now, leave))
        marked = new Map(day.map((m) => [m.staffId, m.status]))
      }
    }
    if (timetable.data.coverUnavailable) items.push(...coverUnreadItems(periods, now))
    if (ok(away.state) && away.data) items.push(...coverItems(periods, away.data.items, today, now))
    if (decidesLeave && ok(waiting.state) && waiting.data) {
      const pending = waiting.data.items.map((l) => ({ ...l, requestedOn: schoolDayOf(l.createdAt) ?? undefined }))
      const it = leaveItem(pending, today)
      if (it) items.push(it)
    }
    // A vice principal decides no staff leave and may still decide a student's: the server says which.
    if (studentLeaveOn && inboxRead) {
      const it = studentLeaveItem(inboxRead.items.filter((i) => i.studentLeave && i.approve).length)
      // Left off the day, a waiting request still means dismissal is not quiet.
      if (it && studentLeaveHere) items.push(it)
      else if (it) known.waiting = false
    }
    items.push(...busAideItems(aideGaps))

    let breakLines: Record<string, string> = {}
    if (ok(events.state) && events.data) {
      const names = new Map(staffList.rows.map((p) => [p.staffId, `${p.firstName} ${p.lastSurname}`]))
      const told = (dayItems ?? []).map((e) => ({
        ...e,
        agenda: agendas ? e.agenda : undefined,
        parentsNotSeen: e.noticeId ? notSeen.get(e.noticeId) : undefined,
      }))
      const day = eventItems({ events: told, spine, now, names })
      items.push(...day.items)
      breakLines = day.breakLines
    }
    const hung = hangDay(spine, items)
    const at = Number(now.slice(0, 2)) * 60 + Number(now.slice(3, 5))
    const mins = (t: string | null) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : Number.NaN)
    // With no clock there is no "now", so nothing is counted as being in session.
    const inSession = timeless ? undefined : new Set(periods.filter((p) => mins(p.startTime) <= at && at < mins(p.endTime)).map((p) => p.sectionId)).size
    // Said of a row only when every class in it has a cover, or a teacher marked in today and not on leave.
    const staffed = (key: string) => {
      const ids = new Set(key.split('+'))
      const here = periods.filter((p) => ids.has(p.classPeriodId))
      return !!marked && !!leave && here.length > 0 && here.every((p) => !!p.cover || p.staff.some((s) => s.role === 'primary' && ['present', 'late'].includes(marked.get(s.staffId) ?? '') && !leave.has(s.staffId)))
    }
    const quiet: Record<string, string> = {}
    const first = [...periods].filter((p) => p.startTime && p.endTime).sort((a, b) => mins(a.startTime) - mins(b.startTime))[0]
    for (const r of hung.rows) {
      if (r.items.length) continue
      const taken = known.marked && first?.periodName && r.st === 'past' && r.periodId === first.classPeriodId ? registers(first.classPeriodId, first.periodName) : undefined
      if (taken) quiet[r.key] = taken
      else if (r.through && staffed(r.key)) quiet[r.key] = QUIET_FOLD
      else if (r.st === 'now' && inSession !== undefined && inSession > 1 && staffed(r.key)) quiet[r.key] = quietWords.taught(inSession)
      else if (known.waiting && r.st === 'end') quiet[r.key] = quietWords.dismissal
    }
    const attendanceFailed = lost(register.state) || lost(classes.state) || broke(register) || broke(classes)
      ? () => {
          classes.refetch()
          register.refetch()
        }
      : undefined
    const unread = [
      broke(marks) && 'staff attendance',
      broke(away) && 'staff leave',
      (broke(waiting) || (studentLeaveOn && (broke(inbox) || !!inbox.data?.unavailable?.includes('student_leave')))) && 'leave requests',
      broke(events) && 'today’s events',
      !!timetable.data.coverUnavailable && 'covers',
    ].filter((x): x is string => !!x)
    // False while any of the day's reads is still out: until then an empty row is not a quiet one.
    const settled = [classes, register, marks, away, waiting, events, inbox].every((r) => r.state !== 'loading')
    return { state: 'ready', rows: leaderRows(hung, now, breakLines, quiet, timeless), offClock: hung.offClock, inSession, attendanceFailed, unread, settled }
  }, [register, timetable.state, timetable.data, bell.isLoading, bell.data, classes, marks, away, waiting, events, dayItems, agendas, notSeen, aideGaps, staffList.rows, today, now, decidesLeave, teaches, timeless, studentLeaveOn, studentLeaveHere, inbox])
}
