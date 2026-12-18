import type { Payment } from '@edforge/types'
import { billsOf } from './cheque-view'

/** How the Cheques page writes money, days and classes, built once by the page. */
export interface ChequeFormat {
  money: (amount: number) => string
  day: (isoDay: string) => string
  grade: (grade: string | undefined) => string
  num: (n: number) => string
  numberFormat: 'south_asian' | 'international'
  currency?: string
}

export function firstName(p: Pick<Payment, 'studentName'>, fallback: string): string {
  return p.studentName?.trim().split(/\s+/)[0] || fallback
}

export function billsText(p: Pick<Payment, 'invoiceNumber' | 'targets'>): string {
  return billsOf(p).join(', ')
}
