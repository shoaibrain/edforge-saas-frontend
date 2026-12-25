/**
 * Preferences on a phone (G2, #717 plan §4 A1): a focused screen that saves
 * as it changes.
 * - Appearance (Light / Dark / This device) and Language, each a 44px
 *   segmented control with its line under it.
 * - Dates and school: date order and clock as plain rows (the organization
 *   sets them), Start in through a picker sheet.
 * - Notifications (behind PUBLIC_SETTINGS_NOTIFICATIONS): email as a
 *   segmented control, and "Tell me about" pushing `?view=topics`, one switch
 *   per topic.
 * Reads the person's preferences once, as desktop does.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { featureSwitchesQuery, switchIsOn } from '@edforge/api-client/features'
import { showErrorToast } from '@/components/RequestIdRef'
import { LANGUAGE_LABELS, normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { GroupedList, ListRow, MobilePageFrame, PickerSheet, SegmentedControl, Switch, useAccountBack } from '@edforge/ui'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeStore, type Contrast, type Theme } from '@/stores/theme.store'
import { useShell, useSettings } from '@/lib/shell-context'
import { usePreferencesQuery, useSaveLanguage } from '@/hooks/useLanguagePreference'
import { preferencesKey } from '@/lib/settings/language'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { clockExample, notificationsCardEnabled, TOPICS } from '@/lib/settings/preferences'
import { workSchoolIds } from '@/lib/shell-people'
import { usersService, type UpdatePreferencesDto } from '@/services/users.service'
import { useBack, useSettingsBack } from './shared'

const FILL = 'flex w-full [&>button]:flex-1'

function useWritePreferences(onSaved: () => void) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (dto: UpdatePreferencesDto) => usersService.updatePreferences(user!.id, dto),
    onSuccess: (next) => {
      queryClient.setQueryData(preferencesKey(user?.id), next)
      onSaved()
    },
    onError: (err: unknown) => showErrorToast(serverErrorMessage(err, t), err),
  })
  return (dto: UpdatePreferencesDto) => save.mutate(dto)
}

/** A control row: label, a full-width control, and its line under it. */
function ControlItem({ label, line, children }: { label: string; line: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <span className="text-base text-[rgb(var(--text-primary))]">{label}</span>
      {children}
      <span className="text-sm text-[rgb(var(--text-secondary))]">{line}</span>
    </li>
  )
}

export function PhonePreferences() {
  const search = useSearch({ strict: false }) as { view?: string }
  return search.view === 'topics' && notificationsCardEnabled() ? <PhoneTopics /> : <PhonePreferencesList />
}

