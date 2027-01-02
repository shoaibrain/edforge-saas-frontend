/**
 * The filter groups of the Finance phone lists (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`).
 *
 * Links written before the data view (`method`, `late`, `flag=drafts`,
 * `chip`, `status`, `month`) open on the same rows: each maps to a chip, so
 * nothing narrows the list without one.
 *
 * What the API cannot answer yet is left out rather than faked: Accounts ›
 * Overdue (more than 30 days, under 30 days) needs an overdue age on each
 * account, which the account list does not send.
 */
import type { FilterGroup, FilterValue } from '@edforge/ui'
import type { Invoice } from '@edforge/types'
import { compareGrades } from '../components/billing/generate-invoice/selection'
import {
  daysPastDue,
  invoiceMonthKey,
  isLate,
  isWalletMethod,
  monthKey,
  paymentMethod,
  statusChip,
  type CalendarKind,
  type CalendarMonth,
  type InvoicesSearch,
  type PaymentMethod,
} from './finance'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/** A filter value's options, whether the group takes one or several. */
const picked = (value: FilterValue, id: string): string[] => [value[id] ?? []].flat()

const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'cash', bank_transfer: 'bank', cheque: 'cheque', online: 'online' }

/**
 * How a payment was made, in the phone's short words (Cash, Bank, Cheque,
 * Online). A wallet recorded at the counter (FIT-6) shows its own name
 * (eSewa, FonePay QR, …).
 */
export function phoneMethodLabel(t: T, gateway: string): string {
  const g = gateway.toLowerCase()
  if (isWalletMethod(g)) return t(`gateway.${g}`)
  if (g === 'card') return t('words.method.card')
  return t(`phoneLists.payments.${METHOD_LABEL[paymentMethod(gateway)]}`)
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

type InvoiceStatusOption = 'issued' | 'draft' | 'overdue' | 'over30' | 'paid' | 'written_off'

/** Days past due after which an invoice counts as "more than 30 days" late, as the server's aging buckets do (31 and up). */
const OVER_DAYS = 30

/**
 * Status (Issued, Draft, Overdue, Paid; Late more than 30 days and Written
 * off when some invoice is, or the link asks for it) · Month (the months with
 * invoices due, one at a time). "More than 30 days" is the overview's Needs
 * you row: an open invoice still owing, due more than 30 days before the
 * school's today. Cancelled invoices are on no list (`isListed`), so they have
 * no option.
 */
export function invoiceGroups(
  t: T,
  args: { invoices: readonly Invoice[]; months: readonly CalendarMonth[]; calendar: CalendarKind; today: string; monthLabel: (m: CalendarMonth) => string; value?: FilterValue },
): FilterGroup<Invoice>[] {
  const due = new Set(args.invoices.map((i) => invoiceMonthKey(i, 'due', args.calendar)))
  const statusMatch: Record<InvoiceStatusOption, (i: Invoice) => boolean> = {
    issued: (i) => statusChip(i.status) === 'open' && !isLate(i, args.today),
    draft: (i) => i.status === 'draft',
    overdue: (i) => isLate(i, args.today),
    over30: (i) => isLate(i, args.today) && daysPastDue(i.dueDate, args.today) > OVER_DAYS,
    paid: (i) => i.status === 'paid',
    written_off: (i) => i.status === 'written_off',
  }
  const asked = picked(args.value ?? {}, 'status')
  // The rarer statuses are offered when an invoice has them, or the link asks, so a link always shows its chip.
  const offered = (s: InvoiceStatusOption) => asked.includes(s) || args.invoices.some(statusMatch[s])
  const statuses: InvoiceStatusOption[] = ['issued', 'draft', 'overdue', ...(offered('over30') ? (['over30'] as const) : []), 'paid', ...(offered('written_off') ? (['written_off'] as const) : [])]
  return [
    {
      id: 'status',
      label: t('phoneLists.invoices.status'),
      options: statuses.map((s) => ({ value: s, label: t(`phoneLists.invoices.${s}`) })),
      match: (i, s) => statusMatch[s as InvoiceStatusOption]?.(i) ?? false,
    },
    {
      id: 'month',
      label: t('phoneLists.invoices.month'),
      type: 'single',
      options: args.months.filter((m) => due.has(monthKey(m))).map((m) => ({ value: monthKey(m), label: args.monthLabel(m) })),
      match: (i, key) => invoiceMonthKey(i, 'due', args.calendar) === key,
    },
  ]
}

/**
 * The legacy parameters an invoice link may carry, read as statuses. A
 * cancelled invoice is on no list, so `status=cancelled` has nothing to show
 * and opens the year as it is, with no chip.
 */
const LEGACY_STATUS: Record<string, InvoiceStatusOption[]> = {
  draft: ['draft'],
  issued: ['issued'],
  partially_paid: ['issued'],
  overdue: ['overdue'],
  open: ['issued', 'overdue'],
  paid: ['paid'],
  written_off: ['written_off'],
}

/** The phone's filters, or what an older link asks for (Late, Drafts, a status such as Paid, a month). */
export function invoiceFilters(search: InvoicesSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  const status = new Set<string>([
    ...(search.late ? ['overdue'] : []),
    ...(search.flag === 'drafts' ? ['draft'] : []),
    ...(search.chip ? (LEGACY_STATUS[search.chip] ?? []) : []),
    ...(search.status ? (LEGACY_STATUS[search.status] ?? []) : []),
  ])
  return {
    ...(status.size > 0 ? { status: [...status] } : {}),
    ...(search.month && search.month !== 'all' ? { month: search.month } : {}),
  }
}

/** Writing the phone's filters clears the older parameters they replace. */
export const INVOICE_LEGACY_CLEARED = { late: undefined, flag: undefined, chip: undefined, status: undefined, month: undefined } as const

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** The finance grade order (S3-13), so the phone lists match the desktop ones. */
export const byGrade = compareGrades
