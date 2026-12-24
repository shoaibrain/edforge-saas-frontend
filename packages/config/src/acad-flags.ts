/**
 * Frontend allowlist for the Academics Wave 1 flags (catch-up I2,
 * docs/frontend-catch-up/05-flag-readiness.md). The frontend cannot read the backend's
 * flags, so a control that would be wrong while a flag is off is gated here.
 *
 * Each flag is 'off', 'internal' (tenants listed in VITE_INTERNAL_TENANT_IDS, so no ids live
 * in the repo), 'sample' (drawn but with no backend or page behind it: on only in the mocked-API capture build, so no
 * real school ever sees it) or 'all'. Every flag starts 'off'; each flip is a one-line PR after the backend
 * has flipped it.
 *
 * The wave-4 frontend-only rollout flags (acadCourseDetail, acadOverviewToday) are retired
 * (S2-10): their pages are the only pages. Non-production builds (dev, e2e) may override any flag with VITE_ACAD_UI_FLAG_OVERRIDES, a JSON
 * map of flag → state; production builds ignore it.
 */

export type AcadFlagState = 'off' | 'internal' | 'sample' | 'all'

export const ACAD_UI_FLAGS = {
  acadPrePrimaryUnjudged: 'internal',
  acadCourseArchive: 'off',
  acadSectionClosedLock: 'internal',
  acadSectionStaffWrite: 'internal',
  acadRederiveLetters: 'off',
  acadRollNumbers: 'internal',
  acadTestRecords: 'off',
  acadStudentMerge: 'off',
  acadSharedContacts: 'internal',
  acadRegisterSections: 'internal',
  acadStandards: 'internal',
  acadClassworkSchedule: 'internal',
  acadClassworkAttachments: 'internal',
  acadTransferCertificate: 'internal',
  acadStudentDocuments: 'internal',
  acadCourseRules: 'internal',
  acadEnrollGradeCheck: 'internal',
  acadTermCourseLock: 'internal',
  acadExamScoreEnrollment: 'internal',
  acadImportRepeatedRows: 'internal',
  acadImportReturningMatch: 'internal',
  acadCalendarBlockPatch: 'internal',
  acadSectionAttendanceVersioning: 'internal',
  acadAttendanceConflictResolve: 'internal',
  acadPortalTimetable: 'internal',
  acadDayRoutines: 'internal',
  acadStaffReminders: 'internal',
  acadExamReads: 'internal',
  acadPhoneReads: 'internal',
  acadSectionsSetup: 'internal',
  // Today buttons the design draws with no page behind them yet.
  acadTodayFindCover: 'sample',
  acadTodayMessageParents: 'sample',
  acadTodayAssignWriters: 'sample',
} as const satisfies Record<string, AcadFlagState>

export type AcadFlag = keyof typeof ACAD_UI_FLAGS

export function internalTenantIds(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((id) => id.trim()).filter(Boolean)
}

const STATES: readonly AcadFlagState[] = ['off', 'internal', 'sample', 'all']

/**
 * The flag map with dev/e2e overrides applied. `raw` is the JSON of VITE_ACAD_UI_FLAG_OVERRIDES;
 * unknown flags, unknown states and unreadable JSON are ignored, and production ignores it all.
 */
export function withFlagOverrides(
  raw: string | undefined,
  isProduction: boolean,
  flags: Readonly<Record<AcadFlag, AcadFlagState>> = ACAD_UI_FLAGS,
): Readonly<Record<AcadFlag, AcadFlagState>> {
  if (isProduction || !raw) return flags
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return flags
  }
  if (!parsed || typeof parsed !== 'object') return flags
  const out: Record<string, AcadFlagState> = { ...flags }
  for (const [flag, state] of Object.entries(parsed as Record<string, unknown>)) {
    if (flag in flags && STATES.includes(state as AcadFlagState)) out[flag] = state as AcadFlagState
  }
  return out as Record<AcadFlag, AcadFlagState>
}

export function isAcadFlagOn(
  flag: AcadFlag,
  tenantId: string | undefined,
  internalIds: readonly string[],
  flags: Readonly<Record<AcadFlag, AcadFlagState>> = ACAD_UI_FLAGS,
  sampleBuild = false,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return !!tenantId && internalIds.includes(tenantId)
  // A drawn part with no backend or page behind it: only the mocked capture build, for its sample school.
  if (state === 'sample') return sampleBuild && !!tenantId && internalIds.includes(tenantId)
  return false
}
