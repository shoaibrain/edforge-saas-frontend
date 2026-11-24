/**
 * The Finance Overview's own rules: what falls due in the next weeks, the day
 * at the counter, and what families have paid ahead. Every other Overview
 * figure is the one Invoices, Payments or Student accounts already computes
 * (`figuresByMonth`, `totalsByMonth`, `buildAccountsView`), so the pages agree.
 */
import { roundMoney } from '../../utils/amount'
import { isoDateInTimeZone } from '@edforge/date-utils'
import { daysPastDue } from './invoices'
import { drawerOn, isReceived, paymentDay, paymentMethod, type Drawer, type PaymentFigures, type PaymentMethod } from './payments'

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])

export interface OpenForDue {
  id: string
  studentId?: string | null
  dueDate: string
  amountDue: number
  status: string
}

export interface DueDay {
  dueDate: string
  /** Days from the school's today; 0 = due today. */
  inDays: number
  amount: number
  invoices: number
  students: number
}

/** Open money by due date, from today to `days` ahead, earliest first. Late money is not "coming". */
export function comingDue(invoices: readonly OpenForDue[], today: string, days = 35): DueDay[] {
  const byDay = new Map<string, { amount: number; invoices: number; students: Set<string> }>()
  for (const inv of invoices) {
    if (!OPEN.has(inv.status) || !(inv.amountDue > 0) || !inv.dueDate) continue
    const inDays = -daysPastDue(inv.dueDate, today)
    if (inDays < 0 || inDays > days) continue
    const key = inv.dueDate.slice(0, 10)
    const hit = byDay.get(key) ?? { amount: 0, invoices: 0, students: new Set<string>() }
    hit.amount += inv.amountDue
    hit.invoices += 1
    if (inv.studentId) hit.students.add(inv.studentId)
    byDay.set(key, hit)
  }
  return [...byDay]
    .map(([dueDate, v]) => ({ dueDate, inDays: -daysPastDue(dueDate, today), amount: roundMoney(v.amount), invoices: v.invoices, students: v.students.size }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

export interface CounterPerson {
  /** The user who took the money; "online" for gateway payments. */
  by: string
  received: number
  refunded: number
  count: number
}

export interface CounterDay {
  received: number
  refunded: number
  /** Received minus refunded. */
  net: number
  payments: number
  refunds: number
  byMethod: Record<PaymentMethod, number>
  cheques: number
  people: CounterPerson[]
  drawer: Drawer
}

export interface CounterPayment extends PaymentFigures {
  paidBy?: string | null
}

/**
 * One school day at the counter: money received that day by method and by
 * who took it, and refunds completed that day (taken off whoever took the
 * payment). The cash drawer is the Payments page's own.
 */
export function counterDay(payments: readonly CounterPayment[], day: string, timeZone: string | undefined): CounterDay {
  const byMethod: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  const people = new Map<string, CounterPerson>()
  const person = (p: CounterPayment) => {
    const by = paymentMethod(p.gateway) === 'online' ? 'online' : p.paidBy || 'unknown'
    let hit = people.get(by)
    if (!hit) {
      hit = { by, received: 0, refunded: 0, count: 0 }
      people.set(by, hit)
    }
    return hit
  }
  let received = 0
  let refunded = 0
  let count = 0
  let refunds = 0
  let cheques = 0
  for (const p of payments) {
    if (isReceived(p) && paymentDay(p, timeZone) === day) {
      const method = paymentMethod(p.gateway)
      byMethod[method] += p.amount
      received += p.amount
      count += 1
      if (method === 'cheque') cheques += 1
      const who = person(p)
      who.received += p.amount
      who.count += 1
    }
    for (const r of p.refunds ?? []) {
      if (r.status !== 'completed') continue
      if (isoDateInTimeZone(timeZone, new Date(r.refundedAt ?? r.createdAt)) !== day) continue
      refunded += r.amount
      refunds += 1
      person(p).refunded += r.amount
    }
  }
  for (const k of Object.keys(byMethod) as PaymentMethod[]) byMethod[k] = roundMoney(byMethod[k])
  return {
    received: roundMoney(received),
    refunded: roundMoney(refunded),
    net: roundMoney(received - refunded),
    payments: count,
    refunds,
    byMethod,
    cheques,
    people: [...people.values()]
      .map((x) => ({ ...x, received: roundMoney(x.received), refunded: roundMoney(x.refunded) }))
      .sort((a, b) => b.received - b.refunded - (a.received - a.refunded)),
    drawer: drawerOn(day, payments, timeZone),
  }
}

/** Families whose account is in credit: what they paid beyond what they owe. */
export function paidAhead(accounts: readonly { balance: number }[]): { amount: number; accounts: number } {
  const ahead = accounts.filter((a) => a.balance < 0)
  return { amount: roundMoney(ahead.reduce((n, a) => n - a.balance, 0)), accounts: ahead.length }
}

/** The grades with the most late money, most first; grades with nothing late are left out. */
export function lateByGrade<G extends { grade: string; owed: number; late: number }>(byGrade: readonly G[], top = 5): { rows: G[]; more: number } {
  const late = byGrade.filter((g) => g.late > 0).sort((a, b) => b.late - a.late)
  return { rows: late.slice(0, top), more: Math.max(0, late.length - top) }
}
