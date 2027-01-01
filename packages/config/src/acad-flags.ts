/**
 * Frontend allowlist for the Academics Wave 1 flags (catch-up I2,
 * docs/frontend-catch-up/05-flag-readiness.md). The frontend cannot read the backend's
 * flags, so a control that would be wrong while a flag is off is gated here.
 *
 * Each flag is 'off', 'internal' (tenants listed in VITE_INTERNAL_TENANT_IDS, so no ids live
 * in the repo; the build ships them only as one-way hashes, ./tenant-hash), 'sample' (drawn but with no backend or page
 * behind it: on only in the mocked-API capture build, so no real school ever sees it) or 'all'. An 'internal' flag with a
 * server switch also waits for the server to say that switch is on for the school. Every flag starts 'off'; each flip is a one-line PR after the backend
 * has flipped it.
 *
 * The wave-4 frontend-only rollout flags (acadCourseDetail, acadOverviewToday) are retired
 * (S2-10): their pages are the only pages. Non-production builds (dev, e2e) may override any flag with VITE_ACAD_UI_FLAG_OVERRIDES, a JSON
 * map of flag → state; production builds ignore it.
 */

import { isInternalTenant } from './tenant-hash'

export type AcadFlagState = 'off' | 'internal' | 'sample' | 'all'

export const ACAD_UI_FLAGS = {
  acadPrePrimaryUnjudged: 'internal',
  acadCourseArchive: 'off',
  acadSectionClosedLock: 'internal',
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
  // A student's and family's Your scores page: shared quiz and test scores (edforge #2650).
  acadScoreSharing: 'off',
  // Publish-all in one request (edforge#1770): off for real schools until timed on a large exam.
  acadExamBulkPublish: 'internal',
  acadPhoneReads: 'internal',
  acadScoreSheets: 'internal',
  acadSectionsSetup: 'internal',
  // Add a section in one save (edforge#2661); waits for the server switch.
  acadAddClass: 'internal',
  // Transport rules settings (edforge#2666) and the recorded handovers its walk-home rule needs.
  acadTransportRules: 'internal',
  acadTransportHandovers: 'internal',
  /** The residence pages' menu entries, on the builds that draw them on trial (nav-v2 TRIAL_ON_UAT). */
  acadResidential: 'internal',
  /**
   * Asking for your own leave: the test workspace, where the school's `acadStaffSelfLeave` is on. The answer reaches
   * no notification yet, and a request can be taken back only from the toast.
   */
  acadLeaveAsk: 'internal',
  // Drawn on the Staff page with nothing behind them yet: Cover a class (#2392) and a staff import.
  // Classes, To fix: moving a student to another grade's class and correcting the enrolled grade.
  // Each needs one all-or-nothing server write that isn't deployed yet.
  acadClassFix: 'sample',
  peopleCover: 'sample',
  peopleStaffImport: 'sample',
  // Today buttons the design draws with no page behind them yet.
  acadTodayMessageParents: 'sample',
  acadTodayAssignWriters: 'sample',
  acadTodayEnterScores: 'sample',
  acadTodayAddPaper: 'sample',
  // The v2 Take attendance page, for every school. 'internal' brings back the classroom's attendance step.
  acadTakeAttendancePage: 'all',
  // People › Add staff as drawn (folded first step, classes, login). The older form stays for everyone else.
  peopleAddStaffDrawn: 'internal',
  // The v2 bus pages (Drive mode, My child's bus): the internal test school only, until the school-wide release.
  acadBusPages: 'internal',
  // Ways into Cover a class (edforge#2766): waits for the server's `acadCoverAssign`.
  acadTodayFindCover: 'internal',
  // Ask on that sheet: no design yet for where a teacher accepts, so real schools only Assign.
  acadCoverAsk: 'sample',
} as const satisfies Record<string, AcadFlagState>

export type AcadFlag = keyof typeof ACAD_UI_FLAGS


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

/** 'internal' flags the backend has no switch for: the deployed code is all they need. */
export const NO_SERVER_SWITCH: readonly AcadFlag[] = [
  'acadSectionAttendanceVersioning',
  'acadAttendanceConflictResolve',
  'acadPortalTimetable',
  'acadDayRoutines',
  'acadExamReads',
  'acadExamBulkPublish',
  'acadPhoneReads',
  'acadSectionsSetup',
  'acadCalendarBlockPatch',
  'acadTakeAttendancePage',
  'peopleAddStaffDrawn',
]

/** Flags whose part sends through another switch's feature. Every other flag's switch has the flag's own name. */
const SWITCH_NAMED: Partial<Record<AcadFlag, string>> = { acadStaffReminders: 'acadStaffMessages', acadLeaveAsk: 'acadStaffSelfLeave', acadBusPages: 'acadTransport', acadTodayFindCover: 'acadCoverAssign' }

/** The server switch an 'internal' flag waits for, or null where the backend has none. A new flag waits for one. */
export function serverSwitchFor(flag: AcadFlag): string | null {
  return NO_SERVER_SWITCH.includes(flag) ? null : (SWITCH_NAMED[flag] ?? flag)
}

/** The server's answer for this school's switches; undefined while it loads and when it fails, which reads as off. */
export type ServerSwitches = Readonly<Record<string, boolean | undefined>> | undefined

export function isAcadFlagOn(
  flag: AcadFlag,
  tenantId: string | undefined,
  internalHashes: readonly string[],
  flags: Readonly<Record<AcadFlag, AcadFlagState>> = ACAD_UI_FLAGS,
  sampleBuild = false,
  switches?: ServerSwitches,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') {
    const needs = serverSwitchFor(flag)
    return isInternalTenant(tenantId, internalHashes) && (needs === null || switches?.[needs] === true)
  }
  // A drawn part with no backend or page behind it: only the mocked capture build, for its sample school.
  if (state === 'sample') return sampleBuild && isInternalTenant(tenantId, internalHashes)
  return false
}
