/**
 * An accountant's Today (design: shell/today/today.html, persona accountant):
 * what was taken today, what is left in the drawer, and the receipts that
 * haven't gone out. Pure: it returns values, the page puts them in words.
 */

export interface PaymentFacts {
  id: string
  amount: number
  gateway?: string
  status: string
  paidAt: string | null
  createdAt?: string
  studentName?: string
}

export type Method = 'cash' | 'card' | 'online' | 'cheque' | 'bank'

const METHODS: Readonly<Record<string, Method>> = { cash: 'cash', cheque: 'cheque', bank_transfer: 'bank', stripe: 'card' }

export const methodOf = (gateway: string | undefined): Method => METHODS[gateway ?? ''] ?? 'online'

const TAKEN = new Set(['completed', 'partially_refunded'])

/** A payment saved with only its day has no clock time to show. */
export const hasTime = (stamp: string | null | undefined): stamp is string => !!stamp?.includes('T')

/** A payment saved with only its day (a counter payment) is placed by when it was recorded. */
const takenAt = (p: Pick<PaymentFacts, 'paidAt' | 'createdAt'>) => Date.parse(hasTime(p.paidAt) ? p.paidAt : (p.createdAt ?? p.paidAt ?? ''))

export const newestFirst = (a: Pick<PaymentFacts, 'paidAt' | 'createdAt'>, b: Pick<PaymentFacts, 'paidAt' | 'createdAt'>) => takenAt(b) - takenAt(a)

/** The money taken on `today`, newest first. `dayOf` turns a stamp into the school's date. */
export function takenToday(payments: readonly PaymentFacts[], today: string, dayOf: (iso: string) => string): PaymentFacts[] {
  return payments
    .filter((p) => TAKEN.has(p.status) && !!p.paidAt && dayOf(p.paidAt) === today)
    .sort(newestFirst)
}

export interface Drawer {
  /** How many payments each way, only the ways used. */
  by: { method: Method; count: number }[]
  /** When the first of them was taken. */
  since?: string
}

const ORDER: readonly Method[] = ['cash', 'card', 'online', 'cheque', 'bank']

export function drawerOf(taken: readonly PaymentFacts[]): Drawer {
  return {
    by: ORDER.map((method) => ({ method, count: taken.filter((p) => methodOf(p.gateway) === method).length })).filter((b) => b.count > 0),
    since: taken.reduce<string | undefined>((first, p) => (hasTime(p.paidAt) && (!first || p.paidAt < first) ? p.paidAt : first), undefined),
  }
}

export interface Unsent {
  ids: string[]
  /** Who paid, newest first, without the class after the name. */
  names: string[]
  total: number
}

interface Delivery {
  id: string
  state: string
  deliveryKnown?: boolean
}

/**
 * The payments whose receipt was never sent. One messaging can't answer for is
 * left out: it may have gone.
 */
export function unsentOf(taken: readonly PaymentFacts[], delivery: readonly Delivery[]): Unsent | null {
  const never = new Set(delivery.filter((d) => d.state === 'not_sent' && d.deliveryKnown !== false).map((d) => d.id))
  const rows = taken.filter((p) => never.has(p.id))
  if (!rows.length) return null
  return {
    ids: rows.map((p) => p.id),
    names: rows.flatMap((p) => (p.studentName ? [p.studentName.split(',')[0]] : [])),
    total: rows.reduce((sum, p) => sum + p.amount, 0),
  }
}

type NeedPart = 'receipts' | 'late' | 'refunds'
export type NeedCheck = 'done' | 'waiting' | 'failed'

/** Nothing needs anyone only once every part has answered. */
export function needsOf(checks: Readonly<Record<NeedPart, NeedCheck>>) {
  const parts = Object.keys(checks) as NeedPart[]
  return { failed: parts.filter((p) => checks[p] === 'failed'), clear: parts.every((p) => checks[p] === 'done') }
}
