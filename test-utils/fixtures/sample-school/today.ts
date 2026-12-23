/**
 * The sample school's Wednesday, Feb 10, 2027 at 10:48 AM, as the Today reads answer it: the bell,
 * who teaches what in each period, who is in, who is away and who covers, the staff leave waiting,
 * and the money at the counter. Built from the story keys the generator carries over from the
 * design's data file (`day`, `teaching`, `staffToday`, `leaveWaiting`, `money`); a read whose story
 * key is missing answers 404, so a page shows its gap instead of an invented figure.
 *
 * Test only: never import this from application code.
 */

import type {
  AttendanceOverviewResponseDto,
  ClassPeriodResponseDto,
  LeaveRequestResponseDto,
  SectionsSummaryResponseDto,
  SectionTimetableResponseDto,
  StaffAttendanceRangeResponseDto,
  StaffSummaryDto,
} from '@aibrains/shared-types'
import { SAMPLE, type SampleClass, type SampleStaff } from './index'

interface StoryTeaching { class: string; subject: string; teacher: string; room: string }
interface StoryCover { class: string; by: string; what: string; room?: string }
interface StoryAway { name: string; reason: string; from: string; to: string; back: string; cover: StoryCover[] }
interface StoryLeave { name: string; type: string; from: string; to: string; schoolDays: number; asked: string }
export interface SampleToday {
  day?: { start: string; end: string; lunch: [string, string]; periods: Array<{ period: number; start: string; minutes: number }> }
  teaching?: StoryTeaching[]
  staffToday?: { in: number; away: StoryAway[]; notSignedIn: Array<{ name: string; needs: { class: string; subject: string; period: number; room: string } }> }
  leaveWaiting?: { staff: StoryLeave[] }
  money?: { collectedToday: number; paymentsToday: number; collectedThisWeek?: number; paymentsThisWeek?: number; late: { bills: number; total: number; oldestDays: number } }
  /** Homeroom classes whose teacher hasn't taken attendance yet (class keys, e.g. "7A"). */
  classesNotTaken?: string[]
}
export const STORY = SAMPLE as typeof SAMPLE & SampleToday

