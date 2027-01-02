/**
 * The parts of the leader's Today beside the day: the eyebrow, the usual jobs,
 * the late-bills need and the counter this morning, in the approved words
 * (design 2.0.1 + Shell 23, admin and principal). Pure strings and places;
 * the page adds the glyphs. Anything not read is left off, never said as zero.
 */
import { formatSchoolDate } from '@edforge/date-utils'
import { schoolDayOf } from '@edforge/date-utils'
import { figureValue, type Figure } from '@edforge/api-client/hooks'
import type { Payment as SharedPayment } from '@aibrains/shared-types'
import type { Payment } from '@edforge/types'
import { newestFirst } from './accountant-today'
import { clock, plural } from './words'

/** Only the morning's eyebrow is drawn; after noon the lead goes without one (gap filed). */
export function leaderEyebrow(now: string): string | null {
  return Number(now.slice(0, 2)) < 12 ? 'This morning, so far' : null
}

export type JobGlyph = 'payment' | 'admit' | 'message' | 'cover' | 'event'

export interface LeaderJob {
  key: string
  label: string
  to: string
  glyph: JobGlyph
}

const JOB: Record<JobGlyph, Omit<LeaderJob, 'glyph'>> = {
  payment: { key: 'payment', label: 'Take a payment', to: 'counter' },
  admit: { key: 'admit', label: 'Admit a student', to: 'admit' },
  message: { key: 'message', label: 'Message parents', to: 'send-to-families/notice' },
  cover: { key: 'cover', label: 'Find a cover', to: 'timetable/cover' },
  event: { key: 'event', label: 'Add an event', to: 'calendar/day' },
}

/** The admin runs the office; the principal and vice principal run the day (no money job). */
export function leaderJobs(persona: 'admin' | 'principal' | 'vice-principal', { takesPayments }: { takesPayments: boolean }): LeaderJob[] {
  const glyphs: JobGlyph[] = persona === 'admin' ? [...(takesPayments ? (['payment'] as const) : []), 'admit', 'message'] : ['cover', 'message', 'event']
  return glyphs.map((g) => ({ ...JOB[g], glyph: g }))
}

export interface NeedWords {
  key: string
  title: string
  sub?: string
  subTone?: 'warning'
  action?: { label: string; to: string; params?: Readonly<Record<string, string>> }
}

/** "24 invoices are late · $143,280". Only when both the count and what is owed were read. */
/** `upTo`: the most days any of them is late, from the account ranked first by lateness. */
export function lateBillsNeed(count: Figure, amount: Figure, money: (n: number) => string, upTo?: number): NeedWords | null {
  const n = figureValue(count), owed = figureValue(amount)
  if (n === undefined || owed === undefined || n === 0) return null
  return {
    key: 'late-bills',
    title: n === 1 ? '1 invoice is late' : `${n.toLocaleString('en-US')} invoices are late`,
    sub: upTo && upTo > 0 ? `${money(owed)} · up to ${plural(upTo, 'day')} late` : money(owed),
    subTone: 'warning',
    action: { label: n === 1 ? 'See the late invoice' : `See ${n.toLocaleString('en-US')} late invoices`, to: 'accounts/by-bill#late' },
  }
}

