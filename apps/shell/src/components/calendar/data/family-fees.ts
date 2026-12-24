/**
 * What a family owes, one item a bill. The server answers a parent with their
 * own children's invoices only. A late bill is about today, whatever day it
 * was due.
 */
import type { Invoice } from '@edforge/types'
import { formatCurrency } from '@edforge/types/format-currency'
import { hasFraction } from '@edforge/types/use-currency'
import { readApiError } from '@edforge/api-client'
import type { CalendarItem } from '@edforge/ui'
import { apiGet } from '../../../lib/api'

type Bill = Pick<Invoice, 'id' | 'invoiceNumber' | 'studentName' | 'dueDate' | 'amountDue' | 'currency' | 'billingPeriod'> & { lineItems?: readonly Pick<Invoice['lineItems'][number], 'description'>[] }

interface BillPage {
  items: Bill[]
  hasMore: boolean
  lastEvaluatedKey?: string
  partial?: boolean
}

const PAGE = 100
const PAGES = 5

/** Null when only part of what is owed could be read; undefined when this person may not see bills. */
export async function openBills(schoolId: string, signal?: AbortSignal): Promise<Bill[] | null | undefined> {
  const bills: Bill[] = []
  let cursor: string | undefined
  try {
    for (let page = 0; page < PAGES; page++) {
      const read = await apiGet<BillPage>(`/finance/schools/${schoolId}/invoices`, { status: 'issued,partially_paid,overdue', limit: PAGE, ...(cursor && { cursor }) }, { signal })
      if (read.partial) return null
      bills.push(...read.items)
      if (!read.hasMore) return bills
      if (!read.lastEvaluatedKey) return null
      cursor = read.lastEvaluatedKey
    }
    return null
  } catch (error) {
    if (readApiError(error).status === 403) return undefined
    throw error
  }
}

const DAY = 24 * 60 * 60 * 1000
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** "January tuition": the one thing billed, with its period when that is written in words. */
function billed({ lineItems = [], billingPeriod = '' }: Bill): string {
  const line = lineItems.length === 1 ? lineItems[0]!.description.trim() : ''
  const what = line ? small(line) : 'bill'
  const period = /\p{L}/u.test(billingPeriod) ? billingPeriod.replace(/\b\d{4}\b/g, '').trim() : ''
  return period && !what.includes(period.toLowerCase()) ? `${period} ${what}` : what
}

export function billItems(bills: readonly Bill[], today: string): CalendarItem[] {
  return bills
    .filter((bill) => bill.amountDue > 0)
    .map((bill): CalendarItem => {
      const child = bill.studentName.trim().split(/\s+/)[0]!
      const due = bill.dueDate.slice(0, 10)
      const late = Math.round((Date.parse(today) - Date.parse(due)) / DAY)
      const amount = formatCurrency(bill.amountDue, bill.currency, { decimals: hasFraction(bill.amountDue) ? 2 : 0 })
      const about = { id: `bill:${bill.id}`, kind: 'fees', who: bill.invoiceNumber, whose: child }
      const title = `${child}’s ${billed(bill)}`
      return late > 0
        ? { ...about, title: `${title} is ${late} ${late === 1 ? 'day' : 'days'} late`, short: `${child}: ${amount} late`, start: today, status: { word: amount, tone: 'warning' } }
        : { ...about, title: `${title} is due`, short: `${child}: ${amount} due`, start: due, dayWord: 'Due', status: { word: amount } }
    })
}
