/** What a student's record shows to whom, and the term in figures (design 2.0, academics/students/record). */
import { billingPeriodName } from '@edforge/date-utils'
import type { Persona } from '@edforge/abac'

export type RecordPageId = 'attendance' | 'grades' | 'fees' | 'family' | 'health' | 'details' | 'history' | 'guardians' | 'documents'

export interface RecordSees {
  /** A parent or the student: their own record, with no internal history. */
  family: boolean
  attendance: boolean
  fees: boolean
  takePayment: boolean
  grades: boolean
  health: boolean
  /** The one "Staff must know" line, for staff who do not read the health record. */
  alert: boolean
  demographics: boolean
  papers: boolean
  /** An absence with no reason is theirs to follow up. */
  reason: boolean
}

/** The widest first: someone who is two things reads the record as the first. */
const ORDER: readonly Persona[] = ['admin', 'principal', 'vice-principal', 'counselor', 'nurse', 'accountant', 'librarian', 'teacher', 'staff', 'parent', 'student']

export function recordPersona(personas: readonly Persona[]): Persona {
  return ORDER.find((p) => personas.includes(p)) ?? 'staff'
}

const is = (p: Persona, ...among: Persona[]) => among.includes(p)

export function recordSees(p: Persona): RecordSees {
  const family = is(p, 'parent', 'student')
  const lead = is(p, 'admin', 'principal', 'vice-principal')
  return {
    family,
    attendance: !is(p, 'accountant', 'librarian'),
    fees: is(p, 'admin', 'accountant', 'parent'),
    takePayment: is(p, 'admin', 'accountant'),
    grades: !is(p, 'accountant', 'librarian', 'staff'),
    health: is(p, 'nurse', 'admin', 'principal', 'parent', 'student'),
    alert: is(p, 'teacher', 'vice-principal'),
    demographics: lead || family || p === 'counselor',
    papers: lead || family || p === 'teacher',
    reason: lead || is(p, 'teacher', 'counselor'),
  }
}

export interface DayMark {
  date: string
  status: string
  sectionId?: string
  notes?: string
  excuseReason?: string
  /** The classroom whose register owns the day. */
  ownerSectionId?: string
  checkInTime?: string
}

export interface TermDay {
  date: string
  status: 'present' | 'absent' | 'late' | 'excused'
  note?: string
  reason?: string
  sectionId?: string
  /** The classes whose registers have the student away that day. */
  classIds?: string[]
  /** When a late student came in, as the register wrote it. */
  at?: string
}

export interface Term {
  days: TermDay[]
  absent: TermDay[]
  late: TermDay[]
  /** Whole percent of marked days at school; null when no day is marked. */
  rate: number | null
}

const AWAY = new Set(['absent', 'excused'])

/**
 * One mark a day, oldest first: the school's mark wins over a class period's. A school day marked from the
 * registers reads "present" for a student who came late, so a day a class period has late reads late.
 */
export function term(records: readonly DayMark[], periods: readonly DayMark[] = []): Term {
  // The day's earliest arrival among the periods that have it late.
  const cameLate = new Map<string, string | undefined>()
  for (const p of periods) {
    if (p.status !== 'late' && p.status !== 'tardy') continue
    const date = p.date.slice(0, 10)
    const had = cameLate.get(date)
    cameLate.set(date, had && (!p.checkInTime || had < p.checkInTime) ? had : p.checkInTime)
  }
  // The school's mark for a day away names no class and keeps no reason; the class registers have both.
  const awayIn = new Map<string, { classIds: string[]; reason?: string }>()
  for (const p of periods) {
    if (!AWAY.has(p.status)) continue
    const date = p.date.slice(0, 10)
    const had = awayIn.get(date) ?? { classIds: [] }
    if (p.sectionId && !had.classIds.includes(p.sectionId)) had.classIds.push(p.sectionId)
    had.reason ??= p.excuseReason?.trim() || undefined
    awayIn.set(date, had)
  }
  const byDay = new Map<string, DayMark>()
  for (const r of records) {
    const date = r.date.slice(0, 10)
    const had = byDay.get(date)
    if (!had || (!r.sectionId && had.sectionId)) byDay.set(date, { ...r, date })
  }
  const days = [...byDay.values()]
    .map((r) => (r.status === 'present' && cameLate.has(r.date) ? { ...r, status: 'late', checkInTime: cameLate.get(r.date) } : r))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map<TermDay>((r) => ({
      date: r.date,
      status: r.status === 'absent' || r.status === 'excused' ? r.status : r.status === 'late' ? 'late' : 'present',
      note: r.notes?.trim() || undefined,
      reason: r.excuseReason?.trim() || (AWAY.has(r.status) ? awayIn.get(r.date)?.reason : undefined),
      sectionId: r.ownerSectionId ?? r.sectionId,
      ...(AWAY.has(r.status) && awayIn.get(r.date)?.classIds.length && { classIds: awayIn.get(r.date)!.classIds }),
      ...(r.status === 'late' && r.checkInTime && { at: r.checkInTime }),
    }))
  const absent = days.filter((d) => AWAY.has(d.status))
  return {
    days,
    absent,
    late: days.filter((d) => d.status === 'late'),
    rate: days.length ? Math.round((100 * (days.length - absent.length)) / days.length) : null,
  }
}

