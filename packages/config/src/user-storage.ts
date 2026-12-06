/**
 * Every key the app persists in the browser on behalf of the signed-in user
 * (H5, S1-09): unsent roll calls and mark sheets, the onboarding run, the
 * payment-callback cache, wizard drafts and the school someone last worked in.
 * The modules build their keys here, so a sign-out or a switch to another
 * user or tenant can remove all of them with `purgeUserScopedStorage()` and
 * the next person on a shared phone sees none of it.
 *
 * Device settings are not here and survive a purge: theme, language, the
 * debug switch and the chunk-reload guard. Preferences keyed by user id
 * (calendar layers, phone overview cards) are not data and also stay.
 */

/** Unsent roll call: `attendance:<schoolId>:<sectionId>:<date>` (localStorage). */
export const ATTENDANCE_DRAFT_PREFIX = 'attendance:'
export function attendanceDraftKey(schoolId: string, sectionId: string, date: string): string {
  return `${ATTENDANCE_DRAFT_PREFIX}${schoolId}:${sectionId}:${date}`
}

/** Unsaved marks: `exam-marks:<examId>:<examCourseId>:<grade>` (localStorage). */
export const MARK_DRAFT_PREFIX = 'exam-marks:'
export function markDraftKey(examId: string, examCourseId: string, grade: string): string {
  return `${MARK_DRAFT_PREFIX}${examId}:${examCourseId}:${grade}`
}

/** The onboarding run in progress, per tenant (sessionStorage). */
export const ONBOARDING_SESSION_PREFIX = 'edforge-onboarding-'
export function onboardingSessionKey(tenantId: string): string {
  return `${ONBOARDING_SESSION_PREFIX}${tenantId}`
}

/** A cache of the server's "onboarding done", per tenant (localStorage). */
export const ONBOARDING_COMPLETED_PREFIX = 'edforge-onboarding-completed-'
export function onboardingCompletedKey(tenantId: string): string {
  return `${ONBOARDING_COMPLETED_PREFIX}${tenantId}`
}

/** A verified payment-callback result, per checkout session (sessionStorage). */
export const PAYMENT_CALLBACK_PREFIX = 'payment_verified_'
export function paymentCallbackKey(sessionId: string): string {
  return `${PAYMENT_CALLBACK_PREFIX}${sessionId}`
}

/** A wizard's autosaved draft: pass `wizardDraftKey(name)` as `autoSaveKey`. */
export const WIZARD_DRAFT_PREFIX = 'edforge-wizard:'
export function wizardDraftKey(name: string): string {
  return `${WIZARD_DRAFT_PREFIX}${name}`
}

/** The school a user last worked in (localStorage). */
export const ACTIVE_SCHOOL_PREFIX = 'edforge-active-school-'
export function activeSchoolKey(userId: string): string {
  return `${ACTIVE_SCHOOL_PREFIX}${userId}`
}

/** Whose school context this tab resolved (sessionStorage). */
export const SCHOOL_SESSION_KEY = 'edforge-school-session'

/** Every family above, matched by prefix (or by the whole key). */
export const USER_SCOPED_KEY_PREFIXES: readonly string[] = [
  ATTENDANCE_DRAFT_PREFIX,
  MARK_DRAFT_PREFIX,
  ONBOARDING_SESSION_PREFIX, // also covers ONBOARDING_COMPLETED_PREFIX
  ONBOARDING_COMPLETED_PREFIX,
  PAYMENT_CALLBACK_PREFIX,
  WIZARD_DRAFT_PREFIX,
  ACTIVE_SCHOOL_PREFIX,
  SCHOOL_SESSION_KEY,
]

export function isUserScopedKey(key: string): boolean {
  return USER_SCOPED_KEY_PREFIXES.some((p) => key.startsWith(p))
}

function purgeFrom(store: Storage | undefined): string[] {
  if (!store) return []
  const doomed: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key && isUserScopedKey(key)) doomed.push(key)
  }
  for (const key of doomed) store.removeItem(key)
  return doomed
}

function storage(name: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window[name]
  } catch {
    return undefined // storage blocked (private mode, sandboxed frame)
  }
}

/**
 * Remove every user-scoped key from localStorage and sessionStorage. Returns
 * the keys removed. Never throws: a blocked store is skipped.
 */
export function purgeUserScopedStorage(): string[] {
  const removed: string[] = []
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      removed.push(...purgeFrom(storage(name)))
    } catch {
      // a store that refuses access mid-scan: leave it
    }
  }
  return removed
}
