/**
 * Frontend allowlist for the Academics Wave 1 flags (catch-up I2,
 * docs/frontend-catch-up/05-flag-readiness.md). The frontend cannot read the backend's
 * flags, so a control that would be wrong while a flag is off is gated here.
 *
 * Each flag is 'off', 'internal' (tenants listed in VITE_INTERNAL_TENANT_IDS, so no ids live
 * in the repo) or 'all'. Every flag starts 'off'; each flip is a one-line PR after the backend
 * has flipped it.
 */

export type AcadFlagState = 'off' | 'internal' | 'all'

export const ACAD_UI_FLAGS = {
  acadPrePrimaryUnjudged: 'off',
  acadCourseArchive: 'off',
  acadSectionClosedLock: 'off',
  acadSectionStaffWrite: 'off',
  acadRederiveLetters: 'off',
  acadRollNumbers: 'off',
  acadTestRecords: 'off',
  acadStudentMerge: 'off',
  acadSharedContacts: 'off',
  acadRegisterSections: 'off',
  acadStandards: 'off',
  acadClassworkSchedule: 'off',
  acadClassworkAttachments: 'off',
  acadTransferCertificate: 'off',
  acadStudentDocuments: 'off',
} as const satisfies Record<string, AcadFlagState>

export type AcadFlag = keyof typeof ACAD_UI_FLAGS

export function internalTenantIds(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((id) => id.trim()).filter(Boolean)
}

export function isAcadFlagOn(
  flag: AcadFlag,
  tenantId: string | undefined,
  internalIds: readonly string[],
  flags: Readonly<Record<AcadFlag, AcadFlagState>> = ACAD_UI_FLAGS,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return !!tenantId && internalIds.includes(tenantId)
  return false
}
