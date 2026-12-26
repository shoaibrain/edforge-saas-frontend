/**
 * URL state for the redesigned Finance pages: the view lives in the URL, so a
 * link or a refresh lands on the same month, filters and open row. Unknown
 * values are dropped rather than trusted; numbers may arrive as strings.
 * Links that exist today keep working (`status`, `agreementChainId`,
 * `agreementTitle` on Invoices; `studentId`, `invoiceId`,
 * `amount` on Take a payment).
 */
import { parseMonthKey } from './calendar'
import { PAYMENT_PRESETS, type PaymentPreset } from './payments-list'

type Raw = Record<string, unknown>

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined)
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => {
  const s = str(v)
  return s && (allowed as readonly string[]).includes(s) ? (s as T) : undefined
}
export const PAGE_SIZES = [25, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]
/** A 1-based page number; page 1 is the default and is left out of the URL. */
const pageNo = (v: unknown): number | undefined => {
  const n = Number(str(v))
  return Number.isInteger(n) && n > 1 ? n : undefined
}
const pageSize = (v: unknown): PageSize | undefined => {
  const n = Number(str(v))
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : undefined
}
/** Typed text keeps its spaces: the box shows this value back, so trimming would eat the space between two words as it is typed. */
const typed = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : typeof v === 'number' ? String(v) : undefined)
const flag = (v: unknown): true | undefined => (v === true || v === 'true' || v === '1' || v === 1 ? true : undefined)
/** A phone list's filters, one parameter (`encodeFilters`); the list reads only what its sheet offers. */
const filterParam = (v: unknown): string | undefined => {
  const s = str(v)
  return s && s.length <= 500 ? s : undefined
}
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
  page?: number
  size?: PageSize
  /** Existing links from batch results and dashboards. */
  status?: (typeof INVOICE_LEGACY_STATUSES)[number]
  /** Existing links from agreement pages. */
  agreementChainId?: string
  agreementTitle?: string
  /** The phone list's filters. */
  filters?: string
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
    q: typed(raw.q),
    sel: str(raw.sel),
    page: pageNo(raw.page),
    size: pageSize(raw.size),
    status: oneOf(raw.status, INVOICE_LEGACY_STATUSES),
    agreementChainId: str(raw.agreementChainId),
    agreementTitle: str(raw.agreementTitle),
    filters: filterParam(raw.filters),
  }
}

/** /finance/accounts?view=bills. No preset is the viewer's opening one. */
export interface BillsSearch {
  view: 'bills'
  preset?: (typeof BILL_PRESETS)[number]
  year?: string
  grade?: string
  month?: string
  q?: string
  sel?: string
  /** The phone's Show sheet. */
  filters?: string
  term?: string
  /** A To do check (the same fee twice, test records): narrows the loaded bills. */
  flag?: (typeof BILL_CHECKS)[number]
  /** Months by issue date; absent = by due date. */
  by?: 'issued'
  /** Only the bills one agreement priced. */
  agreement?: string
  agreementTitle?: string
}
const BILL_PRESETS = ['late', 'old', 'due', 'part', 'all', 'paid', 'draft', 'written', 'void'] as const
const BILL_CHECKS = ['same_fee', 'test'] as const

export function validateBillsSearch(raw: Raw): BillsSearch {
  return { view: 'bills', preset: oneOf(raw.preset, BILL_PRESETS), year: str(raw.year), grade: str(raw.grade), month: month(raw.month), q: typed(raw.q), sel: str(raw.sel), filters: filterParam(raw.filters), term: str(raw.term), flag: oneOf(raw.flag, BILL_CHECKS), by: oneOf(raw.by, ['issued'] as const), agreement: str(raw.agreement), agreementTitle: str(raw.agreementTitle) }
}

