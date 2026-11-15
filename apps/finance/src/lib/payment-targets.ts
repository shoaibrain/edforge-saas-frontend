/**
 * Who a payment was for and what it paid, from the server's `targets`. A
 * payment without usable `targets` (an older API) falls back to the
 * `studentName` / `invoiceNumber` it carried before.
 */

import { readPaymentTargets, type Payment, type PaymentTarget } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDateDual } from '../utils/format-date'

type Translate = (key: string, options?: Record<string, unknown>) => string

type PaymentLike = Pick<Payment, 'studentName' | 'invoiceNumber'> & { targets?: unknown }

export interface PaymentStudents {
  /** The one student's name, or "N students". Null when nothing names anyone. */
  label: string | null
  /** Every named student, once each. */
  names: string[]
  multiple: boolean
  /** The one student's id, when the targets name exactly one student by id. */
  studentId: string | null
}

function namedStudents(targets: PaymentTarget[]): string[] {
  const byStudent = new Map<string, string>()
  for (const target of targets) {
    const key = target.studentId || target.studentName
    if (!key) continue
    if (!byStudent.get(key)) byStudent.set(key, target.studentName)
  }
  return [...byStudent.values()]
}

export function paymentStudents(payment: PaymentLike, t: Translate): PaymentStudents {
  const fallback = payment.studentName?.trim() || null
  const targets = readPaymentTargets(payment)
  if (!targets) return { label: fallback, names: fallback ? [fallback] : [], multiple: false, studentId: null }
  const keys = new Set(targets.map((target) => target.studentId || target.studentName).filter(Boolean))
  const names = namedStudents(targets).filter(Boolean)
  if (keys.size > 1) {
    return { label: t('paymentTargets.students', { count: keys.size }), names, multiple: true, studentId: null }
  }
  const name = names[0] ?? fallback
  const [key] = keys
  const studentId = keys.size === 1 && targets.some((target) => target.studentId === key) ? (key as string) : null
  return { label: name, names: name ? [name] : [], multiple: false, studentId }
}

/** One line naming everyone a payment was for (names, not a count). */
export function paymentStudentLine(payment: PaymentLike, t: Translate): string | null {
  const students = paymentStudents(payment, t)
  return students.multiple ? students.names.join(', ') || students.label : students.label
}

/**
 * The Invoice # label: the invoice number, "N invoices", "Previous balance"
 * (with its as-of day when it is the only target), or both joined by " + ".
 */
export function paymentTargetLabel(
  payment: PaymentLike,
  t: Translate,
  settings: ResolvedSettings,
): string | null {
  const targets = readPaymentTargets(payment)
  if (!targets) return payment.invoiceNumber || null
  const invoices = targets.filter((target) => target.kind === 'invoice')
  const previous = targets.filter((target) => target.kind === 'previous_balance')
  const invoicePart =
    invoices.length === 0
      ? null
      : invoices.length === 1 && invoices[0].invoiceNumber
        ? invoices[0].invoiceNumber
        : t('paymentTargets.invoices', { count: invoices.length })
  let previousPart: string | null = null
  if (previous.length > 1) {
    previousPart = t('paymentTargets.previousBalances', { count: previous.length })
  } else if (previous.length === 1) {
    const asOf = previous[0].asOf
    previousPart =
      asOf && !invoicePart
        ? t('paymentTargets.previousBalanceAsOf', { date: formatDateDual(asOf, settings) })
        : t('paymentTargets.previousBalance')
  }
  return [invoicePart, previousPart].filter(Boolean).join(' + ') || null
}

/** The single invoice a payment paid, when that is all it paid. */
export function paymentSoleInvoice(
  payment: PaymentLike & Pick<Payment, 'invoiceId'>,
): { id: string | null; number: string | null } | null {
  const targets = readPaymentTargets(payment)
  if (!targets) return { id: payment.invoiceId, number: payment.invoiceNumber ?? null }
  if (targets.length === 1 && targets[0].kind === 'invoice') {
    return { id: targets[0].invoiceId, number: targets[0].invoiceNumber || null }
  }
  return null
}

/** Everything the Payments search should match for a row. */
export function paymentSearchText(payment: PaymentLike, t: Translate, settings: ResolvedSettings): string {
  const targets = readPaymentTargets(payment) ?? []
  const students = paymentStudents(payment, t)
  return [
    students.label,
    ...students.names,
    payment.studentName,
    paymentTargetLabel(payment, t, settings),
    payment.invoiceNumber,
    ...targets.map((target) => (target.kind === 'invoice' ? target.invoiceNumber : null)),
  ]
    .filter((part): part is string => !!part)
    .join(' ')
}