/** Absences nobody gave a reason for, newest first. */
export function unexplained(t: Term): TermDay[] {
  return t.absent.filter((d) => d.status === 'absent' && !d.note && !d.reason).reverse()
}

export interface Bill {
  id: string
  status: string
  dueDate: string
  amountDue: number
  grandTotal: number
  billingPeriod?: string | null
  billingPeriodRange?: string
  lineItems?: readonly { description: string }[]
}

/** What a late bill is for, as far as the bill itself says: its one fee, else its period. */
export function lateWhat(bill: Bill, language: string): { key: 'feeLateFor' | 'feeLateNamed' | 'feeLateBill' | 'feeLate'; fee?: string; period?: string } {
  const period = billingPeriodName(bill, language)
  const fee = bill.lineItems?.length === 1 ? bill.lineItems[0]!.description.trim() : ''
  // "January tuition" already names January 2027.
  const month = period?.match(/^(\p{L}+) \p{Nd}{4}$/u)?.[1] ?? period
  if (fee && period && !fee.toLowerCase().includes(month!.toLowerCase())) return { key: 'feeLateFor', fee, period }
  if (fee) return { key: 'feeLateNamed', fee }
  return period ? { key: 'feeLateBill', period } : { key: 'feeLate' }
}

export interface Money {
  bills: Bill[]
  owing: number
  /** The oldest bill past its due day with something left to pay. */
  late: { bill: Bill; days: number } | null
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

export function money(bills: readonly Bill[], today: string): Money {
  const live = bills.filter((b) => b.status !== 'draft' && b.status !== 'cancelled').sort((a, b) => b.dueDate.localeCompare(a.dueDate))
  const open = live.filter((b) => b.status !== 'written_off' && b.amountDue > 0)
  const oldest = [...open].reverse().find((b) => b.dueDate.slice(0, 10) < today)
  return {
    bills: live,
    owing: open.reduce((sum, b) => sum + b.amountDue, 0),
    late: oldest ? { bill: oldest, days: daysBetween(oldest.dueDate.slice(0, 10), today) } : null,
  }
}

export type StripCell = 'present' | 'absent' | 'late' | 'none' | 'off' | 'today' | 'ahead'

/**
 * The term's months as one cell a day. A weekday the school never marked is its day off; another unmarked past
 * day only says it has no mark, since a holiday and a register not yet taken look the same from here.
 */
export function termMonths(days: readonly TermDay[], today: string, monthOf: (date: string) => string = (date) => date.slice(0, 7)): { month: string; cells: StripCell[] }[] {
  if (!days.length) return []
  const at = (date: string) => new Date(`${date}T00:00:00Z`)
  const step = (date: string, by: number) => new Date(at(date).getTime() + by * 86_400_000).toISOString().slice(0, 10)
  const marked = new Map(days.map((d) => [d.date, d.status]))
  const school = new Set(days.map((d) => at(d.date).getUTCDay()))
  const last = days[days.length - 1]!.date
  const end = today > last ? today : last
  let first = days[0]!.date
  while (monthOf(step(first, -1)) === monthOf(first)) first = step(first, -1)
  const months: { month: string; cells: StripCell[] }[] = []
  for (let date = first; date <= end || monthOf(date) === monthOf(end); date = step(date, 1)) {
    if (!months.length || monthOf(date) !== monthOf(months[months.length - 1]!.month)) months.push({ month: date, cells: [] })
    const cells = months[months.length - 1]!.cells
    const status = marked.get(date)
    if (date === today) cells.push('today')
    else if (status) cells.push(status === 'late' ? 'late' : status === 'present' ? 'present' : 'absent')
    else if (!school.has(at(date).getUTCDay())) cells.push('off')
    else cells.push(date > today ? 'ahead' : 'none')
  }
  return months
}
