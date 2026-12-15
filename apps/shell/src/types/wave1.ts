/**
 * Local copies of Academics Wave 1 contract types that are not in a published
 * @aibrains/shared-types yet. Delete this file and import the types from
 * @aibrains/shared-types once 0.106.0 is published.
 */

/** ACAD-10.B01 — `GET /academics/audit` (academic-audit.schema.ts). */
export interface AcademicAuditChangeDto {
  field: string
  oldValue: unknown
  newValue: unknown
}

export interface AcademicAuditEventDto {
  auditId: string
  schoolId: string
  changedAt: string
  /** What happened, e.g. `GRADE_RECORDED`, `SECTION_STUDENT_DROPPED`. */
  action: string
  /** The Ed-Fi entity changed (`Grade`, `StudentSectionAssociation`, …) and its key. */
  target: { type: string; id: string }
  /** The user id of whoever made the change. */
  changedBy: string
  changes: AcademicAuditChangeDto[]
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  reason?: string
}

export interface AcademicAuditQueryDto {
  schoolId: string
  entity?: string
  id?: string
  action?: string
  scope?: 'mine'
  from?: string
  to?: string
  limit?: number
  cursor?: string
}

export interface AcademicAuditListResponseDto {
  items: AcademicAuditEventDto[]
  lastEvaluatedKey?: string
  hasMore: boolean
  /** The read budget ran out before `limit` matches: continue from the cursor. */
  partial: boolean
}