/** An address of the old Invoices list, as the same view of Accounts by bill. */
export function billsFromInvoices(s: InvoicesSearch): BillsSearch {
  const status = s.status ?? (s.flag === 'drafts' || s.filters?.includes('draft') ? 'draft' : s.chip === 'open' ? 'due' : s.chip)
  const preset: BillsSearch['preset'] =
    status === 'draft' || status === 'paid'
      ? status
      : status === 'written_off'
        ? 'written'
        : status === 'cancelled'
          ? 'void'
          : status === 'partially_paid'
            ? 'part'
            : s.late || status === 'overdue'
              ? 'late'
              : status
                ? 'due'
                : // A link that narrows the list means every bill; a bare address keeps the opening preset.
                  s.q || s.sel || s.month || s.grade || s.term || s.flag || s.agreementChainId || s.year
                  ? 'all'
                  : undefined
  const out: BillsSearch = {
    view: 'bills',
    preset,
    year: s.year,
    month: s.month === 'all' ? undefined : s.month,
    grade: s.grade,
    term: s.term,
    flag: s.flag === 'same_fee' || s.flag === 'test' ? s.flag : undefined,
    by: s.by === 'issued' ? 'issued' : undefined,
    q: s.q,
    sel: s.sel,
    agreement: s.agreementChainId,
    agreementTitle: s.agreementTitle,
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as unknown as BillsSearch
}

export interface PaymentsSearch {
  /** The preset, when it isn't the person's own first one. */
  show?: PaymentPreset
  /** The month of `show=month`, when a link names one; absent = this month. */
  month?: string
  /** The server's name for how it was paid. */
  method?: string
  /** Who took it. */
  by?: string
  q?: string
  /** The open row. */
  sel?: string
}

/** A saved link's `month=all` opens every payment, and `month=2083-08` that month. */
export function validatePaymentsSearch(raw: Raw): PaymentsSearch {
  const asked = month(raw.month)
  const show = oneOf(raw.show, PAYMENT_PRESETS) ?? (asked === 'all' ? 'all' : asked ? 'month' : undefined)
  return { show, month: show === 'month' && asked !== 'all' ? asked : undefined, method: str(raw.method), by: str(raw.by), q: typed(raw.q), sel: str(raw.sel) }
}

/**
 * Patch the list URL: any change to what is listed goes back to page 1, while
 * opening a row or turning a page keeps the page.
 */
export function withPageReset<T extends { page?: number; sel?: string; size?: PageSize }>(patch: Partial<T>): Partial<T> {
  const keepsPage = Object.keys(patch).every((key) => key === 'sel' || key === 'page')
  return keepsPage ? patch : { page: undefined, ...patch }
}

export interface PageSlice<T> {
  rows: T[]
  /** The page shown, clamped into range. */
  page: number
  pages: number
  /** 1-based positions of the first and last row shown; 0 when empty. */
  from: number
  to: number
  total: number
}

export function pageOf<T>(rows: readonly T[], page: number | undefined, size: number): PageSlice<T> {
  const total = rows.length
  const pages = Math.max(1, Math.ceil(total / size))
  const at = Math.min(Math.max(1, page ?? 1), pages)
  const start = (at - 1) * size
  const shown = rows.slice(start, start + size)
  return { rows: shown, page: at, pages, from: total ? start + 1 : 0, to: start + shown.length, total }
}

export const AGREEMENT_CHIPS = ['in_force', 'draft', 'ended', 'all'] as const
export const AGREEMENT_FLAGS = ['draft', 'behind', 'not_billed', 'ending', 'test'] as const

export interface AgreementsSearch {
  q?: string
  /** Absent: in force. */
  chip?: (typeof AGREEMENT_CHIPS)[number]
  flag?: (typeof AGREEMENT_FLAGS)[number]
  /** A fee type the agreement replaces. */
  fee?: string
  grade?: string
  sort?: 'owed' | 'ends' | 'concession' | 'newest'
  view?: 'map'
  sel?: string
  page?: number
  size?: PageSize
}

export function validateAgreementsSearch(raw: Raw): AgreementsSearch {
  return {
    q: typed(raw.q),
    chip: oneOf(raw.chip, AGREEMENT_CHIPS),
    flag: oneOf(raw.flag, AGREEMENT_FLAGS),
    fee: str(raw.fee),
    grade: str(raw.grade),
    sort: oneOf(raw.sort, ['owed', 'ends', 'concession', 'newest'] as const),
    view: oneOf(raw.view, ['map'] as const),
    sel: str(raw.sel),
    page: pageNo(raw.page),
    size: pageSize(raw.size),
  }
}

export const ACCOUNT_CHIPS = ['owes', 'late', 'previous', 'agreement', 'clear', 'all', 'promised'] as const
export const ACCOUNT_SHOWS = ['over60', 'previousDues', 'onAgreement', 'neverPaid'] as const
export const ACCOUNT_FLAGS = ['over60', 'repeats', 'never_paid'] as const

export interface AccountsSearch {
  q?: string
  /** Absent: owes. */
  chip?: (typeof ACCOUNT_CHIPS)[number]
  flag?: (typeof ACCOUNT_FLAGS)[number]
  grade?: string
  /** Absent: the accounts of enrolled students (the roster's `active`). `all`: every account, whatever the student's status. */
  status?: 'all'
  sort?: 'owed' | 'late' | 'name' | 'last'
  group?: 'family'
  /** A server-side filter of the desktop list (edforge#1768); only read when finS6Contracts is on. */
  show?: (typeof ACCOUNT_SHOWS)[number] | 'owes'
  /** The late presets ranked by amount overdue in place of days late. */
  order?: 'amount'
  sel?: string
  page?: number
  size?: PageSize
  /** The phone list's filters. */
  filters?: string
  /** `search`: arrive with the search field focused (Today's "Find a student"); cleared once read. */
  focus?: 'search'
}

export function validateAccountsSearch(raw: Raw): AccountsSearch {
  return {
    q: typed(raw.q),
    chip: oneOf(raw.chip, ACCOUNT_CHIPS),
    flag: oneOf(raw.flag, ACCOUNT_FLAGS),
    grade: str(raw.grade),
    status: oneOf(raw.status, ['all'] as const),
    sort: oneOf(raw.sort, ['owed', 'late', 'name', 'last'] as const),
    group: oneOf(raw.group, ['family'] as const),
    show: oneOf(raw.show, [...ACCOUNT_SHOWS, 'owes'] as const),
    order: oneOf(raw.order, ['amount'] as const),
    sel: str(raw.sel),
    page: pageNo(raw.page),
    size: pageSize(raw.size),
    filters: filterParam(raw.filters),
    focus: oneOf(raw.focus, ['search'] as const),
  }
}

export interface OverviewSearch {
  /** Academic year id; absent = the current year. */
  year?: string
}

export function validateOverviewSearch(raw: Raw): OverviewSearch {
  return { year: str(raw.year) }
}

export const FEE_GROUPS = ['tuition', 'admission', 'exam', 'transport', 'other'] as const
export const FEE_CHIPS = ['in_use', 'on_enrolment', 'never_billed', 'retired', 'all'] as const
export const FEE_FLAGS = ['copies', 'no_tuition', 'test', 'never_billed'] as const

export interface FeesSearch {
  /** Academic year id; absent = the current year. */
  year?: string
  view?: 'list' | 'sheet'
  q?: string
  type?: (typeof FEE_GROUPS)[number]
  /** Absent: in use. */
  chip?: (typeof FEE_CHIPS)[number]
  flag?: (typeof FEE_FLAGS)[number]
  grade?: string
  per?: 'term' | 'month'
  sel?: string
  /** An opt-in fee whose students are being assigned. */
  assign?: string
}

export function validateFeesSearch(raw: Raw): FeesSearch {
  return {
    year: str(raw.year),
    view: oneOf(raw.view, ['list', 'sheet'] as const),
    q: typed(raw.q),
    type: oneOf(raw.type, FEE_GROUPS),
    chip: oneOf(raw.chip, FEE_CHIPS),
    flag: oneOf(raw.flag, FEE_FLAGS),
    grade: str(raw.grade),
    per: oneOf(raw.per, ['term', 'month'] as const),
    sel: str(raw.sel),
    assign: str(raw.assign),
  }
}

/** The statuses the server writes; `expired` stays readable but is never set. */
export const CREDIT_NOTE_STATUSES = ['active', 'applied', 'cancelled'] as const
export const CREDIT_NOTE_TYPES = ['scholarship', 'grant', 'fee_waiver', 'refund', 'adjustment'] as const
/** The types a credit note can be created as, and the only ones that apply to an invoice. */
export const CREDIT_NOTE_CREATE_TYPES = ['scholarship', 'grant', 'fee_waiver'] as const

export interface CreditNotesSearch {
  status?: (typeof CREDIT_NOTE_STATUSES)[number]
  type?: (typeof CREDIT_NOTE_TYPES)[number]
  sel?: string
}

export function validateCreditNotesSearch(raw: Raw): CreditNotesSearch {
  return {
    status: oneOf(raw.status, CREDIT_NOTE_STATUSES),
    type: oneOf(raw.type, CREDIT_NOTE_TYPES),
    sel: str(raw.sel),
  }
}

/** New credit note: a student page links here with the student picked. */
export interface NewCreditNoteSearch {
  studentId?: string
}

export function validateNewCreditNoteSearch(raw: Raw): NewCreditNoteSearch {
  return { studentId: str(raw.studentId) }
}

export interface DiscountRulesSearch {
  sel?: string
}

export function validateDiscountRulesSearch(raw: Raw): DiscountRulesSearch {
  return { sel: str(raw.sel) }
}

/** Review repeats: the academic year, as Invoices and the Overview carry it, and one student when a student account links here. */
export interface RepeatsSearch {
  year?: string
  studentId?: string
}

export function validateRepeatsSearch(raw: Raw): RepeatsSearch {
  return { year: str(raw.year), studentId: str(raw.studentId) }
}
