/**
 * Preferences (/settings/preferences): Appearance, Language, Date order,
 * Clock and Start in. Each row saves as it changes.
 *
 * Date order and clock: the server pre-fills MM/DD/YYYY and 12h on first
 * read, so a saved value can't be told from a default (BA13). The rows save
 * the person's choice, and the examples show the workspace's format, which
 * still wins on screen.
 *
 * Notifications: behind PUBLIC_SETTINGS_NOTIFICATIONS, off until delivery
 * exists (D4, BA6).
 *
 * Phones get the grouped screen in `phone/PhonePreferences` (G2).
 */

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { featureSwitchesQuery, switchIsOn } from '@edforge/api-client/features'
import { showErrorToast } from '@/components/RequestIdRef'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { Button, NativeSelect, SegmentedControl, Switch, useBreakpoint } from '@edforge/ui'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeStore, type Contrast, type Theme } from '@/stores/theme.store'
import { useShell, useSettings } from '@/lib/shell-context'
import { usePreferencesQuery, useSaveLanguage } from '@/hooks/useLanguagePreference'
import { preferencesKey } from '@/lib/settings/language'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { workSchoolIds } from '@/lib/shell-people'
import { LanguagePicker } from '@/components/settings/LanguagePicker'
import { SettingsCard, SettingsFrame, SettingsRow, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { usersService, type UpdatePreferencesDto } from '@/services/users.service'
import { clockExample, notificationsCardEnabled, TOPICS } from '@/lib/settings/preferences'
import { PhonePreferences } from './phone/PhonePreferences'

function NotificationsCard({ save }: { save: (dto: UpdatePreferencesDto) => void }) {
  const { t } = useTranslation('settings')
  const { data } = usePreferencesQuery()
  const channels = data?.notifications.channels
  const categories = data?.notifications.categories
  if (!channels || !categories) return null
  const digest = channels.email.enabled ? (channels.email.digest === 'daily' ? 'daily' : 'immediate') : 'off'
  const setDigest = (next: string) =>
    save({
      notifications: {
        channels: { ...channels, email: { enabled: next !== 'off', digest: next === 'daily' ? 'daily' : 'immediate' } },
        categories,
      },
    })
  const toggleTopic = (topic: (typeof TOPICS)[number]) =>
    save({ notifications: { channels, categories: { ...categories, [topic]: !categories[topic], security: true } } })

  return (
    <SettingsCard title={t('preferences.page.notifications.title')} description={t('preferences.page.notifications.sub')}>
      <div>
        <SettingsRow
          title={t('preferences.page.notifications.email')}
          description={t(`preferences.page.notifications.email_${digest}`)}
          action={
            <SegmentedControl
              aria-label={t('preferences.page.notifications.email')}
              value={digest}
              onChange={setDigest}
              tabs={['immediate', 'daily', 'off'].map((id) => ({ id, label: t(`preferences.page.notifications.digest.${id}`) }))}
            />
          }
        />
        <SettingsRow
          stacked
          title={t('preferences.page.notifications.topics')}
          description={t('preferences.page.notifications.topicsSub')}
          action={
            <span role="group" aria-label={t('preferences.page.notifications.topics')} className="flex flex-wrap gap-1.5">
              {TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={categories[topic]}
                  onClick={() => toggleTopic(topic)}
                  className={
                    categories[topic]
                      ? 'h-8 rounded-full border border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] px-3 text-sm font-semibold text-[rgb(var(--tint-ink))]'
                      : 'h-8 rounded-full border border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] px-3 text-sm font-medium text-[rgb(var(--text-secondary))]'
                  }
                >
                  {t(`preferences.page.notifications.topic.${topic}`)}
                </button>
              ))}
            </span>
          }
        />
      </div>
    </SettingsCard>
  )
}

export default function PreferencesPage() {
  const layout = useBreakpoint()
  return layout === 'phone' ? <PhonePreferences /> : <DesktopPreferences />
}

