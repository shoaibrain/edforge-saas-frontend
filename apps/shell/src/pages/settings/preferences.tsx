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
 */

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { Button, SegmentedControl, Select } from '@edforge/ui'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeStore, type Theme } from '@/stores/theme.store'
import { useShell, useSettings } from '@/lib/shell-context'
import { usePreferencesQuery, useSaveLanguage } from '@/hooks/useLanguagePreference'
import { preferencesKey } from '@/lib/settings/language'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { workSchoolIds } from '@/lib/shell-people'
import { LanguagePicker } from '@/components/settings/LanguagePicker'
import { SettingsCard, SettingsFrame, SettingsRow, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { usersService, type NotificationCategorySettings, type UpdatePreferencesDto } from '@/services/users.service'

const DATE_ORDERS = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'] as const
const CLOCKS = ['24h', '12h'] as const

const notificationsCardEnabled = () => import.meta.env.PUBLIC_SETTINGS_NOTIFICATIONS === 'true'

/**
 * Now, on the workspace clock. date-utils has no 12/24-hour option, so this is
 * Intl; a zone name the server accepted but the browser doesn't know falls
 * back to the device's zone rather than failing the page.
 */
function clockExample(language: string, timeFormat: '12h' | '24h', timeZone: string): string {
  const options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: timeFormat === '12h' }
  const locale = language === 'ne' ? 'ne-NP-u-nu-deva' : 'en-GB'
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(new Date())
  }
}

const TOPICS = ['announcements', 'attendance', 'grades', 'messages', 'calendar', 'billing'] as const satisfies readonly (keyof NotificationCategorySettings)[]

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
                      ? 'h-8 rounded-full border border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] px-3 text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]'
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
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const { theme, setTheme } = useThemeStore()
  const { availableSchools } = useShell()
  const settings = useSettings()
  const saveLanguage = useSaveLanguage()
  const preferences = usePreferencesQuery()
  const [saved, setSaved] = useState(false)

  const save = useMutation({
    mutationFn: (dto: UpdatePreferencesDto) => usersService.updatePreferences(user!.id, dto),
    onSuccess: (next) => {
      queryClient.setQueryData(preferencesKey(user?.id), next)
      setSaved(true)
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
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
  const dateFormat = (DATE_ORDERS as readonly string[]).includes(preferences.data?.dateFormat ?? '') ? preferences.data!.dateFormat : 'MM/DD/YYYY'
  const timeFormat = preferences.data?.timeFormat ?? '12h'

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
          <SettingsRow
            title={t('preferences.page.dateOrder')}
            description={t('preferences.page.dateOrderSub', { today: todayShown })}
            action={
              <SegmentedControl
                aria-label={t('preferences.page.dateOrder')}
                value={dateFormat}
                onChange={(next) => write({ dateFormat: next })}
                tabs={DATE_ORDERS.map((id) => ({ id, label: id }))}
              />
            }
          />
          <SettingsRow
            title={t('preferences.page.clock')}
            description={t('preferences.page.clockSub', { time: clockShown })}
            action={
              <SegmentedControl
                aria-label={t('preferences.page.clock')}
                value={timeFormat}
                onChange={(next) => write({ timeFormat: next as '12h' | '24h' })}
                tabs={CLOCKS.map((id) => ({ id, label: t(`preferences.page.clocks.${id}`) }))}
              />
            }
          />
          <SettingsRow
            title={t('preferences.page.startIn')}
            description={t('preferences.page.startInSub')}
            action={
              <Select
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
        </div>
      </SettingsCard>

      {notificationsCardEnabled() && <NotificationsCard save={write} />}
    </SettingsFrame>
  )
}