const STAMP = `${SAMPLE.year.startDate}T08:00:00.000Z`
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`
const staffByName = new Map(SAMPLE.staff.map((p) => [fullName(p), p]))
const classByKey = new Map(SAMPLE.classes.map((c) => [c.key, c]))
const homeroomOf = (c: SampleClass) => SAMPLE.staff.find((p) => p.id === c.homeroomStaffId)

function person(name: string): SampleStaff {
  const p = staffByName.get(name)
  if (!p) throw new Error(`The sample school has no staff member ${name}`)
  return p
}

/** "9:30 AM" → "09:30". */
export function clock(t: string): string {
  const m = /^(\d{1,2}):(\d{2}) ([AP]M)$/.exec(t)
  if (!m) throw new Error(`Not a clock time: ${t}`)
  const h = (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${m[2]}`
}
const plus = (hhmm: string, minutes: number) => {
  const t = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) + minutes
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const periodId = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`
const LUNCH_ID = '00000000-0000-4000-8000-000000000099'
const leaveIdOf = (name: string, status: string) => `00000000-0000-4000-9${status === 'approved' ? '000' : '111'}-${person(name).staffUniqueId.replace(/\D/g, '').padStart(12, '0')}`

/** The bell: eight periods and lunch. */
export function classPeriods(): ClassPeriodResponseDto[] | null {
  const day = STORY.day
  if (!day) return null
  const base = { schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, createdAt: STAMP, updatedAt: STAMP }
  const periods = day.periods.map((p): ClassPeriodResponseDto => ({
    ...base,
    periodId: periodId(p.period),
    classPeriodName: `Period ${p.period}`,
    startTime: clock(p.start),
    endTime: plus(clock(p.start), p.minutes),
    durationMinutes: p.minutes,
    sortOrder: p.period * 10,
    periodType: 'instructional',
    isAcademic: true,
  }))
  const [from, to] = day.lunch.map(clock)
  const lunchAfter = day.periods.filter((p) => clock(p.start) < from).length
  const lunch: ClassPeriodResponseDto = { ...base, periodId: LUNCH_ID, classPeriodName: 'Lunch', startTime: from, endTime: to, durationMinutes: 30, sortOrder: lunchAfter * 10 + 5, periodType: 'lunch', isAcademic: false }
  return [...periods, lunch].sort((a, b) => a.sortOrder - b.sortOrder)
}

interface Slot { period: number; classKey: string; subject: string; teacher: string; room: string }

/** Who teaches each class in each period: the class's subjects in turn, with the story's day laid over them. */
function slots(): Slot[] | null {
  const { day, teaching, staffToday } = STORY
  if (!day || !teaching || !staffToday) return null
  const out: Slot[] = []
  for (const c of SAMPLE.classes) {
    const own = teaching.filter((t) => t.class === c.key)
    for (const p of day.periods) {
      const t = own.length ? own[(p.period - 1) % own.length] : null
      const teacher = t?.teacher ?? (homeroomOf(c) ? fullName(homeroomOf(c)!) : null)
      if (!teacher) continue
      out.push({ period: p.period, classKey: c.key, subject: t?.subject ?? 'Homeroom', teacher, room: t?.room ?? c.room })
    }
  }
  const set = (classKey: string, period: number, subject: string, teacher: string, room?: string) => {
    const s = out.find((x) => x.classKey === classKey && x.period === period)
    if (s) Object.assign(s, { subject, teacher, ...(room ? { room } : {}) })
  }
  for (const away of staffToday.away) {
    for (const cover of away.cover) {
      const m = /^(.+), Period (\d+)$/.exec(cover.what)
      if (m) set(cover.class, Number(m[2]), m[1], away.name, cover.room)
    }
  }
  for (const n of staffToday.notSignedIn) set(n.needs.class, n.needs.period, n.needs.subject, n.name, n.needs.room)
  return out
}

/** The school's timetable today, every class, with the covers the story arranged. */
export function schoolTimetable(): SectionTimetableResponseDto | null {
  const all = slots()
  const day = STORY.day
  if (!all || !day) return null
  const coverOf = new Map<string, { by: string; away: string }>()
  for (const away of STORY.staffToday!.away) {
    for (const cover of away.cover) {
      const m = /Period (\d+)$/.exec(cover.what)
      if (m) coverOf.set(`${cover.class}#${m[1]}`, { by: cover.by, away: away.name })
    }
  }
  const start = new Map(day.periods.map((p) => [p.period, clock(p.start)]))
  const minutes = new Map(day.periods.map((p) => [p.period, p.minutes]))
  return {
    date: SAMPLE.now.date,
    schoolId: SAMPLE.school.id,
    isSchoolDay: true,
    bell: { bellScheduleId: null, name: null, dayType: null, source: 'class_periods' },
    periods: all.map((s) => {
      const c = classByKey.get(s.classKey)!
      const teacher = person(s.teacher)
      const cover = coverOf.get(`${s.classKey}#${s.period}`)
      return {
        order: s.period,
        classPeriodId: periodId(s.period),
        periodName: `Period ${s.period}`,
        startTime: start.get(s.period)!,
        endTime: plus(start.get(s.period)!, minutes.get(s.period)!),
        sectionId: c.id,
        sectionName: c.name,
        courseName: s.subject,
        room: s.room,
        staff: [{ staffId: teacher.id, name: s.teacher, role: 'primary' as const }],
        cover: cover ? { substituteStaffId: person(cover.by).id, substituteName: cover.by, leaveId: leaveIdOf(cover.away, 'approved'), absentStaffId: teacher.id } : null,
        attendanceTaken: null,
      }
    }),
  }
}

const notTaken = () => new Set((STORY.classesNotTaken ?? []).map((k) => classByKey.get(k)?.id).filter(Boolean))

