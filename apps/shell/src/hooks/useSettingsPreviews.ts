/**
 * Live value previews for the Settings rows (#711 HIG Settings).
 *
 * Each preview reads the query its page already owns (same key, same cache),
 * so opening a row is a cache hit, not a second fetch. A preview is fetched
 * only when its row is visible; the current term is read from the cache only.
 */
import { useQuery } from '@tanstack/react-query'
import { academicYearLabel, localDigits, schoolToday } from '@edforge/date-utils'
import { LANGUAGE_LABELS, normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useThemeStore } from '../stores/theme.store'
import { useShell, useSettings } from '../lib/shell-context'
import { roleLineOf } from '../lib/shell-people'
import { termNumberOn, termsFromPeriods, type PeriodLike } from '../lib/settings/school-year'
import { isTotpOn, useMfaPreference } from './useMfa'
import { useHomeAcademicYear } from './useHomeData'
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
  const settings = useSettings()
  const language = i18n.language

  const mfa = useMfaPreference()
  const year = useHomeAcademicYear(visible.has('school-year') ? activeSchoolId : null).data
  const periods = useQuery<PeriodLike[]>({ queryKey: ['grading-periods', activeSchoolId, year?.yearId ?? ''], enabled: false }).data
  const policy = useSchoolAttendancePolicy(visible.has('school-attendance') ? activeSchoolId ?? undefined : undefined).data

  const previews: Partial<Record<string, SettingsPreview>> = {}
  if (user) previews['my-account'] = { text: roleLineOf(user, activeSchoolId, activeSchool?.name, tNav) }
  previews.preferences = { text: `${t(`root.theme.${theme}`)} · ${LANGUAGE_LABELS[normalizePlatformLanguage(language)]}` }
  if (mfa.isSuccess) {
    previews.security = isTotpOn(mfa.data) ? { text: t('root.preview.twoStepOn') } : { text: t('root.preview.twoStepOff'), tone: 'warning' }
  }
  if (year) {
    const label = localDigits(academicYearLabel(year, settings.calendarSystem) || year.name, language)
    const term = periods ? termNumberOn(termsFromPeriods(periods), schoolToday(settings.timezone)) : null
    previews['school-year'] = { text: term ? t('root.preview.yearTerm', { year: label, term: localDigits(String(term), language) }) : label }
  }
  if (policy?.effectiveMode) previews['school-attendance'] = { text: t(`schoolPages.attendance.modes.${policy.effectiveMode}.label`) }
  if (workspaceSettings) {
    const calendar = workspaceSettings.defaultCalendarSystem === 'bikram_sambat' ? t('root.preview.calendarBS') : t('root.preview.calendarAD')
    previews['workspace-settings'] = { text: `${workspaceSettings.defaultCurrency} · ${workspaceSettings.defaultTimezone} · ${calendar}` }
  }
  if (availableSchools.length > 0) previews.organization = { text: t('root.preview.schools', { count: availableSchools.length }) }
  return previews
}
