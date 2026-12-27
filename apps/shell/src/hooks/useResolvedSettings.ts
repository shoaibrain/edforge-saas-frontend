/**
 * useResolvedSettings — resolves tenant + school settings through the precedence chain.
 *
 * Precedence: School Entity (calendar system only) → Tenant Workspace Settings → SYSTEM_DEFAULTS
 *
 * The time zone comes from the tenant's workspace settings only, the same
 * source the backend's getTenantTimezone reads, so "today" is the same day
 * on screen and on the server. An unknown zone name falls back to UTC on
 * both sides (see SYSTEM_DEFAULTS and the backend's fallback).
 */

import { useMemo } from 'react'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type { WorkspaceSettings, School } from '@edforge/types'

interface UseResolvedSettingsInput {
  workspaceSettings: WorkspaceSettings['regional'] | null
  activeSchool: School | null
}

export function useResolvedSettings({
  workspaceSettings,
  activeSchool,
}: UseResolvedSettingsInput): ResolvedSettings {
  return useMemo(() => {
    const ws = workspaceSettings
    const school = activeSchool

    return {
      ...(!ws && { unread: true }),

      currency:
        ws?.defaultCurrency ?? SYSTEM_DEFAULTS.currency,
      currencyConfigured: !!ws?.defaultCurrency,

      // Not loaded: the UTC default would name yesterday east of UTC, so the device's zone stands in.
      timezone: ws
        ? ws.defaultTimezone ?? SYSTEM_DEFAULTS.timezone
        : Intl.DateTimeFormat().resolvedOptions().timeZone,

      dateFormat:
        ws?.defaultDateFormat ?? SYSTEM_DEFAULTS.dateFormat,

      timeFormat:
        ws?.defaultTimeFormat ?? SYSTEM_DEFAULTS.timeFormat,

      calendarSystem:
        school?.calendarSystem ??
        ws?.defaultCalendarSystem ??
        SYSTEM_DEFAULTS.calendarSystem,

      enableDualDateDisplay:
        ws?.enableDualDateDisplay ?? SYSTEM_DEFAULTS.enableDualDateDisplay,

      numberFormat:
        ws?.defaultNumberFormat ?? SYSTEM_DEFAULTS.numberFormat,

      locale:
        ws?.defaultLocale ?? SYSTEM_DEFAULTS.locale,

      weekStartsOn:
        ws?.defaultWeekStartsOn ?? SYSTEM_DEFAULTS.weekStartsOn,
    }
  }, [workspaceSettings, activeSchool])
}
