/**
 * The counter's money rule (design 2.0 counter, take-payment): an amount someone
 * typed is never changed, not by ticking a bill, switching how it is paid, or
 * rounding cents. Less than the ticked bills is a part payment and says what
 * stays owed. More is named, and Take stays off until the cashier says where
 * the extra goes. The receipt always adds up to the amount received.
 *
 * Figures shown here are what the page will send; balances come from the
 * server and are read again before Take (matrix: check again before it goes).
 */
import { extraMoneyChoices, type ExtraMoneyChoice, type FinancePersona } from './rights'

export type CounterMethod = 'cash' | 'check' | 'card' | 'apple-pay' | 'bank-transfer'

export interface CounterBill {
  id: string
  /** What is left on the bill, from the server. */
  owed: number
  dueDate: string
  studentId: string
  /** The parent who pays this bill. */
  payerId: string
}

const cents = (v: number) => Math.round(v * 100) / 100

/** Reads "$4,500.50" style text. Anything else is not an amount and stays as typed. */
export function readAmount(text: string): number | null {
  const v = text.replace(/[$,\s]/g, '')
  return /^\d+(\.\d{1,2})?$/.test(v) ? Number(v) : null
}

/**
 * The bills offered once a student is chosen: the student's own, oldest first
 * and ticked; a brother's or sister's only when the same parent pays for both,
 * and never ticked. Another family's bill is never offered.
 */
export function offeredBills(bills: readonly CounterBill[], studentId: string): { bill: CounterBill; ticked: boolean; sibling: boolean }[] {
  const own = bills.filter((b) => b.studentId === studentId && b.owed > 0)
  const payers = new Set(own.map((b) => b.payerId))
  const sib = bills.filter((b) => b.studentId !== studentId && b.owed > 0 && payers.has(b.payerId))
  const byDue = (a: CounterBill, b: CounterBill) => (a.dueDate === b.dueDate ? a.id.localeCompare(b.id) : a.dueDate < b.dueDate ? -1 : 1)
  return [
    ...[...own].sort(byDue).map((bill) => ({ bill, ticked: true, sibling: false })),
    ...[...sib].sort(byDue).map((bill) => ({ bill, ticked: false, sibling: true })),
  ]
}

export interface CounterInput {
  /** Sum of the ticked bills' `owed`. */
  ticked: number
  /** What the cashier typed for the amount received; null while untouched (it fills itself). */
  amountText: string | null
  method: CounterMethod
  /**
   * Cash handed over, typed; null while untouched (it equals the amount
   * received). Ignored while there is money over the bills. On the phone the
   * page clears it when the amount is edited, as the prototype does.
   */
  givenText: string | null
  /** Where money over the ticked bills goes; null until chosen. */
  placed: ExtraMoneyChoice | null
}

type CounterHold = 'enter-amount' | 'place-extra' | 'enter-cash-given' | 'cash-short'

export interface CounterSums {
  /** The amount received: typed, or the ticked total while untouched. Never changed by the page. */
  received: number
  /** Still owed on the ticked bills after this payment. */
  left: number
  /** More than the ticked bills. */
  extra: number
  /** Cash to hand back: over the amount received, plus the extra when it goes back as change. */
  giveBack: number
  /** Short of the amount received, for cash. */
  cashShort: number
  /** The payment sent and shown on Take: the bills alone when the extra goes back as change. */
  taken: number
  /** Why Take is off; null when Take is on. */
  hold: CounterHold | null
  /** The receipt's lines after the bills: the extra on its own line, unless it went back as change. */
  extraLine: { amount: number; placed: ExtraMoneyChoice | null } | null
  /** What this payment would add to the drawer's cash, as the frame previews it. Only cash changes the cash in the drawer. */
  drawerCash: number
}

export function counterSums(input: CounterInput): CounterSums {
  const ticked = cents(Math.max(0, input.ticked))
  const typed = input.amountText == null ? null : readAmount(input.amountText)
  const badAmount = input.amountText != null && typed == null
  const received = badAmount ? 0 : typed ?? ticked
  const extra = cents(Math.max(0, received - ticked))
  const left = cents(Math.max(0, ticked - received))
  const cash = input.method === 'cash'
  const placed = extra > 0 ? input.placed : null
  // With money over the bills, the prototype hides Cash given: the extra's own choice decides what goes back.
  const given = input.givenText == null || extra > 0 ? received : readAmount(input.givenText)
  const badGiven = cash && input.givenText != null && given == null
  const cashShort = cash && given != null && !badGiven ? cents(Math.max(0, received - given)) : 0
  const changeOver = cash && given != null && !badGiven ? cents(Math.max(0, given - received)) : 0
  const giveBack = cents(changeOver + (placed === 'change' ? extra : 0))
  const taken = placed === 'change' ? ticked : received

  let hold: CounterHold | null = null
  if (badAmount || received <= 0) hold = 'enter-amount'
  else if (extra > 0 && placed == null) hold = 'place-extra'
  else if (badGiven) hold = 'enter-cash-given'
  else if (cashShort > 0) hold = 'cash-short'

  return {
    received,
    left,
    extra,
    giveBack,
    cashShort,
    taken,
    hold,
    extraLine: extra > 0 && placed !== 'change' ? { amount: extra, placed } : null,
    drawerCash: cash ? taken : 0,
  }
}

export type CounterEvent =
  | { kind: 'bills'; ticked: number }
  | { kind: 'amount'; text: string; phone: boolean }
  | { kind: 'method'; method: CounterMethod }
  | { kind: 'given'; text: string }
  | { kind: 'place'; placed: ExtraMoneyChoice }

/**
 * How the form moves, as the prototype's handlers do. Ticking or unticking a
 * bill, or editing the amount, asks again where the extra goes; a new way of
 * paying keeps credit and asks again for change or a refund, which depend on
 * it. Editing the amount on the phone also clears the cash given. Nothing here
 * ever rewrites what someone typed.
 */
export function counterEvent(input: CounterInput, event: CounterEvent): CounterInput {
  switch (event.kind) {
    case 'bills':
      return { ...input, ticked: event.ticked, placed: null }
    case 'amount':
      return { ...input, amountText: event.text, placed: null, givenText: event.phone ? null : input.givenText }
    case 'method':
      return { ...input, method: event.method, placed: input.placed === 'credit' ? 'credit' : null }
    case 'given':
      return { ...input, givenText: event.text }
    case 'place':
      return { ...input, placed: event.placed }
  }
}

/**
 * Where the extra can go for this payment. Change needs bills to pay: with
 * nothing ticked there is no receipt for the bills to give change against.
 */
export function extraChoicesFor(
  personas: readonly FinancePersona[],
  method: CounterMethod,
  ticked: number,
  approvalsLive?: boolean,
): ExtraMoneyChoice[] {
  const choices = extraMoneyChoices(personas, method === 'cash', approvalsLive)
  return ticked > 0 ? choices : choices.filter((c) => c !== 'change')
}
