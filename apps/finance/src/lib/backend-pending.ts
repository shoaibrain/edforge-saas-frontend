import { createBackendPending } from '@edforge/ui'

/**
 * Endpoints the redesigned Finance pages need that the backend has not built
 * yet (requests B1–B10 in the Finance implementation plan). A control that
 * needs one calls `backendPending(feature, [endpoint])`: every endpoint is
 * logged and the first call per feature shows one toast. A button that does
 * nothing yet passes `{ everyClick: true }`. Grep `backendPending(` to find
 * every place to wire once the backend lands.
 */
export type PendingEndpoint =
  | 'GET /finance/schools/:s/dashboard/summary · school-calendar months, counts by status (B1)'
  | 'GET /finance/schools/:s/payments/summary · by method per month and per day, refunds by method (B1)'
  | 'GET /finance/schools/:s/invoices · total, due and issued date range, sort, guardian search (B2)'
  | 'GET /finance/schools/:s/payments · paid-date range, total (B3)'
  | 'Signals: same fee twice, possible double payment, test-record flag (B4)'
  | 'PATCH /finance/schools/:s/invoices/:id · add fee lines to a draft (B5)'
  | 'POST /finance/schools/:s/payments/manual · more than 20 entries in one call (B6)'
  | 'Structured billing period, per-term frequency, line quantity (B7)'
  | 'GET /search · students, families, guardians and grades in one call (B8)'
  | 'GET /finance/schools/:s/student-accounts · grade and family filters (B9)'
  | 'POST send to guardians · invoice, receipt, statement (B10)'
  | 'POST /finance/schools/:s/invoices/:id/restore · undo a cancel'
  | 'GET /finance/schools/:s/reports/monthly · month report'
  | 'POST /finance/schools/:s/payments/day-close · count and close the day'
  | 'POST /finance/schools/:s/payments/manual · discounts on fee lines while taking a payment (B11, edforge#1484)'
  | 'GET /finance/schools/:s/agreements/:id/letter/pdf · agreement letter (edforge#1491)'
  | 'PATCH /finance/schools/:s/agreements/:id · version 2 from a chosen day, or saved for approval (edforge#1489, edforge#1492)'
  | 'GET /finance/schools/:s/families/accounts · accounts by family in one call (edforge#1496)'
  | 'POST /finance/schools/:s/agreements/:id/end · end on a date, paid-ahead refund or keep (edforge#1493)'
  | 'PATCH /finance/schools/:s/fee-structures/:id · a new price from a later month (edforge#1512)'
  | 'POST /finance/schools/:s/fee-structures/copy-year · copy a year of fees (edforge#1513)'
  | 'POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'

export const { backendPending, resetBackendPendingForTest } = createBackendPending<PendingEndpoint>()
