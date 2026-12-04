/**
 * Bill students: who a Who field bills, which period labels a pick makes,
 * how each month and term of the billing calendar reads, the due-date
 * presets, and the extra copies of a fee a student already carries.
 */
import { bsToGregorian } from '@aibrains/shared-types'
import { addIsoDays } from '@edforge/date-utils'
import { monthKey, monthOf, nextMonth, sameMonth, type CalendarKind, type CalendarMonth } from './calendar'
import { canCancelFromList } from './invoices'
import { billedForAll, invoiceLabel, normalisePeriodKey, type BillingPeriod, type InvoiceForPeriods } from './periods'

// ── Who ─────────────────────────────────────────────────────────────────────

export type WhoToken =
  | { kind: 'student'; studentId: string; name: string; grade?: string; studentNumber?: string }
  | { kind: 'family'; familyId: string; name: string }
  | { kind: 'grade'; grade: string; count: number }

export interface WhoStudent {
  studentId: string
  name: string
  grade?: string
}

export interface ResolvedWho {
  /** Exactly one student and no grade: the one-child page. */
  one: WhoStudent | null
  /** Students counted once each, however many tokens reach them. */
  count: number
  /** Students per grade, for the summary line and per-grade totals. */
  byGrade: Map<string, number>
  /** What a bulk run bills: whole grades when only grades are picked, otherwise the students. */
  target: { kind: 'grades'; gradeLevels: string[] } | { kind: 'students'; studentIds: string[] } | null
  /** Every student id that is known; for grades only, empty until the roster loads. */
  studentIds: string[]
  /** The students behind `studentIds`, with their grade when known. */
  students: WhoStudent[]
  /** Some family's members or a grade's roster is still loading. */
  pending: boolean
}

export function tokenKey(t: WhoToken): string {
  return t.kind === 'student' ? `s:${t.studentId}` : t.kind === 'family' ? `f:${t.familyId}` : `g:${t.grade}`
}

/**
 * Who the tokens bill. A student inside a picked grade, or in two picked
 * families, counts once. Grades alone bill whole grades (the server counts
 * them); any mix needs the roster to know who is in the grade.
 */
export function resolveWho(
  tokens: readonly WhoToken[],
  members: ReadonlyMap<string, readonly WhoStudent[] | undefined>,
  roster: readonly WhoStudent[] | undefined,
): ResolvedWho {
  const grades = tokens.filter((t): t is Extract<WhoToken, { kind: 'grade' }> => t.kind === 'grade')
  const others = tokens.filter((t) => t.kind !== 'grade')
  const gradeSet = new Set(grades.map((g) => g.grade))
  const empty = { one: null, count: 0, byGrade: new Map<string, number>(), target: null, studentIds: [], students: [], pending: false }
  if (tokens.length === 0) return empty

  if (others.length === 0) {
    const byGrade = new Map(grades.map((g) => [g.grade, g.count]))
    const inGrades = roster ? roster.filter((s) => s.grade && gradeSet.has(s.grade)) : []
    return { one: null, count: grades.reduce((n, g) => n + g.count, 0), byGrade, target: { kind: 'grades', gradeLevels: [...gradeSet] }, studentIds: inGrades.map((s) => s.studentId), students: inGrades, pending: false }
  }

  let pending = false
  const people = new Map<string, WhoStudent>()
  const gradeOf = new Map((roster ?? []).map((s) => [s.studentId, s.grade]))
  for (const t of others) {
    if (t.kind === 'student') people.set(t.studentId, { studentId: t.studentId, name: t.name, grade: t.grade ?? gradeOf.get(t.studentId) })
    else if (t.kind === 'family') {
      const list = members.get(t.familyId)
      if (!list) pending = true
      for (const m of list ?? []) if (!people.has(m.studentId)) people.set(m.studentId, { ...m, grade: m.grade ?? gradeOf.get(m.studentId) })
    }
  }
  if (grades.length > 0) {
    if (!roster) pending = true
    for (const s of roster ?? []) if (s.grade && gradeSet.has(s.grade)) people.set(s.studentId, s)
  }
  const list = [...people.values()]
  const byGrade = new Map<string, number>()
  for (const s of list) byGrade.set(s.grade ?? '', (byGrade.get(s.grade ?? '') ?? 0) + 1)
  const only = list.length === 1 && grades.length === 0 && !pending ? list[0]! : null
  return {
    one: only,
    count: list.length,
    byGrade,
    target: list.length > 0 ? { kind: 'students', studentIds: list.map((s) => s.studentId) } : null,
    studentIds: list.map((s) => s.studentId),
    students: list,
    pending,
  }
}

// ── Period ──────────────────────────────────────────────────────────────────

export interface TermBand {
  id: string
  name: string
  startDate: string
  endDate: string
}

export type PeriodPick = { kind: 'year' } | { kind: 'term'; termId: string } | { kind: 'months'; keys: string[] }