function DesktopPreferences() {
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { theme, setTheme, contrast, setContrast } = useThemeStore()
  const { availableSchools } = useShell()
  const settings = useSettings()
  const saveLanguage = useSaveLanguage()
  const preferences = usePreferencesQuery()
  const [saved, setSaved] = useState(false)
  const devicePrefs = switchIsOn(useQuery(featureSwitchesQuery()).data, 'acadMessagePrefs')

  const save = useMutation({
    mutationFn: (dto: UpdatePreferencesDto) => usersService.updatePreferences(user!.id, dto),
    onSuccess: (next) => {
      queryClient.setQueryData(preferencesKey(user?.id), next)
      setSaved(true)
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
  const write = (dto: UpdatePreferencesDto) => save.mutate(dto)

  if (preferences.isPending) return <SettingsSkeleton rows={5} className="mx-auto max-w-4xl px-7 py-6" />
  if (preferences.isError) {
    return (
      <SettingsFrame title={t('preferences.title')} width="narrow">
        <SettingsCard title={t('preferences.page.loadFailed')} description={serverErrorMessage(preferences.error, t)}>
          <Button variant="outline" className="self-start" onClick={() => void preferences.refetch()}>
            {t('common.tryAgain')}
          </Button>
        </SettingsCard>
      </SettingsFrame>
    )
  }

  const language = normalizePlatformLanguage(i18n.language)
  const today = schoolToday(settings.timezone)
  const todayShown = formatSchoolDate(today, 'numeric', { calendar: settings.calendarSystem, dateFormat: settings.dateFormat, language, secondary: true })
  const clockShown = clockExample(language, settings.timeFormat, settings.timezone)
  const startOptions = (user?.globalRole === 'TenantAdmin' ? availableSchools : availableSchools.filter((s) => user && workSchoolIds(user).includes(s.id))).map(
    (s) => ({ value: s.id, label: s.name }),
  )

  return (
    <SettingsFrame title={t('preferences.title')} lead={t('preferences.page.lead')} width="narrow">
      <SettingsCard label={t('preferences.page.cardLabel')} footer={saved ? t('preferences.page.saved') : t('preferences.page.savesAsYouGo')}>
        <div>
          <SettingsRow
            title={t('preferences.appearance')}
            description={t(`preferences.page.appearance.${theme}`)}
            action={
              <SegmentedControl
                aria-label={t('preferences.appearance')}
                value={theme}
                onChange={(next) => {
                  setTheme(next as Theme)
                  write({ theme: next as Theme })
                }}
                tabs={[
                  { id: 'light', label: t('preferences.themeLight') },
                  { id: 'dark', label: t('preferences.themeDark') },
                  { id: 'system', label: t('preferences.page.thisDevice') },
                ]}
              />
            }
          />
          <SettingsRow
            title={t('preferences.contrast')}
            description={`${t(`preferences.page.contrast.${contrast}`)} ${t('preferences.page.savedOnDevice')}`}
            action={
              <SegmentedControl
                aria-label={t('preferences.contrast')}
                value={contrast}
                onChange={(next) => setContrast(next as Contrast)}
                tabs={[
                  { id: 'standard', label: t('preferences.contrastStandard') },
                  { id: 'more', label: t('preferences.contrastMore') },
                  { id: 'system', label: t('preferences.page.thisDevice') },
                ]}
              />
            }
          />
          <SettingsRow
            title={t('preferences.language')}
            description={<span lang={language}>{t('preferences.page.languageSub')}</span>}
            action={
              <LanguagePicker
                label={t('preferences.language')}
                value={language}
                onChange={(next) => saveLanguage(next, () => setSaved(true))}
              />
            }
          />
          {/* W3: until dates and times can follow the person (BA13), these show the organization's format, read-only. */}
          <SettingsRow
            title={t('preferences.page.dateOrder')}
            description={t('preferences.page.dateOrderOrg', { today: todayShown })}
            action={<span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{settings.dateFormat}</span>}
          />
          <SettingsRow
            title={t('preferences.page.clock')}
            description={t('preferences.page.clockOrg', { time: clockShown })}
            action={<span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t(`preferences.page.clocks.${settings.timeFormat === '24h' ? '24h' : '12h'}`)}</span>}
          />
          <SettingsRow
            title={t('preferences.page.startIn')}
            description={t('preferences.page.startInSub')}
            action={
              <NativeSelect
                aria-label={t('preferences.page.startIn')}
                className="min-w-60"
                // No "none" choice: the server's way to clear it isn't known, and an empty body would only look saved.
                value={preferences.data?.defaultSchoolId ?? null}
                placeholder={t('preferences.page.noDefault')}
                onChange={(next) => next && write({ defaultSchoolId: next })}
                options={startOptions}
              />
            }
          />
          <SettingsRow
            title={t('preferences.page.presence.title')}
            description={preferences.data?.hidePresence ? t('preferences.page.presence.hidden') : t('preferences.page.presence.description')}
            action={
              <Switch
                aria-label={t('preferences.page.presence.title')}
                checked={!preferences.data?.hidePresence}
                onChange={(show) => write({ hidePresence: !show })}
              />
            }
          />
        </div>
      </SettingsCard>

      {devicePrefs && (
        <SettingsCard label={t('notificationSettings.title')}>
          <SettingsRow
            title={t('notificationSettings.title')}
            description={t('notificationSettings.entry')}
            action={
              <Link to="/settings/preferences" search={{ view: 'notifications' } as never} className="inline-flex min-h-11 items-center text-sm font-semibold text-[rgb(var(--tint-ink))]">
                {t('notificationSettings.open')}
              </Link>
            }
          />
        </SettingsCard>
      )}

      {notificationsCardEnabled() && <NotificationsCard save={write} />}
    </SettingsFrame>
  )
}
