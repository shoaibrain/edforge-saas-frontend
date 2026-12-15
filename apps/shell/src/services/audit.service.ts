/**
 * The audit trails read by Settings → Audit trail: who changed people's
 * access (identity) and what changed in a school's academic records
 * (academics). Both are newest first and page with an opaque cursor.
 */

import type { PeopleAuditListResponseDto, PeopleAuditQueryDto } from '@aibrains/shared-types'
import type { FinanceAuditEvent, FinanceAuditQuery, FinancePaginatedResponse } from '@edforge/finance-services'
import { apiGet } from '../lib/api'
import type { AcademicAuditListResponseDto, AcademicAuditQueryDto } from '@/types/wave1'

export type ScopedPeopleAuditQueryDto = PeopleAuditQueryDto & { scope?: 'mine' }

function definedOnly<T extends object>(params: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))
}

/**
 * GET /audit/people. A tenant admin reads every row; a principal must name
 * their school (`schoolId`) or gets 403 PEOPLE_AUDIT_FORBIDDEN. `from`/`to`
 * are ISO instants.
 */
export async function listPeopleAudit(params: ScopedPeopleAuditQueryDto): Promise<PeopleAuditListResponseDto> {
  return apiGet<PeopleAuditListResponseDto>('/audit/people', definedOnly(params))
}

/**
 * GET /academics/audit. `schoolId` is required, and only school-wide roles
 * read it (403 ACADEMIC_AUDIT_SCHOOL_ONLY) unless `scope=mine`. A `partial`
 * page means the read budget ran out first: keep paging.
 */
export async function listAcademicAudit(params: AcademicAuditQueryDto): Promise<AcademicAuditListResponseDto> {
  return apiGet<AcademicAuditListResponseDto>('/academics/audit', definedOnly(params))
}

/**
 * GET /finance/audit/bulk-export. Returns finance activity rows for callers
 * with billing:view.
 */
export async function listFinanceAudit(params: FinanceAuditQuery): Promise<FinancePaginatedResponse<FinanceAuditEvent>> {
  return apiGet<FinancePaginatedResponse<FinanceAuditEvent>>('/finance/audit/bulk-export', definedOnly(params))
}