/** The invoice labels a pick makes: one per picked month, or one for the term or the year. */
export function periodsOf(pick: PeriodPick | null, months: readonly CalendarMonth[], terms: readonly TermBand[], yearName: string): BillingPeriod[] {
  if (!pick) return []
  if (pick.kind === 'year') return [{ kind: 'year', year: yearName }]
  if (pick.kind === 'term') {
    const term = terms.find((t) => t.id === pick.termId)
    return term ? [{ kind: 'term', termName: term.name, year: yearName }] : []
  }
  return months.filter((m) => pick.keys.includes(monthKey(m))).map((m) => ({ kind: 'month', month: m }))
}

export function labelsOf(periods: readonly BillingPeriod[], kind: CalendarKind): string[] {
  return periods.map((p) => invoiceLabel(p, kind))
}

export type SlotState = 'billed' | 'now' | 'later' | 'open'

/** Who a period is billed for: everyone in the selection, or for grades only, the grade's count. */
export interface BilledScope {
  studentIds: readonly string[]
  /** Whole grades without a roster: billed when that many students in them carry the label. */
  grades?: ReadonlyMap<string, number>
}

export function billedFor(label: string, scope: BilledScope, invoices: readonly (InvoiceForPeriods & { gradeLevel?: string | null })[]): boolean {
  if (scope.studentIds.length > 0) return billedForAll(label, scope.studentIds, invoices)
  if (!scope.grades || scope.grades.size === 0) return false
  const key = normalisePeriodKey(label)
  for (const [grade, count] of scope.grades) {
    const billed = new Set(invoices.filter((i) => i.gradeLevel === grade && i.status !== 'cancelled' && normalisePeriodKey(i.billingPeriod ?? '') === key).map((i) => i.studentId))
    if (count === 0 || billed.size < count) return false
  }
  return true
}

export function monthState(m: CalendarMonth, today: CalendarMonth, billed: boolean): SlotState {
  if (billed) return 'billed'
  if (sameMonth(m, today)) return 'now'
  return monthKey(m) > monthKey(today) ? 'later' : 'open'
}

export function termState(term: TermBand, schoolToday: string, billed: boolean): SlotState {
  if (billed) return 'billed'
  if (term.startDate <= schoolToday && schoolToday <= term.endDate) return 'now'
  return term.startDate > schoolToday ? 'later' : 'open'
}

/** The pick a page opens on: the term the school is in, else this month. */
export function defaultPick(terms: readonly TermBand[], schoolToday: string, kind: CalendarKind): PeriodPick {
  const term = terms.find((t) => t.startDate <= schoolToday && schoolToday <= t.endDate)
  return term ? { kind: 'term', termId: term.id } : { kind: 'months', keys: [monthKey(monthOf(schoolToday, kind))] }
}

/** The months a term covers, by its first and last day. */
export function termMonths(term: TermBand, months: readonly CalendarMonth[], kind: CalendarKind): string[] {
  const from = monthKey(monthOf(term.startDate, kind))
  const to = monthKey(monthOf(term.endDate, kind))
  return months.map(monthKey).filter((k) => k >= from && k <= to)
}

// ── Due date ────────────────────────────────────────────────────────────────

export function monthFirstDay(m: CalendarMonth, kind: CalendarKind): string {
  if (kind === 'bs') return bsToGregorian(m.year, m.month, 1)
  return `${m.year}-${String(m.month).padStart(2, '0')}-01`
}

export function monthLastDay(m: CalendarMonth, kind: CalendarKind): string {
  return addIsoDays(monthFirstDay(nextMonth(m), kind), -1)
}

export type DuePreset = 'in15' | 'in30' | 'monthEnd'

/** The month "month end" means: the first month billed when it is later than today's (#752 FIN-12), else today's. */
export function dueMonthOf(schoolToday: string, kind: CalendarKind, periods: readonly BillingPeriod[] = []): CalendarMonth {
  const today = monthOf(schoolToday, kind)
  const first = periods[0]?.kind === 'month' ? periods[0].month : undefined
  return first && first.year * 12 + first.month > today.year * 12 + today.month ? first : today
}

export function dueDateOf(preset: DuePreset, schoolToday: string, kind: CalendarKind, periods: readonly BillingPeriod[] = []): string {
  if (preset === 'in15') return addIsoDays(schoolToday, 15)
  if (preset === 'in30') return addIsoDays(schoolToday, 30)
  return monthLastDay(dueMonthOf(schoolToday, kind, periods), kind)
}

// ── Extra copies of a fee ───────────────────────────────────────────────────

export interface InvoiceForCopies {
  id: string
  invoiceNumber: string
  studentId: string
  status: string
  billingPeriod?: string | null
  issuedDate?: string | null
  createdAt?: string
  amountPaid: number
  grandTotal: number
  lineItems?: readonly { feeStructureId: string; description?: string; amount?: number; total?: number }[]
}

