/**
 * URL state for the redesigned Finance pages: the view lives in the URL, so a
 * link or a refresh lands on the same month, filters and open row. Unknown
 * values are dropped rather than trusted; numbers may arrive as strings.
 * Links that exist today keep working (`status`, `agreementChainId`,
 * `agreementTitle` on Invoices; `studentId`, `studentName`, `invoiceId`,
 * `amount` on Take a payment).
 */
import { parseMonthKey } from './calendar'

type Raw = Record<string, unknown>

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined)
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => {
  const s = str(v)
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : undefined
}
const flag = (v: unknown): true | undefined => (v === true || v === 'true' || v === '1' || v === 1 ? true : undefined)
/** `month` is a month key ("2083-08") or "all" for the whole year. */
const month = (v: unknown): string | undefined => {
  const s = str(v)
  return s === 'all' || (s && parseMonthKey(s)) ? s : undefined
}

export const INVOICE_STATUS_FILTERS = ['draft', 'open', 'paid', 'written_off'] as const
export const INVOICE_LEGACY_STATUSES = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled', 'written_off'] as const
export const INVOICE_FLAGS = ['drafts', 'same_fee', 'test'] as const

export interface InvoicesSearch {
  /** Academic year id; absent = the current year. */
  year?: string
  month?: string
  by?: 'due' | 'issued'
  chip?: (typeof INVOICE_STATUS_FILTERS)[number]
  late?: true
  grade?: string
  term?: string
  sort?: 'late' | 'due' | 'owed' | 'number'
  group?: 'student'
  flag?: (typeof INVOICE_FLAGS)[number]
  q?: string
  sel?: string
  /** Existing links from batch results and dashboards. */
  status?: (typeof INVOICE_LEGACY_STATUSES)[number]
  /** Existing links from agreement pages. */
  agreementChainId?: string
  agreementTitle?: string
}

export function validateInvoicesSearch(raw: Raw): InvoicesSearch {
  return {
    year: str(raw.year),
    month: month(raw.month),
    by: oneOf(raw.by, ['due', 'issued'] as const),
    chip: oneOf(raw.chip, INVOICE_STATUS_FILTERS),
    late: flag(raw.late),
    grade: str(raw.grade),
    term: str(raw.term),
    sort: oneOf(raw.sort, ['late', 'due', 'owed', 'number'] as const),
    group: oneOf(raw.group, ['student'] as const),
    flag: oneOf(raw.flag, INVOICE_FLAGS),
    q: str(raw.q),
    sel: str(raw.sel),
    status: oneOf(raw.status, INVOICE_LEGACY_STATUSES),
    agreementChainId: str(raw.agreementChainId),
    agreementTitle: str(raw.agreementTitle),
  }
}

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'cheque', 'online'] as const
export const PAYMENT_FLAGS = ['twice', 'refunded', 'voided'] as const

export interface PaymentsSearch {
  year?: string
  month?: string
  method?: (typeof PAYMENT_METHODS)[number]
  grade?: string
  by?: string
  sort?: 'newest' | 'largest'
  flag?: (typeof PAYMENT_FLAGS)[number]
  q?: string
  sel?: string
}

export function validatePaymentsSearch(raw: Raw): PaymentsSearch {
  return {
    year: str(raw.year),
    month: month(raw.month),
    method: oneOf(raw.method, PAYMENT_METHODS),
    grade: str(raw.grade),
    by: str(raw.by),
    sort: oneOf(raw.sort, ['newest', 'largest'] as const),
    flag: oneOf(raw.flag, PAYMENT_FLAGS),
    q: str(raw.q),
    sel: str(raw.sel),
  }
}

export interface BillSearch {
  /** Who tokens, comma separated: `s:<studentId>`, `f:<familyId>`, `g:<grade>`. */
  who?: string
  /** `m:2083-08[,2083-09]`, `t:<termId>` or `y`. */
  period?: string
  /** Existing links from a student or invoice page. */
  studentId?: string
  studentName?: string
}

export function validateBillSearch(raw: Raw): BillSearch {
  const period = str(raw.period)
  return {
    who: str(raw.who),
    period: period && /^(m:\d{4}-\d{2}(,\d{4}-\d{2})*|t:[\w-]+|y)$/.test(period) ? period : undefined,
    studentId: str(raw.studentId),
    studentName: str(raw.studentName),
  }
}

export interface PaySearch {
  studentId?: string
  studentName?: string
  familyId?: string
  invoiceId?: string
  amount?: number
}

export function validatePaySearch(raw: Raw): PaySearch {
  const amount = Number(str(raw.amount))
  return {
    studentId: str(raw.studentId),
    studentName: str(raw.studentName),
    familyId: str(raw.familyId),
    invoiceId: str(raw.invoiceId),
    amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
  }
}
