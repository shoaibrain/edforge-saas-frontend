/**
 * School Context Channel
 *
 * Cross-module broadcasting utility for school context changes.
 * Uses `CustomEvent` on `window` so that independent Zustand store
 * instances (Shell + every MFE) stay in sync without polling cookies.
 *
 * No React dependency — pure DOM APIs.
 */

import type { ResolvedSettings } from './resolved-settings'

// ============================================================================
// TYPES
// ============================================================================

export interface SchoolContextPayload {
  schoolId: string | null
  schoolStatus: string | null
  tenantId?: string | null
  resolvedSettings?: ResolvedSettings
  /**
   * Tenant archetype (PABSON | GENERIC | …). Used by region-aware UI
   * components (e.g., AddressFields, PhoneInput in Sprint A) to decide
   * which form variant to render. Optional for backwards-compat: legacy
   * payloads without archetype get treated as GENERIC by consumers.
   */
  archetype?: string | null
  /**
   * Tenant country (ISO-3166 alpha-3, e.g., 'NPL' | 'USA'). Country
   * fallback when archetype isn't authoritative — e.g., a GENERIC
   * archetype tenant operating in Nepal still gets Nepal-shaped forms.
   */
  country?: string | null
}

// ============================================================================
// CONSTANTS
// ============================================================================

const EVENT_NAME = 'edforge:school-changed'

// ============================================================================
// BROADCAST
// ============================================================================

/**
 * Dispatch a school-change event that all MFE listeners will receive.
 * Called by the Shell's `setActiveSchoolId` action.
 *
 * Merge semantics: schoolId/schoolStatus always take the new values, but
 * omitted optional fields (resolvedSettings, tenantId, archetype, country)
 * retain the last-broadcast values instead of being blanked. The shell has
 * two broadcast sources — the store actions (schoolId/status only) and the
 * shell-context effect (full payload with settings) — and a store broadcast
 * landing after the settings-ful one must not clobber the settings an MFE
 * reads synchronously at mount. Settings therefore persist across a school
 * switch until the shell's follow-up settings-ful broadcast lands.
 */
export function broadcastSchoolChange(
  schoolId: string | null,
  schoolStatus: string | null,
  resolvedSettings?: ResolvedSettings,
  tenantId?: string | null,
  archetype?: string | null,
  country?: string | null,
): void {
  _lastPayload = {
    schoolId,
    schoolStatus,
    tenantId: tenantId ?? _lastPayload.tenantId,
    resolvedSettings: resolvedSettings ?? _lastPayload.resolvedSettings,
    archetype: archetype ?? _lastPayload.archetype,
    country: country ?? _lastPayload.country,
  }
  window.dispatchEvent(
    new CustomEvent<SchoolContextPayload>(EVENT_NAME, {
      detail: { ..._lastPayload },
    }),
  )
}

// ============================================================================
// SYNCHRONOUS READ
// ============================================================================

/**
 * Last-known payload, updated on every broadcast.
 * Allows MFEs to read the current school context synchronously at bootstrap
 * without waiting for a CustomEvent or parsing the cookie themselves.
 */
let _lastPayload: SchoolContextPayload = { schoolId: null, schoolStatus: null }

/**
 * Read the current school context synchronously.
 * Safe to call at any point — returns the last broadcast value.
 * If no broadcast has occurred yet, returns { schoolId: null, schoolStatus: null }.
 *
 * @example
 * // In MFE bootstrap or layout mount:
 * const { schoolId } = getSchoolContext()
 * if (schoolId) store.setActiveSchoolId(schoolId)
 */
export function getSchoolContext(): Readonly<SchoolContextPayload> {
  return _lastPayload
}

/**
 * Blank the retained payload (no event dispatched). Called on logout so a
 * signed-out-without-reload session (Amplify signedOut event) cannot leak
 * the previous tenant's settings into the next user's synchronous reads.
 * Also the test-isolation seam for the merge semantics above.
 */
export function resetSchoolContext(): void {
  _lastPayload = { schoolId: null, schoolStatus: null }
}

// ============================================================================
// SUBSCRIBE
// ============================================================================

/**
 * Register a listener for school-change events.
 * Returns an unsubscribe function.
 *
 * @example
 * const unsub = onSchoolChange(({ schoolId }) => store.setActiveSchoolId(schoolId))
 * // later…
 * unsub()
 */
export function onSchoolChange(
  callback: (payload: SchoolContextPayload) => void,
): () => void {
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<SchoolContextPayload>).detail
    callback(detail)
  }

  window.addEventListener(EVENT_NAME, handler)
  return () => window.removeEventListener(EVENT_NAME, handler)
}

// ============================================================================
// CROSS-ROOT NAVIGATION (#717 rule P10, HIG spec §11.1 part c)
// ============================================================================

const NAVIGATE_EVENT = 'edforge:navigate'

export interface AppNavigation {
  /** An app path with its search and hash: `/settings`, `/academics/students/s-1?tab=fees`. */
  to: string
  replace?: boolean
}

/**
 * Go to a path another root owns (shell ↔ remote, remote ↔ remote). A remote's
 * own router would prefix its basepath, and `window.location.href` reloads the
 * app; the shell's router does neither. With no shell listening (a remote run
 * on its own), the browser loads the path.
 */
export function navigateApp(to: string, options: { replace?: boolean } = {}): void {
  const event = new CustomEvent<AppNavigation>(NAVIGATE_EVENT, {
    detail: { to, replace: options.replace },
    cancelable: true,
  })
  const handled = !window.dispatchEvent(event)
  if (handled) return
  if (options.replace) window.location.replace(to)
  else window.location.assign(to)
}

/**
 * Click handler for an `<a href>` to another root: a plain click goes through
 * `navigateApp`; a click that asks for a new tab or window keeps the browser's
 * own behaviour.
 */
export function appLinkClick(to: string) {
  return (event: {
    button: number
    metaKey: boolean
    ctrlKey: boolean
    shiftKey: boolean
    altKey: boolean
    defaultPrevented: boolean
    preventDefault: () => void
  }): void => {
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigateApp(to)
  }
}

/** The shell's side: take every `navigateApp` call. Returns the unsubscribe. */
export function onNavigateApp(callback: (navigation: AppNavigation) => void): () => void {
  const handler = (e: Event) => {
    e.preventDefault()
    callback((e as CustomEvent<AppNavigation>).detail)
  }
  window.addEventListener(NAVIGATE_EVENT, handler)
  return () => window.removeEventListener(NAVIGATE_EVENT, handler)
}