export interface RepeatedFee {
  feeStructureId: string
  name: string
  /** The copy kept: the oldest one with a payment, else the oldest. */
  keep: InvoiceForCopies
  /** The others, oldest first. */
  extras: InvoiceForCopies[]
  /** The extras' amount for this fee. */
  extraAmount: number
  /** Extras that hold a payment can't be cancelled; the person reviews them on the account. */
  paidExtras: number
}

/**
 * A fee a student carries on more than one live invoice where it should be
 * once: a once-a-year or once-ever fee on any two, or any fee twice in the
 * same billing period. The copy kept is the oldest one paid, so the family's
 * money stays where it is; with nothing paid, the oldest.
 */
export function repeatedFees(invoices: readonly InvoiceForCopies[], onceFees: ReadonlySet<string>): RepeatedFee[] {
  const live = invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'written_off')
  const groups = new Map<string, { fee: string; name: string; list: InvoiceForCopies[]; amount: Map<string, number> }>()
  for (const inv of live) {
    for (const line of inv.lineItems ?? []) {
      if (!line.feeStructureId) continue
      const key = onceFees.has(line.feeStructureId) ? line.feeStructureId : `${line.feeStructureId}|${normalisePeriodKey(inv.billingPeriod ?? '')}`
      const g = groups.get(key) ?? { fee: line.feeStructureId, name: line.description ?? '', list: [] as InvoiceForCopies[], amount: new Map<string, number>() }
      if (!g.list.includes(inv)) g.list.push(inv)
      g.amount.set(inv.id, (g.amount.get(inv.id) ?? 0) + Number(line.total ?? line.amount ?? 0))
      groups.set(key, g)
    }
  }
  const at = (i: InvoiceForCopies) => i.issuedDate ?? i.createdAt ?? ''
  const out: RepeatedFee[] = []
  for (const g of groups.values()) {
    if (g.list.length < 2) continue
    const sorted = [...g.list].sort((a, b) => (at(a) === at(b) ? a.invoiceNumber.localeCompare(b.invoiceNumber) : at(a) < at(b) ? -1 : 1))
    const keep = sorted.find((i) => i.amountPaid > 0) ?? sorted[0]!
    const extras = sorted.filter((i) => i !== keep)
    out.push({
      feeStructureId: g.fee,
      name: g.name,
      keep,
      extras,
      extraAmount: extras.reduce((n, i) => n + (g.amount.get(i.id) ?? 0), 0),
      paidExtras: extras.filter((i) => i.amountPaid > 0).length,
    })
  }
  return out.sort((a, b) => b.extraAmount - a.extraAmount)
}

/** Why an extra copy stays: it holds a payment, it also bills a fee that is not a repeat, or it is overdue and needs an approver. */
export type CopyHold = 'paid' | 'otherFees' | 'approver'

export interface CopyVerdict {
  /** Absent when the copy can be cancelled. */
  hold?: CopyHold
  /** Fees on the copy that are not repeats: a cancel would take them away too. */
  otherFees: string[]
}

/**
 * What can happen to each extra copy among one student's repeats, by invoice
 * id. A copy is cancelled only when that loses nothing: nothing is paid on
 * it, a list cancel may end it, and every fee on it is a repeat. An overdue
 * copy needs a concession approver, as the server asks.
 */
export function copyVerdicts(repeats: readonly RepeatedFee[], approver: boolean): Map<string, CopyVerdict> {
  const extras = new Map<string, { invoice: InvoiceForCopies; fees: Set<string> }>()
  for (const r of repeats) {
    for (const inv of r.extras) {
      const hit = extras.get(inv.id) ?? { invoice: inv, fees: new Set<string>() }
      hit.fees.add(r.feeStructureId)
      extras.set(inv.id, hit)
    }
  }
  const out = new Map<string, CopyVerdict>()
  for (const [id, { invoice, fees }] of extras) {
    const otherFees = [...new Set((invoice.lineItems ?? []).filter((l) => !l.feeStructureId || !fees.has(l.feeStructureId)).map((l) => l.description ?? ''))]
    const hold: CopyHold | undefined = !canCancelFromList(invoice)
      ? 'paid'
      : otherFees.length > 0
        ? 'otherFees'
        : invoice.status === 'overdue' && !approver
          ? 'approver'
          : undefined
    out.set(id, { hold, otherFees })
  }
  return out
}

/** The student's draft already carrying this label, if any. */
export function draftFor<T extends { status: string; studentId: string; billingPeriod?: string | null }>(invoices: readonly T[], studentId: string, label: string): T | undefined {
  const key = normalisePeriodKey(label)
  return invoices.find((i) => i.studentId === studentId && i.status === 'draft' && normalisePeriodKey(i.billingPeriod ?? '') === key)
}
