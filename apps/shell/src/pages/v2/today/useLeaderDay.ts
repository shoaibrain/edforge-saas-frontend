/**
 * The leader's day from the school's records: the bell schedule with today's
 * own times, every class's meetings, attendance per class, the office's staff
 * marks and staff leave. The rows and the side list come from the pure model,
 * so this hook only reads and hands over. A read that fails leaves its items
 * off the page; it never turns into "nothing needs you".
 */
import { useMemo } from 'react'
import { useDayEvents, useNoticesNotRead, useSchoolDay, useSchoolTimetable, useSectionsSummary, useStaffAttendance, useStaffLeave, useStaffList, type DayEvent, type DayEventProposed, type ReadState } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { withDatedTimes } from '../../../lib/teacher-day'
import { daySpine } from './model/day-spine'
import { hangDay } from './model/hang'
import { eventItems } from './model/day-events'
import { coverItems, leaveItem, noTeacherItems, notMarkedItems, type StaffMark } from './model/leader-items'
import { leaderRows, type LeaderItem, type LeaderRowView } from './model/leader-view'

export interface LeaderDay {
  /** 'loading' until the spine can be drawn; 'failed' when the day itself can't be read. */
  state: 'loading' | 'ready' | 'failed' | 'no-school'
  rows: LeaderRowView[]
  /** Items with no hour: Not on the clock. */
  offClock: LeaderItem[]
  /** Classes meeting now, when the timetable was read. */
  inSession?: number
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const ok = (s: ReadState) => s === 'ready'

export function useLeaderDay(schoolId: string, today: string, now: string, { canStaff = true, yearId }: { canStaff?: boolean; yearId?: string } = {}): LeaderDay {
  const timetable = useSchoolTimetable(schoolId, today)
  const bell = useClassPeriods(schoolId)
  const classes = useSectionsSummary(schoolId, { date: today })
  // The overview says which classes are expected to take attendance: a subject class isn't when the school marks once a day.
  const register = useSchoolDay(schoolId, yearId, today, { canRead: !!yearId })
  const marks = useStaffAttendance(schoolId, { from: today, to: today }, { canRead: canStaff })
  const away = useStaffLeave(schoolId, { from: today, to: today, status: 'approved' }, { canRead: canStaff })
  const waiting = useStaffLeave(schoolId, { from: today, to: addDays(today, 90), status: 'pending' }, { canRead: canStaff })
  const events = useDayEvents(schoolId, today)
  const staffList = useStaffList(schoolId, {}, { canRead: canStaff })
  const agendas = useFeature('acadEventAgenda')
  const dayItems = events.data?.items as (DayEvent & DayEventProposed)[] | undefined
  const noticeIds = useMemo(() => (dayItems ?? []).flatMap((e) => (e.noticeId ? [e.noticeId] : [])), [dayItems])
  const notSeen = useNoticesNotRead(schoolId, noticeIds, { canRead: canStaff })

  return useMemo(() => {
    if (timetable.state === 'loading' || bell.isLoading) return { state: 'loading', rows: [], offClock: [] }
    if (!ok(timetable.state) || !timetable.data) return { state: 'failed', rows: [], offClock: [] }
    if (timetable.data.isSchoolDay === false) return { state: 'no-school', rows: [], offClock: [] }

    const periods = timetable.data.periods
    const spine = daySpine(withDatedTimes(bell.data?.items ?? [], timetable.data.periods), now)
    const items: LeaderItem[] = []
    if (ok(classes.state) && classes.data) {
      const list = classes.data.items
      const sections = ok(register.state) ? register.data?.sectionCompletion?.sections : undefined
      const expected = sections && new Map(sections.map((x) => [x.sectionId, x.expected ?? x.keepsDailyRegister]))
      const due = expected ? list.filter((c) => expected.get(c.sectionId) !== false) : list
      items.push(...notMarkedItems(periods, due, now))
      if (ok(marks.state) && marks.data?.enabled) {
        const day: StaffMark[] = marks.data.days.find((d) => d.date === today)?.entries ?? []
        items.push(...noTeacherItems(periods, day, list, now))
      }
    }
    if (ok(away.state) && away.data) items.push(...coverItems(periods, away.data.items, today, now))
    if (ok(waiting.state) && waiting.data) {
      const pending = waiting.data.items.map((l) => ({ ...l, requestedOn: l.createdAt?.slice(0, 10) }))
      const it = leaveItem(pending, today)
      if (it) items.push(it)
    }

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
    const inSession = new Set(periods.filter((p) => mins(p.startTime) <= at && at < mins(p.endTime)).map((p) => p.sectionId)).size
    return { state: 'ready', rows: leaderRows(hung, now, breakLines), offClock: hung.offClock, inSession }
  }, [register.state, register.data, timetable.state, timetable.data, bell.isLoading, bell.data, classes.state, classes.data, marks.state, marks.data, away.state, away.data, waiting.state, waiting.data, events.state, events.data, dayItems, agendas, notSeen, staffList.rows, today, now])
}
