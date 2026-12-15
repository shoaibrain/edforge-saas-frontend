/**
 * Shared cursor-pagination query params for finance list APIs.
 * Backend query param: `cursor` (base64 JSON). Response field: `lastEvaluatedKey`.
 */

/** Backend finance list pagination shape: { items, hasMore, lastEvaluatedKey?, partial? } */
export interface FinancePaginatedResponse<T> {
  items: T[]
  hasMore: boolean
  lastEvaluatedKey?: string
  /**
   * The server's read budget ran out before `limit` rows matched the search
   * or filters; the cursor continues the search (Sprint 11 Phase 2).
   */
  partial?: boolean
}

export interface FinanceListQueryParams {
  limit?: number
  cursor?: string
}

export interface StudentAccountListParams extends FinanceListQueryParams {
  /**
   * Resolve one student's account by key. The backend answers this with a
   * single GetItem — independent of page size and alphabetical position —
   * so prefer it over `search` whenever the caller holds a studentId.
   */
  studentId?: string
  /** Student name or student number; the server searches every account (≥ 2 characters). */
  search?: string
  hasOutstandingBalance?: boolean
  /** `active`: only the accounts of students the school's roster has as active (list and summary). */
  enrollment?: 'active'
  /**
   * Rank the accounts with overdue invoices, highest first (R4B-5). One page
   * only (≤100, no cursor); accounts with nothing past due are left out.
   */
  sort?: 'followUp' | 'daysLate' | 'overdueAmount' | 'owed' | 'name' | 'lastPayment'
  /** With `sort`: only accounts at least this many days late. */
  minDaysLate?: number
  /** `payerContact`: each row's payer contact. */
  include?: 'payerContact'
  /**
   * edforge#1768 filters and sorts. Send only with finS6Contracts: the live
   * server ignores them and answers the unfiltered list.
   */
  gradeLevel?: string
  late?: true
  over60?: true
  previousDues?: true
  onAgreement?: true
  neverPaid?: true
  familyId?: string
}