function PhonePreferencesList() {
  const { t, i18n } = useTranslation('settings')
  const navigate = useNavigate()
  const devicePrefs = switchIsOn(useQuery(featureSwitchesQuery()).data, 'acadMessagePrefs')
  const user = useAuthStore((s) => s.user)
  const { theme, setTheme, contrast, setContrast } = useThemeStore()
  const { availableSchools } = useShell()
  const settings = useSettings()
  const saveLanguage = useSaveLanguage()
  const preferences = usePreferencesQuery()
  const back = useAccountBack(useSettingsBack())
  const [saved, setSaved] = useState(false)
  const [picking, setPicking] = useState(false)
  // The tapped language, shown at once while its strings load (L-15); it lapses when i18n moves.
  const [pickedLanguage, setPickedLanguage] = useState<{ from: string; to: SupportedLanguage } | null>(null)
  const write = useWritePreferences(() => setSaved(true))

  const language = normalizePlatformLanguage(i18n.language)
  const languageShown = pickedLanguage?.from === language ? pickedLanguage.to : language
  const today = schoolToday(settings.timezone)
  const todayShown = formatSchoolDate(today, 'medium', { calendar: settings.calendarSystem, language })
  const clock = settings.timeFormat === '24h' ? '24h' : '12h'
  const startOptions = (user?.globalRole === 'TenantAdmin' ? availableSchools : availableSchools.filter((s) => user && workSchoolIds(user).includes(s.id))).map(
    (s) => ({ value: s.id, label: s.name }),
  )
  const startIn = preferences.data?.defaultSchoolId ?? null
  const notifications = notificationsCardEnabled() ? preferences.data?.notifications : undefined
  const channels = notifications?.channels
  const categories = notifications?.categories
  const digest = channels ? (channels.email.enabled ? (channels.email.digest === 'daily' ? 'daily' : 'immediate') : 'off') : 'off'
  const onTopics = categories ? TOPICS.filter((topic) => categories[topic]) : []

  return (
    <MobilePageFrame
      chrome="pushed"
      hideTabBar
      back={back}
      title={t('preferences.title')}
      titleDisplay="hidden"
      subtitle={saved ? t('preferences.page.saved') : t('preferences.page.savesAsYouGo')}
      state={preferences.isPending ? 'loading' : preferences.isError ? 'error' : 'ready'}
      errorTitle={t('preferences.page.loadFailed')}
      onRetry={() => void preferences.refetch()}
    >
      <GroupedList aria-label={t('preferences.page.cardLabel')}>
        <ControlItem label={t('preferences.appearance')} line={t(`preferences.page.appearance.${theme}`)}>
          <SegmentedControl
            aria-label={t('preferences.appearance')}
            className={FILL}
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
        </ControlItem>
        <ControlItem label={t('preferences.contrast')} line={`${t(`preferences.page.contrast.${contrast}`)} ${t('preferences.page.savedOnDevice')}`}>
          <SegmentedControl
            aria-label={t('preferences.contrast')}
            className={FILL}
            value={contrast}
            onChange={(next) => setContrast(next as Contrast)}
            tabs={[
              { id: 'standard', label: t('preferences.contrastStandard') },
              { id: 'more', label: t('preferences.contrastMore') },
              { id: 'system', label: t('preferences.page.thisDevice') },
            ]}
          />
        </ControlItem>
        <ControlItem label={t('preferences.language')} line={<span lang={language}>{t('preferences.page.languageSub')}</span>}>
          <SegmentedControl
            aria-label={t('preferences.language')}
            className={FILL}
            value={languageShown}
            onChange={(next) => {
              setPickedLanguage({ from: language, to: next as SupportedLanguage })
              saveLanguage(next as SupportedLanguage, () => setSaved(true))
            }}
            tabs={(['en', 'ne'] as const).map((id) => ({ id, label: <span lang={id}>{LANGUAGE_LABELS[id]}</span> }))}
          />
        </ControlItem>
      </GroupedList>

      <GroupedList header={t('preferences.phone.datesHeader')} footer={t('preferences.phone.orgSets')}>
        <ListRow title={t('preferences.page.dateOrder')} value={todayShown} />
        <ListRow
          title={t('preferences.page.clock')}
          value={`${t(`preferences.page.clocks.${clock}`)} · ${clockExample(language, clock, settings.timezone)}`}
        />
        <ListRow
          title={t('preferences.page.startIn')}
          value={startOptions.find((o) => o.value === startIn)?.label ?? t('preferences.page.noDefault')}
          onPress={() => setPicking(true)}
        />
      </GroupedList>

      {channels && categories && (
        <GroupedList header={t('preferences.page.notifications.title')} footer={t('preferences.page.notifications.topicsSub')}>
          <ControlItem label={t('preferences.page.notifications.email')} line={t(`preferences.page.notifications.email_${digest}`)}>
            <SegmentedControl
              aria-label={t('preferences.page.notifications.email')}
              className={FILL}
              value={digest}
              onChange={(next) =>
                write({
                  notifications: {
                    channels: { ...channels, email: { enabled: next !== 'off', digest: next === 'daily' ? 'daily' : 'immediate' } },
                    categories,
                  },
                })
              }
              tabs={['immediate', 'daily', 'off'].map((id) => ({ id, label: t(`preferences.page.notifications.digest.${id}`) }))}
            />
          </ControlItem>
          <ListRow
            title={t('preferences.page.notifications.topics')}
            value={
              onTopics.length === 0
                ? t('preferences.phone.topicsNone')
                : onTopics.length === 1
                  ? t(`preferences.page.notifications.topic.${onTopics[0]}`)
                  : t('preferences.phone.topicsSummary', { first: t(`preferences.page.notifications.topic.${onTopics[0]}`), count: onTopics.length - 1 })
            }
            href="/settings/preferences?view=topics"
            onPress={() => void navigate({ to: '/settings/preferences', search: { view: 'topics' } as never })}
          />
        </GroupedList>
      )}

      {devicePrefs && (
        <GroupedList aria-label={t('notificationSettings.title')}>
          <ListRow
            title={t('notificationSettings.title')}
            href="/settings/preferences?view=notifications"
            onPress={() => void navigate({ to: '/settings/preferences', search: { view: 'notifications' } as never })}
          />
        </GroupedList>
      )}

      <PickerSheet
        open={picking}
        onClose={() => setPicking(false)}
        title={t('preferences.page.startIn')}
        description={t('preferences.page.startInSub')}
        options={startOptions}
        value={startIn}
        // No "none" choice: the server's way to clear it isn't known, and an empty body would only look saved.
        onSelect={(next) => write({ defaultSchoolId: next })}
      />
    </MobilePageFrame>
  )
}

/** "Tell me about": one switch per topic. Sign-in alerts always come. */
function PhoneTopics() {
  const { t } = useTranslation('settings')
  const { data, isPending, isError, refetch } = usePreferencesQuery()
  const back = useBack(t('preferences.title'), '/settings/preferences', {})
  const write = useWritePreferences(() => undefined)
  const channels = data?.notifications.channels
  const categories = data?.notifications.categories

  return (
    <MobilePageFrame
      chrome="pushed"
      hideTabBar
      back={back}
      title={t('preferences.page.notifications.topics')}
      titleDisplay="hidden"
      state={isPending ? 'loading' : isError ? 'error' : 'ready'}
      errorTitle={t('preferences.page.loadFailed')}
      onRetry={() => void refetch()}
    >
      {channels && categories && (
        <GroupedList aria-label={t('preferences.page.notifications.topics')} footer={t('preferences.page.notifications.topicsSub')}>
          {TOPICS.map((topic) => (
            <ListRow
              key={topic}
              title={t(`preferences.page.notifications.topic.${topic}`)}
              control={
                <Switch
                  aria-label={t(`preferences.page.notifications.topic.${topic}`)}
                  checked={categories[topic]}
                  onChange={(on) => write({ notifications: { channels, categories: { ...categories, [topic]: on, security: true } } })}
                />
              }
            />
          ))}
        </GroupedList>
      )}
    </MobilePageFrame>
  )
}