/** Each class today: its homeroom teacher and whether attendance is taken. */
export function sectionsSummary(): SectionsSummaryResponseDto | null {
  if (!STORY.classesNotTaken) return null
  const open = notTaken()
  return {
    schoolId: SAMPLE.school.id,
    date: SAMPLE.now.date,
    termId: SAMPLE.year.terms.find((t) => t.startDate <= SAMPLE.now.date && SAMPLE.now.date <= t.endDate)?.id ?? null,
    isSchoolDay: true,
    items: SAMPLE.classes.map((c) => {
      const teacher = homeroomOf(c)
      const taken = !open.has(c.id)
      return {
        sectionId: c.id,
        sectionName: c.name,
        gradeLevel: c.gradeLevel,
        ...(teacher ? { primaryTeacherId: teacher.id, primaryTeacherName: fullName(teacher) } : {}),
        studentCount: c.size,
        attendance: { recordedCount: taken ? c.size : 0, byStatus: {}, state: taken ? ('complete' as const) : ('not_started' as const) },
        gradebook: null,
      }
    }),
  }
}

/** The school's attendance this morning, and which homerooms have taken it. */
export function attendanceOverview(): AttendanceOverviewResponseDto | null {
  if (!STORY.classesNotTaken) return null
  const a = SAMPLE.attendanceToday
  const recorded = a.in + a.late + a.absent
  const open = notTaken()
  // The story's students not marked sit in one class that has taken attendance.
  const holdsNotMarked = SAMPLE.classes.find((c) => !open.has(c.id) && c.size > a.notMarked)
  return {
    todaySummary: {
      date: SAMPLE.now.date, schoolId: SAMPLE.school.id, totalStudents: SAMPLE.students.length, totalRecorded: recorded,
      present: a.in, absent: a.absent, late: a.late, excused: 0, halfDay: 0, remote: 0,
      attendanceRate: Math.round(((a.in + a.late) / recorded) * 10000) / 100,
    },
    sectionCompletion: {
      totalSections: SAMPLE.classes.length,
      sectionsWithAttendance: SAMPLE.classes.length - open.size,
      sections: SAMPLE.classes.map((c) => {
        const recordedCount = open.has(c.id) ? 0 : c === holdsNotMarked ? c.size - a.notMarked : c.size
        return { sectionId: c.id, sectionNumber: c.short, courseName: 'Homeroom', studentCount: c.size, recordedCount, isComplete: recordedCount === c.size, keepsDailyRegister: true, expected: true, meetsToday: true }
      }),
    },
    trend: [],
    periodAverages: { last7Days: 0, last30Days: 0, academicYear: 0 },
    atRiskStudents: [],
    totalAtRiskCount: 0,
    absenceBreakdown: { unexcused: a.absent, excused: 0, late: a.late, halfDay: 0, remote: 0 },
    dayOfWeekPattern: {},
  }
}

/** Staff on the books by role, and how many aren't in or are away today. */
export function staffSummary(): StaffSummaryDto | null {
  const today = STORY.staffToday
  if (!today) return null
  const byRole: Record<string, { active: number; inactive: number }> = {}
  for (const p of SAMPLE.staff) byRole[p.role] = { active: (byRole[p.role]?.active ?? 0) + 1, inactive: 0 }
  return {
    schoolId: SAMPLE.school.id,
    total: SAMPLE.staff.length,
    byEmploymentStatus: {},
    byEmploymentType: {},
    byAccessStatus: {},
    awayToday: today.away.length,
    notSignedInToday: SAMPLE.staff.length - today.in,
    byRole,
  } as StaffSummaryDto
}

/** The office's sign-in sheet: everyone in, those away on leave, and nobody else. */
export function staffAttendance(from: string, to: string): StaffAttendanceRangeResponseDto | null {
  const today = STORY.staffToday
  if (!today) return null
  if (!(from <= SAMPLE.now.date && SAMPLE.now.date <= to)) return { enabled: true, days: [] }
  const away = new Set(today.away.map((a) => person(a.name).id))
  const out = new Set(today.notSignedIn.map((n) => person(n.name).id))
  return {
    enabled: true,
    days: [{
      schoolId: SAMPLE.school.id,
      date: SAMPLE.now.date,
      entries: SAMPLE.staff.filter((p) => !out.has(p.id)).map((p) => ({ staffId: p.id, status: away.has(p.id) ? ('on_leave' as const) : ('present' as const) })),
      markedBy: SAMPLE.staff[0].id,
      markedAt: `${SAMPLE.now.date}T15:40:00.000Z`,
      version: 1,
    }],
  }
}

