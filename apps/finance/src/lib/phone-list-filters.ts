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
import type { Invoice, Payment, StudentAccount } from '@edforge/types'
import { isPartRefunded } from '../components/billing/payments-month/payment-view'
import { compareGrades } from '../components/billing/generate-invoice/selection'
import {
  daysPastDue,
  invoiceMonthKey,
  isLate,
  isVoided,
  isWalletMethod,
  monthKey,
  paymentDay,
  paymentMethod,
  statusChip,
  type AccountsSearch,
  type CalendarKind,
  type CalendarMonth,
  type InvoicesSearch,
  type PaymentMethod,
  type PaymentsSearch,
  PAYMENT_FLAGS,
} from './finance'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/** A filter value's options, whether the group takes one or several. */
const picked = (value: FilterValue, id: string): string[] => [value[id] ?? []].flat()

const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'cash', bank_transfer: 'bank', cheque: 'cheque', online: 'online' }

/**
 * How a payment was made, in the phone's short words: the same on the rows as
 * on the sheet's chips (Cash, Bank, Cheque, Online). A wallet recorded at the
 * counter (FIT-6) shows its own name (eSewa, FonePay QR, …) on its row and
 * is found under the Online chip.
 */
export function phoneMethodLabel(t: T, gateway: string): string {
  const g = gateway.toLowerCase()
  if (isWalletMethod(g)) return t(`gateway.${g}`)
  return t(`phoneLists.payments.${METHOD_LABEL[paymentMethod(gateway)]}`)
}

type PaymentFlag = (typeof PAYMENT_FLAGS)[number]

/**
 * Method (Cash, Bank, Cheque; Online only when there is some) · Day (Today,
 * Yesterday, each when it falls in the month on screen) · Month (upright
 * only, when `months` is given: the months with payments, one at a time, as
 * Invoices has it; #777 QA 11a) · To check (maybe recorded twice, part
 * refunded, voided: the desktop's flags, each offered when some payment on
 * screen has it, or the link asks for it).
 * `twins` is `paymentTwins` over every payment loaded, as the rows mark them.
 */
export function paymentGroups(
  t: T,
  args: {
    payments: readonly Payment[]
    timeZone: string | undefined
    today: string
    yesterday: string
    inView: (day: string) => boolean
    twins: ReadonlyMap<string, string>
    value?: FilterValue
    /** The year's months, labelled, and each payment's month key: given, Month is a group. */
    months?: readonly { key: string; label: string }[]
    monthOf?: (p: Payment) => string
  },
): FilterGroup<Payment>[] {
  const online = args.payments.some((p) => paymentMethod(p.gateway) === 'online')
  const methods: PaymentMethod[] = ['cash', 'bank_transfer', 'cheque', ...(online ? (['online'] as const) : [])]
  const days = { today: args.today, yesterday: args.yesterday }
  const flagged: Record<PaymentFlag, (p: Payment) => boolean> = {
    twice: (p) => args.twins.has(p.id),
    refunded: isPartRefunded,
    voided: isVoided,
  }
  const asked = picked(args.value ?? {}, 'flag')
  const monthOf = args.monthOf ?? (() => '')
  const paidIn = new Set(args.months ? args.payments.map(monthOf) : [])
  const askedMonth = picked(args.value ?? {}, 'month')
  const month: FilterGroup<Payment>[] = args.months
    ? [
        {
          id: 'month',
          label: t('phoneLists.payments.month'),
          type: 'single',
          options: args.months.filter((m) => paidIn.has(m.key) || askedMonth.includes(m.key)).map((m) => ({ value: m.key, label: m.label })),
          match: (p, key) => monthOf(p) === key,
        },
      ]
    : []
  return [
    {
      id: 'method',
      label: t('phoneLists.payments.method'),
      options: methods.map((m) => ({ value: m, label: phoneMethodLabel(t, m) })),
      match: (p, m) => paymentMethod(p.gateway) === m,
    },
    {
      id: 'day',
      label: t('phoneLists.payments.day'),
      options: (['today', 'yesterday'] as const).filter((d) => args.inView(days[d])).map((d) => ({ value: d, label: t(`phoneLists.payments.${d}`) })),
      match: (p, d) => paymentDay(p, args.timeZone) === days[d as keyof typeof days],
    },
    ...month,
    {
      id: 'flag',
      label: t('phoneLists.payments.check'),
      options: PAYMENT_FLAGS.filter((f) => asked.includes(f) || args.payments.some(flagged[f])).map((f) => ({ value: f, label: t(`phoneLists.payments.${f}`) })),
      match: (p, f) => flagged[f as PaymentFlag]?.(p) ?? false,
    },
  ]
}

/**
 * The phone's filters, or the desktop's `method` and `flag` when the link
 * carries no phone filters; upright (`withMonth`) a `month` link opens as the
 * Month chip too.
 */
export function paymentFilters(search: PaymentsSearch, decoded: FilterValue, withMonth = false): FilterValue {
  if (search.filters) return decoded
  return {
    ...(search.method ? { method: [search.method] } : {}),
    ...(search.flag ? { flag: [search.flag] } : {}),
    ...(withMonth && search.month && search.month !== 'all' ? { month: search.month } : {}),
  }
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

/**
 * Grade, from the accounts loaded (offered when there are two or more), and
 * any grade a link or an applied chip names, so its chip always shows even
 * before an account of that grade has loaded (#777 A-9). The school's grade
 * list is not loaded on this page and the server cannot filter by grade yet
 * (backend #1611), so the list says it filters the pages loaded so far.
 */
export function accountGroups(t: T, accounts: readonly StudentAccount[], gradeLabel: (code: string) => string, value: FilterValue = {}): FilterGroup<StudentAccount>[] {
  const loaded = new Set(accounts.map((a) => a.gradeLevel).filter((g): g is string => !!g))
  const asked = picked(value, 'grade')
  const grades = [...new Set([...loaded, ...asked])].sort(byGrade)
  return [
    // Status is the server's (`enrollment=active` unless Any status): a single choice, never a narrowing of the rows.
    {
      id: 'status',
      label: t('accountsList.toolbar.status'),
      type: 'single',
      options: [{ value: 'all', label: t('accountsList.toolbar.anyStatus') }],
      match: () => true,
    },
    {
      id: 'grade',
      label: t('phoneLists.accounts.grade'),
      options: loaded.size > 1 || asked.length > 0 ? grades.map((g) => ({ value: g, label: gradeLabel(g) })) : [],
      match: (a, g) => a.gradeLevel === g,
    },
  ]
}

/** The phone's filters, or the desktop's grade and status. */
export function accountFilters(search: AccountsSearch, decoded: FilterValue): FilterValue {
  if (search.filters) return decoded
  return { ...(search.grade ? { grade: [search.grade] } : {}), ...(search.status === 'all' ? { status: 'all' } : {}) }
}

/** Every status asked for (the sheet's Any status, or the desktop's link); else enrolled students only. */
export const accountsAnyStatus = (value: FilterValue): boolean => picked(value, 'status').includes('all')
