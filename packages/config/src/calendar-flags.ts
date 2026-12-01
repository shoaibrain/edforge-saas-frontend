/**
 * Frontend rollout flags for the calendar programme (#717, execution plan FL-01).
 *
 * `calendarHomes` gates the new homes (`/calendar`, Academics › Setup › School year and
 * Periods and bells) and the redirects from the old Settings URLs. While it is 'off' every
 * route stays as it is today. States mirror the Academics flags: 'off', 'internal' (tenants
 * listed in VITE_INTERNAL_TENANT_IDS) or 'all'. Non-production builds may override a flag with
 * VITE_CALENDAR_UI_FLAG_OVERRIDES, a JSON map of flag → state; production ignores it.
 */
import type { AcadFlagState } from './acad-flags'

export type CalendarFlagState = AcadFlagState

export const CALENDAR_UI_FLAGS = {
  calendarHomes: 'off',
} as const satisfies Record<string, CalendarFlagState>

export type CalendarFlag = keyof typeof CALENDAR_UI_FLAGS
export type CalendarFlagMap = Readonly<Record<CalendarFlag, CalendarFlagState>>

const STATES: readonly CalendarFlagState[] = ['off', 'internal', 'all']

/** The flag map with dev/e2e overrides applied; unknown flags, states and unreadable JSON are ignored. */
export function withCalendarFlagOverrides(
  raw: string | undefined,
  isProduction: boolean,
  flags: CalendarFlagMap = CALENDAR_UI_FLAGS,
): CalendarFlagMap {
  if (isProduction || !raw) return flags
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return flags
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return flags
  const out: Record<string, CalendarFlagState> = { ...flags }
  for (const [flag, state] of Object.entries(parsed as Record<string, unknown>)) {
    if (flag in flags && STATES.includes(state as CalendarFlagState)) out[flag] = state as CalendarFlagState
  }
  return out as CalendarFlagMap
}

export function isCalendarFlagOn(
  flag: CalendarFlag,
  tenantId: string | undefined,
  internalIds: readonly string[],
  flags: CalendarFlagMap = CALENDAR_UI_FLAGS,
): boolean {
  const state = flags[flag]
  if (state === 'all') return true
  if (state === 'internal') return !!tenantId && internalIds.includes(tenantId)
  return false
}
