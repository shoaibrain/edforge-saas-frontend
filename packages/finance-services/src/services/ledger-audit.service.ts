/**
 * Ledger audit trail (FIN-4.7 / FIN-4.8): `GET /finance/schools/:schoolId/audit`.
 *
 * The response types mirror `ledgerAuditEntrySchema` / `LedgerAuditPage` in
 * `@aibrains/shared-types` (backend PR #799). They are declared here because
 * that shared-types version is not published yet; switch to the published
 * types after the FIN-8.5 publish.
 */

import { apiGet } from '@edforge/api-client'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export type LedgerAuditSubjectType =
  | 'PAYMENT'
  | 'INVOICE'
  | 'BILLING_ACCOUNT'
  | 'REFUND_REQUEST'
  | 'CREDIT_NOTE'
  | 'FEE_STRUCTURE'
  | 'DISCOUNT_RULE'

export interface LedgerAuditShare {
  studentId: string
  amount: number
  invoiceIds?: string[]
}

export interface LedgerAuditEntry {
  id: string
  action: string
  subjectType: LedgerAuditSubjectType
  subjectId: string
  schoolId: string
  studentId?: string
  actorId: string
  actorRole?: string
  actorSchoolRole?: string
  correlationId?: string
  reason?: string
  amount?: number
  refs?: Record<string, string | string[]>
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  occurredAt: string
}

export interface LedgerAuditPage {
  items: LedgerAuditEntry[]
  lastEvaluatedKey?: string
  hasMore: boolean
}

export interface LedgerAuditQuery {
  entityType: LedgerAuditSubjectType
  entityId: string
  limit?: number
  cursor?: string
}

export async function getLedgerAudit(schoolId: string, query: LedgerAuditQuery): Promise<LedgerAuditPage> {
  const params: Record<string, unknown> = {
    entityType: query.entityType,
    entityId: query.entityId,
  }
  if (query.limit) params.limit = query.limit
  if (query.cursor) params.cursor = query.cursor
  const page = normalizeFinanceListResponse(
    await apiGet<FinancePaginatedResponse<LedgerAuditEntry>>(`/finance/schools/${schoolId}/audit`, params),
  )
  return { items: page.items, hasMore: page.hasMore, lastEvaluatedKey: page.lastEvaluatedKey }
}

/** The per-student shares a multi-student void or refund records in `after.shares`. */
export function auditShares(entry: LedgerAuditEntry): LedgerAuditShare[] {
  const shares = entry.after?.shares
  if (!Array.isArray(shares)) return []
  return shares.filter(
    (s): s is LedgerAuditShare =>
      !!s && typeof s === 'object' && typeof (s as LedgerAuditShare).studentId === 'string'
        && typeof (s as LedgerAuditShare).amount === 'number',
  )
}
