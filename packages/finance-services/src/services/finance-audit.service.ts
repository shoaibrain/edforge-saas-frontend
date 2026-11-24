/**
 * Finance activity log: `GET /finance/audit/bulk-export`. Despite the path it
 * returns JSON, not a file: the rows the bulk workflows write (bulk PDF
 * downloads of invoices and receipts, bulk billing runs, invoices billed at
 * standard fees over an agreement), oldest first, cursor-paged, at most 200 a
 * page. `from` / `to` bound `occurredAt` (ISO; a date-only `to` takes that
 * whole UTC day). Needs billing:view and a finance-staff role at `schoolId`,
 * or TenantAdmin. Mirrors the backend's `FinanceAuditEventEntity`.
 */

import { apiGet } from '@edforge/api-client'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export type FinanceAuditEventType =
  | 'finance.bulk_export.requested'
  | 'finance.bulk_export.started'
  | 'finance.bulk_export.succeeded'
  | 'finance.bulk_export.failed'
  | 'finance.bulk_export.url_minted'
  | 'finance.opening_balance.set'
  | 'finance.opening_balance.revised'
  | 'finance.bulk_generate.started'
  | 'finance.bulk_generate.succeeded'
  | 'finance.bulk_generate.failed'
  | 'finance.agreement.bypassed'

export interface FinanceAuditEvent {
  eventId: string
  eventType: FinanceAuditEventType
  occurredAt: string
  operatorId: string
  schoolId: string
  jobId?: string
  studentId?: string
  invoiceId?: string
  documentCount?: number
  format?: string
  requestIp?: string
  userAgent?: string
  metadata?: Record<string, unknown>
}

export interface FinanceAuditQuery {
  from?: string
  to?: string
  schoolId?: string
  operatorId?: string
  eventType?: FinanceAuditEventType
  limit?: number
  cursor?: string
}

export async function getFinanceAuditEvents(query: FinanceAuditQuery): Promise<FinancePaginatedResponse<FinanceAuditEvent>> {
  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== ''))
  return normalizeFinanceListResponse(
    await apiGet<FinancePaginatedResponse<FinanceAuditEvent>>('/finance/audit/bulk-export', params),
  )
}
