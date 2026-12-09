/**
 * Live value previews for the Settings rows (#711 HIG Settings).
 *
 * Each preview reads the query its page already owns (same key, same cache),
 * so opening a row is a cache hit, not a second fetch. A preview is fetched
 * only when its row is visible. The school year is no longer a Settings row
 * (S2-12), so it has no preview.
 */
import { LANGUAGE_LABELS, normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useThemeStore } from '../stores/theme.store'
import { useShell } from '../lib/shell-context'
import { roleLineOf } from '../lib/shell-people'
import { timezoneName } from '../lib/settings/timezone-names'
import { isTotpOn, useMfaPreference } from './useMfa'
import { useSchoolAttendancePolicy } from './useAttendancePolicy'

export interface SettingsPreview {
  text: string
  tone?: 'warning'
}

export function useSettingsPreviews(visible: ReadonlySet<string>): Partial<Record<string, SettingsPreview>> {
  const { t, i18n } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const theme = useThemeStore((s) => s.theme)
  const { activeSchool, availableSchools, workspaceSettings } = useShell()
  const language = i18n.language

  const mfa = useMfaPreference()
  const policy = useSchoolAttendancePolicy(visible.has('school-attendance') ? activeSchoolId ?? undefined : undefined).data

  const previews: Partial<Record<string, SettingsPreview>> = {}
  if (user) previews['my-account'] = { text: roleLineOf(user, activeSchoolId, activeSchool?.name, tNav) }
  previews.preferences = { text: `${t(`root.theme.${theme}`)} · ${LANGUAGE_LABELS[normalizePlatformLanguage(language)]}` }
  if (mfa.isSuccess) {
    previews.security = isTotpOn(mfa.data) ? { text: t('root.preview.twoStepOn') } : { text: t('root.preview.twoStepOff'), tone: 'warning' }
  }
  if (policy?.effectiveMode) previews['school-attendance'] = { text: t(`schoolPages.attendance.modes.${policy.effectiveMode}.label`) }
  if (workspaceSettings) {
    previews['workspace-settings'] = { text: `${workspaceSettings.defaultCurrency} · ${timezoneName(workspaceSettings.defaultTimezone, t)}` }
  }
  if (availableSchools.length > 0) previews.organization = { text: t('root.preview.schools', { count: availableSchools.length }) }
  return previews
}