export interface ExamToWrite {
  examName: string
  startDate: string
  papersNotWritten: number
  papersWithoutWriter?: number
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "4 exams aren’t written yet" for the soonest exam still to start with papers to write (edforge #2426). */
export function examsToWriteNeed(exams: readonly ExamToWrite[], today: string): NeedWords | null {
  const next = exams.filter((e) => e.startDate >= today && e.papersNotWritten > 0).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  if (!next) return null
  const n = next.papersNotWritten, w = next.papersWithoutWriter ?? 0
  const d = new Date(`${next.startDate}T00:00:00Z`)
  return {
    key: 'exams-to-write',
    title: n === 1 ? '1 exam isn’t written yet' : `${n} exams aren’t written yet`,
    sub: `${next.examName} ${/s$/.test(next.examName) ? 'begin' : 'begins'} ${WEEKDAY[d.getUTCDay()]}, ${formatSchoolDate(next.startDate, 'monthDay')}`,
    action: w > 0 ? { label: w === 1 ? 'Assign 1 teacher' : `Assign ${w} teachers`, to: 'exam' } : undefined,
  }
}

export interface CounterPayment {
  studentId?: string
  paymentId: string
  /** "Blake Bennett, 10 A" */
  who: string
  /** "Card", "Phone wallet" */
  method: string
  /** "HH:MM" at the school. */
  at: string
  amount: number
}

export interface CounterWords {
  title: string
  summary: string
  rows: Array<{ key: string; studentId?: string; title: string; sub: string; value: string; to: string; initials: string }>
  foot?: { text: string; label: string; to: string; aria: string }
}

const initials = (who: string) => who.split(',')[0].split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase()

/** The drawn title is a morning's; from noon, or with the school's clock unread, it says "today". */
export const counterTitle = (now: string | undefined) => (now && now < '12:00' ? 'The counter this morning' : 'The counter today')

/** "The counter this morning": the count and total so far, the latest two. */
export function counterWords(o: { count: number; total: number; asOf: string | undefined; latest: readonly CounterPayment[] }, money: (n: number) => string): CounterWords | null {
  if (o.count === 0) return null
  const latest = o.latest.slice(0, 2)
  return {
    title: counterTitle(o.asOf),
    summary: `${plural(o.count, 'payment')}, ${money(o.total)}${o.asOf ? `, as of ${clock(o.asOf)}` : ''}.`,
    rows: latest.map((p) => ({ key: p.paymentId, studentId: p.studentId, title: p.who, sub: [p.method, p.at && clock(p.at)].filter(Boolean).join(' · '), value: money(p.amount), to: 'receipt', initials: initials(p.who) })),
    foot: o.count > latest.length ? { text: `Latest ${latest.length} of ${o.count}`, label: 'See all', to: 'payments', aria: 'See all of today’s payments, in Finance' } : undefined,
  }
}

const METHOD: Record<string, string> = { cash: 'Cash', cheque: 'Check', bank_transfer: 'Bank', card: 'Card' }

/** A card payment says whether a card or a phone's wallet paid; without that only the counter's own card machine is named. */
const methodOf = (p: Payment & Pick<SharedPayment, 'paidWith'>) => (p.paidWith === 'phone_wallet' ? 'Phone wallet' : p.paidWith === 'card' ? 'Card' : METHOD[p.gateway ?? ''] ?? '')

/** "Grade 10 A" as a payer's row says it: "10 A". A class with no course is the one the student belongs to. */
export function classOf(sections: readonly { courseId?: string; sectionName?: string }[] | undefined) {
  return sections?.find((s) => !s.courseId)?.sectionName?.replace(/^Grade (?=\d)/, '').replace(/^Kindergarten/, 'K')
}

/** A voided, failed or waiting payment is not money at the counter. */
const TAKEN: ReadonlySet<string> = new Set(['completed', 'partially_refunded'])

/** How many payments the day's money came from: the summary's total also counts voided, failed and waiting ones. */
export const paymentsTaken = (day: { completed: { count: number }; partiallyRefunded: { count: number } }) => day.completed.count + day.partiallyRefunded.count

/**
 * The payment list comes ordered by status, then date, so one read of it shows old refunds and pending
 * payments before today's. Money taken is read status by status; the newest of each is first.
 */
export async function takenPayments(
  day: { completed: { count: number }; partiallyRefunded: { count: number } },
  read: (status: 'completed' | 'partially_refunded') => Promise<{ items: Payment[] }>,
): Promise<Payment[]> {
  // Only a status the day's summary counts is asked for, so most days need one read.
  const statuses = [...(day.completed.count ? ['completed' as const] : []), ...(day.partiallyRefunded.count ? ['partially_refunded' as const] : [])]
  return (await Promise.all(statuses.map(read))).flatMap((r) => r.items)
}

/** The latest two taken today, on the school's calendar: a time alone never stands for another day. */
export function latestAtCounter(payments: readonly Payment[] | undefined, today: string, timeZone: string | undefined, timeless = false): CounterPayment[] {
  const hhmm = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso))
  return [...(payments ?? [])]
    .sort(newestFirst)
    .flatMap((p) => (p.studentName && p.paidAt && TAKEN.has(p.status) && schoolDayOf(p.paidAt, timeZone) === today ? [{ paymentId: p.id, who: p.studentName, studentId: p.studentId ?? undefined, method: methodOf(p), at: timeless || !p.paidAt.includes('T') ? '' : hhmm(p.paidAt), amount: p.amount }] : []))
    .slice(0, 2)
}
