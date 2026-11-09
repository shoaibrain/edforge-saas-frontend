/**
 * Shared cursor-pagination query params for finance list APIs.
 * Backend query param: `cursor` (base64 JSON). Response field: `lastEvaluatedKey`.
 */

/** Backend finance list pagination shape: { items, hasMore, lastEvaluatedKey? } */
export interface FinancePaginatedResponse<T> {
  items: T[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

export interface FinanceListQueryParams {
  limit?: number
  cursor?: string
}

export interface StudentAccountListParams extends FinanceListQueryParams {
  /**
   * Resolve one student's account by key. The backend answers this with a
   * single GetItem — independent of page size and alphabetical position —
   * so prefer it over `searchTerm` whenever the caller holds a studentId.
   */
  studentId?: string
  /**
   * Partial name match, applied by the backend only to the rows in the
   * CURRENT page. It cannot find a student beyond the page already fetched,
   * so it is a browse aid, not a lookup.
   */
  searchTerm?: string
  hasOutstandingBalance?: boolean
}