const LEAVE_TYPE: Array<[RegExp, LeaveRequestResponseDto['leaveType']]> = [
  [/^training/i, 'professional_development'],
  [/^sick/i, 'sick'],
  [/^personal/i, 'personal'],
  [/^annual/i, 'annual'],
]
const leaveTypeOf = (words: string) => LEAVE_TYPE.find(([re]) => re.test(words))?.[1] ?? 'other'

/** "2 days ago", "Yesterday", "Today" → the day the request came in. */
function askedOn(asked: string): string {
  const day = (n: number) => new Date(Date.parse(`${SAMPLE.now.date}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
  if (/^today/i.test(asked)) return SAMPLE.now.date
  if (/^yesterday/i.test(asked)) return day(1)
  const m = /^(\d+) days ago$/i.exec(asked)
  if (m) return day(Number(m[1]))
  throw new Error(`Not a day a request came in: ${asked}`)
}

function leaveDto(name: string, type: string, from: string, to: string, status: 'approved' | 'pending', days: number, createdOn: string): LeaveRequestResponseDto {
  const p = person(name)
  return {
    leaveId: leaveIdOf(name, status), staffId: p.id, staffName: name, tenantId: SAMPLE.tenant.id, schoolId: SAMPLE.school.id,
    leaveType: leaveTypeOf(type), startDate: from, endDate: to, durationType: 'full_day', totalDays: days, status,
    createdAt: `${createdOn}T15:00:00.000Z`, updatedAt: `${createdOn}T15:00:00.000Z`,
  } as LeaveRequestResponseDto
}

/** Staff leave over a range: the leave taken today (approved) and the requests waiting (pending). */
export function schoolLeave(from: string, to: string, status: string | null): LeaveRequestResponseDto[] | null {
  const { staffToday, leaveWaiting } = STORY
  if (!staffToday || !leaveWaiting) return null
  const overlaps = (a: string, b: string) => a <= to && b >= from
  const approved = staffToday.away.filter((a) => overlaps(a.from, a.to)).map((a) => leaveDto(a.name, a.reason, a.from, a.to, 'approved', 1, a.from))
  const pending = leaveWaiting.staff.filter((l) => overlaps(l.from, l.to)).map((l) => leaveDto(l.name, l.type, l.from, l.to, 'pending', l.schoolDays, askedOn(l.asked)))
  return status === 'approved' ? approved : status === 'pending' ? pending : [...approved, ...pending]
}

/** Payments taken over a range of school days: today's counter, or the week so far when the story gives it. */
export function paymentsSummary(from: string, to: string) {
  const money = STORY.money
  if (!money) return null
  const today = SAMPLE.now.date
  const bucket = from === today && to === today
    ? { count: money.paymentsToday, amount: money.collectedToday }
    : money.collectedThisWeek !== undefined && to === today
      ? { count: money.paymentsThisWeek ?? 0, amount: money.collectedThisWeek }
      : null
  if (!bucket) return null
  const zero = { count: 0, amount: 0 }
  return {
    schoolId: SAMPLE.school.id, from, to,
    completed: bucket, partiallyRefunded: { ...zero, refundedAmount: 0, netAmount: 0 }, refunded: zero, voided: zero, pending: zero, failed: zero,
    netCollected: bucket.amount, totalRefunded: 0, totalCount: bucket.count, generatedAt: SAMPLE.now.iso, truncated: false,
  }
}

/** The finance overview the late-bills need reads: bills past due and what is still owed on them. */
export function financeDashboard() {
  const money = STORY.money
  if (!money) return null
  return {
    totalInvoiced: 0, totalCollected: 0, outstanding: 0,
    overdue: money.late.total,
    invoicesByStatus: { overdue: money.late.bills },
    truncated: false,
  }
}
