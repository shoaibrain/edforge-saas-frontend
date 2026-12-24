/**
 * A parent's Today (design: shell/today/today.html, persona parent): what each
 * child's card says, and what's coming up for them. Pure: it returns keys and
 * values, the page puts them in words.
 */

export interface GuardianFacts {
  contactRestricted?: boolean
  email?: string
  phone?: string
  alternatePhone?: string
  address?: unknown
}

/**
 * Whether the reader is a guardian the school marked "contact restricted" on
 * this student. A family read hides every other restricted guardian's contact
 * details and leaves the reader's own, so a restricted entry that still has
 * them is the reader's.
 */
export function readerRestricted(guardians: readonly GuardianFacts[] | undefined): boolean {
  return !!guardians?.some((g) => g.contactRestricted && !!(g.email || g.phone || g.alternatePhone || g.address))
}

export interface MarkRecord {
  date: string
  status: 'present' | 'absent' | 'late' | 'excused'
  checkInTime?: string
}

export type Mark =
  | { kind: 'atSchool' | 'late'; time?: string }
  | { kind: 'absent' | 'excused' | 'notMarked' }

/** Today's mark in words' terms. A day with no school says nothing. */
export function markOf(records: readonly MarkRecord[], today: string, schoolDay: boolean): Mark | null {
  const record = records.find((r) => r.date.slice(0, 10) === today)
  if (!record) return schoolDay ? { kind: 'notMarked' } : null
  if (record.status === 'present') return { kind: 'atSchool', time: record.checkInTime }
  if (record.status === 'late') return { kind: 'late', time: record.checkInTime }
  return { kind: record.status }
}

export interface OwedInvoice {
  status: string
  amountDue?: number
  dueDate: string
  billingPeriod?: string
  lineItems?: readonly { description?: string }[]
}

export interface Owed {
  amount: number
  /** The oldest bill's first line ("January tuition"), else its month. */
  what?: string
  dueDate: string
  daysLate: number
}

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])
const dayNumber = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86_400_000

/** What the family owes for one child, or null when nothing is open. */
export function owedOf(invoices: readonly OwedInvoice[], today: string): Owed | null {
  const open = invoices.filter((i) => OPEN.has(i.status) && (i.amountDue ?? 0) > 0)
  if (!open.length) return null
  const oldest = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  return {
    amount: open.reduce((sum, i) => sum + (i.amountDue ?? 0), 0),
    what: oldest.lineItems?.[0]?.description || oldest.billingPeriod,
    dueDate: oldest.dueDate.slice(0, 10),
    daysLate: Math.max(0, Math.round(dayNumber(today) - dayNumber(oldest.dueDate))),
  }
}

export interface FamilyDay {
  date: string
  events: readonly FamilyEvent[]
}

export interface FamilyEvent {
  eventType: string
  description?: string
  startTime?: string
  endTime?: string
  audience?: string
  gradeLevelScope?: readonly string[]
}

export interface DueSoon {
  count: number
  /** Set when they are all due on one day. */
  day?: string
}

/** Homework due in the seven days after today, or null when there is none. Dates are the school's. */
export function dueSoonOf(dueDates: readonly (string | undefined)[], today: string, timeZone?: string): DueSoon | null {
  const last = dayNumber(today) + 7
  const days = dueDates.flatMap((value) => {
    if (!value) return []
    const day = value.length === 10 ? value : new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(value))
    return day > today && dayNumber(day) <= last ? [day] : []
  })
  if (!days.length) return null
  return { count: days.length, ...(days.every((d) => d === days[0]) && { day: days[0] }) }
}

export interface Kid {
  studentId: string
  firstName: string
  gradeLevel?: string
}

const forGrade = (e: FamilyEvent, grade: string | undefined) => !e.gradeLevelScope?.length || (!!grade && e.gradeLevelScope.includes(grade))
const examFor = (e: FamilyEvent, grade: string | undefined) => e.eventType === 'exam_window' && forGrade(e, grade)

/** The days from `from` to `to`, both ends in. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let n = dayNumber(from); n <= dayNumber(to); n++) out.push(new Date(n * 86_400_000).toISOString().slice(0, 10))
  return out
}

/**
 * The child's next exam day in the week ahead, and whether a run of exams
 * starts there. `days` reaches back so a run already under way is not said to
 * begin again after a weekend or a day off.
 */
export function examDayOf(days: readonly FamilyDay[], grade: string | undefined, today: string, until: string): { date: string; begins: boolean } | null {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date))
  const has = (d: FamilyDay) => d.events.some((e) => examFor(e, grade))
  const next = sorted.find((d) => d.date >= today && d.date <= until && has(d))
  if (!next) return null
  const earlier = sorted.some((d) => d.date < next.date && dayNumber(next.date) - dayNumber(d.date) <= 4 && has(d))
  return { date: next.date, begins: !earlier }
}

export interface Booking {
  date: string
  /** Set once a time is booked for one of the children. */
  time?: string
  location?: string
}

export interface UpRow {
  key: string
  date: string
  time?: string
  kind: 'exams' | 'meeting' | 'event'
  /** The event's own words; an exam row is worded from the term. */
  title: string
  /** The children it is for, in the cards' order. */
  kids: Kid[]
  until?: string
  meeting?: Booking
  /** An exam row: whether the run of exams starts that day. */
  begins?: boolean
}

const MAX_ROWS = 3

/**
 * "Coming up" for these children: exams, parent meetings and events for their
 * grades in the seven days from today, earliest first. Events for the whole
 * school are left to the calendar.
 */
export function comingUpFor(o: {
  days: readonly FamilyDay[]
  kids: readonly Kid[]
  today: string
  now: string
  until: string
  meeting?: Booking
}): { rows: UpRow[]; inWeek: number } {
  const rows: UpRow[] = []
  let inWeek = 0
  const examsSaid = new Set<string>()
  for (const day of [...o.days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date < o.today || day.date > o.until) continue
    inWeek += day.events.length
    const events = [...day.events].sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''))
    for (const [i, e] of events.entries()) {
      if (day.date === o.today && e.startTime && e.startTime <= o.now) continue
      const scoped = !!e.gradeLevelScope?.length
      let kids = o.kids.filter((k) => forGrade(e, k.gradeLevel))
      if (!kids.length || (!scoped && e.eventType !== 'exam_window' && e.eventType !== 'conference_day')) continue
      const kind = e.eventType === 'exam_window' ? 'exams' : e.eventType === 'conference_day' ? 'meeting' : 'event'
      let begins: boolean | undefined
      if (kind === 'exams') {
        // One row per child for the exams ahead, on their first day.
        kids = kids.filter((k) => !examsSaid.has(k.studentId))
        const next = kids.length ? examDayOf(o.days, kids[0].gradeLevel, o.today, o.until) : null
        if (next?.date !== day.date) continue
        begins = next.begins
        kids.forEach((k) => examsSaid.add(k.studentId))
      }
      rows.push({
        key: `${day.date}-${i}`, date: day.date, time: e.startTime, kind, title: e.description ?? '', kids, until: e.endTime,
        ...(kind === 'meeting' && o.meeting?.date === day.date && { meeting: o.meeting }),
        ...(begins !== undefined && { begins }),
      })
    }
  }
  return { rows: rows.slice(0, MAX_ROWS), inWeek }
}
