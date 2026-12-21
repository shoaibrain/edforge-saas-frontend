/**
 * Workspace on a phone (G6, #717 plan §4 A1): currency, dates and numbers for
 * every school, as grouped rows.
 * - Locked: currency, time zone, main calendar and school week, each with a
 *   one-line reason, its value and a lock. Before the first school year
 *   opens they are still changeable here, through picker sheets.
 * - You can change: language, date order, clock and number grouping open
 *   picker sheets; the second calendar is a switch.
 * - A save bar appears once something changed; the change applies to every
 *   school.
 * Same read and save as desktop (`useWorkspaceForm`).
 */
import { useState } from 'react'
import { Lock } from 'lucide-react'
import { usePermissionCheck } from '@edforge/abac'
import { LANGUAGE_LABELS, normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { GroupedList, InlineAlert, ListRow, MobilePageFrame, PickerSheet, StickySaveBar, Switch, type ChoiceOption } from '@edforge/ui'
import { formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useShell, useTenant } from '@/lib/shell-context'
import { useFieldLockState, type FieldLockState } from '@/hooks/useFieldLockState'
import { countedSchools } from '@/lib/settings/school-count'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { timezoneName } from '@/lib/settings/timezone-names'
import { constrainOptionsByArchetype } from '../archetype-options'
import { CALENDARS, CURRENCIES, DATE_ORDERS, savedCurrencyOption, LOCALE_OF, TIMEZONES, WEEK_STARTS, useWorkspaceForm, type Regional } from '../workspace-form'
import { useSettingsBack } from './shared'

type Picking = 'defaultCurrency' | 'defaultTimezone' | 'defaultCalendarSystem' | 'defaultWeekStartsOn' | 'defaultLocale' | 'defaultDateFormat' | 'defaultTimeFormat' | 'defaultNumberFormat'

const GROUPING: Record<string, string> = { south_asian: '1,00,000', international: '100,000' }

function Locked({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      {value}
      <Lock aria-hidden="true" className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" />
    </span>
  )
}

export function PhoneWorkspace() {
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const checkPermission = usePermissionCheck()
  const { tenantName, archetype, country } = useTenant()
  const { availableSchools, schoolsLoadFailed } = useShell()
  const back = useSettingsBack()
  const locks: Record<'defaultCurrency' | 'defaultTimezone' | 'defaultCalendarSystem' | 'defaultWeekStartsOn', FieldLockState> = {
    defaultCurrency: useFieldLockState('regional.defaultCurrency'),
    defaultTimezone: useFieldLockState('regional.defaultTimezone'),
    defaultCalendarSystem: useFieldLockState('regional.defaultCalendarSystem'),
    defaultWeekStartsOn: useFieldLockState('regional.defaultWeekStartsOn'),
  }
  const { query, form, setForm, saved, save, patch, changes } = useWorkspaceForm()
  const [picking, setPicking] = useState<Picking | null>(null)

  const allowed = !!user && user.globalRole === 'TenantAdmin' && checkPermission({ action: 'view', resource: 'settings:tenant', schoolId: activeSchoolId ?? undefined })
  const schoolCount = countedSchools(availableSchools, schoolsLoadFailed)
  const leadOrg = tenantName || t('workspace.page.orgFallback').toLowerCase()
  const lead =
    schoolCount === null ? t('workspace.page.leadUnknown', { org: leadOrg }) : t('workspace.page.lead', { count: schoolCount, org: leadOrg })
  const frame = { chrome: 'pushed' as const, hideTabBar: true, back, title: t('workspace.page.title'), titleDisplay: 'hidden' as const }

  if (!allowed) {
    return (
      <MobilePageFrame {...frame}>
        <InlineAlert variant="info">{t('workspace.page.adminsOnly')}</InlineAlert>
      </MobilePageFrame>
    )
  }
  if (query.isLoading || query.isError || !form) {
    return (
      <MobilePageFrame
        {...frame}
        state={query.isLoading ? 'loading' : 'error'}
        errorTitle={query.isError ? serverErrorMessage(query.error, t) : t('workspace.error.loadTitle')}
        onRetry={() => void query.refetch()}
      >
        {null}
      </MobilePageFrame>
    )
  }

  const regional = form.regional
  const set = <K extends keyof Regional>(key: K, value: Regional[K]) => setForm((prev) => (prev ? { ...prev, regional: { ...prev.regional, [key]: value } } : prev))
  const today = schoolToday(regional.defaultTimezone)
  const sample = (dateFormat: string) =>
    formatSchoolDate(today, 'numeric', { calendar: regional.defaultCalendarSystem, dateFormat: dateFormat as Regional['defaultDateFormat'], timeZone: regional.defaultTimezone, language: i18n.language })
  const language = normalizePlatformLanguage(regional.defaultLocale)

  const savedCurrency = savedCurrencyOption(regional.defaultCurrency, t)
  const currencies = [
    ...constrainOptionsByArchetype(
    CURRENCIES.map((c) => ({ value: c, label: t(`workspace.page.currencies.${c}`) })),
    'currency',
    { archetype, country, current: regional.defaultCurrency },
    ),
    ...(savedCurrency ? [savedCurrency] : []),
  ]
  const zones = constrainOptionsByArchetype(
    TIMEZONES.map((z) => ({ value: z.value, label: timezoneName(z.value, t), description: `${z.value} (${z.offset})` })),
    'timezone',
    { archetype, country, current: regional.defaultTimezone },
  )

  const choices: Record<Picking, { options: ChoiceOption[]; value: string }> = {
    defaultCurrency: { options: currencies, value: regional.defaultCurrency },
    defaultTimezone: { options: zones, value: regional.defaultTimezone },
    defaultCalendarSystem: { options: CALENDARS.map((c) => ({ value: c, label: t(`workspace.page.calendars.${c}`) })), value: regional.defaultCalendarSystem },
    defaultWeekStartsOn: { options: WEEK_STARTS.map((w) => ({ value: w, label: t(`workspace.page.weeks.${w}`) })), value: regional.defaultWeekStartsOn },
    defaultLocale: { options: (['en', 'ne'] as const).map((l) => ({ value: l, label: LANGUAGE_LABELS[l] })), value: language },
    defaultDateFormat: { options: DATE_ORDERS.map((d) => ({ value: d, label: sample(d), description: d })), value: regional.defaultDateFormat },
    defaultTimeFormat: { options: (['12h', '24h'] as const).map((c) => ({ value: c, label: t(`preferences.page.clocks.${c}`) })), value: regional.defaultTimeFormat },
    defaultNumberFormat: { options: Object.entries(GROUPING).map(([value, label]) => ({ value, label: localDigits(label, i18n.language) })), value: regional.defaultNumberFormat },
  }
  const choose = (key: Picking, value: string) => {
    if (key === 'defaultLocale') set('defaultLocale', LOCALE_OF[value as SupportedLanguage])
    else set(key, value as never)
  }

  const fixed = [
    { key: 'defaultCurrency', why: 'currency', value: t(`workspace.page.currencies.${regional.defaultCurrency}`, { defaultValue: regional.defaultCurrency }) },
    { key: 'defaultTimezone', why: 'timezone', value: timezoneName(regional.defaultTimezone, t) },
    { key: 'defaultCalendarSystem', why: 'calendar', value: t(`workspace.page.calendars.${regional.defaultCalendarSystem}`) },
    { key: 'defaultWeekStartsOn', why: 'week', value: t(`workspace.page.weeks.${regional.defaultWeekStartsOn}`) },
  ] as const

  return (
    <MobilePageFrame
      {...frame}
      subtitle={lead}
      bottomBar={
        <StickySaveBar
          show="dirty"
          dirty={changes > 0}
          summary={schoolCount === null ? t('workspace.page.changesUnknown', { count: changes }) : t('workspace.page.changes', { count: changes, schools: schoolCount })}
          secondary={{ label: t('workspace.phone.discard'), onPress: () => saved && setForm(saved) }}
          primary={{
            label: schoolCount === null ? t('workspace.page.saveAllUnknown') : t('workspace.page.saveAll', { count: schoolCount }),
            onPress: () => changes > 0 && save.mutate(patch),
            busy: save.isPending,
          }}
        />
      }
    >
      <GroupedList
        header={form.isLocked ? t('workspace.phone.locked') : t('workspace.page.locksWhen')}
        footer={form.isLocked ? t('workspace.page.lockLine') : t('workspace.page.unlockedLine')}
      >
        {fixed.map(({ key, why, value }) =>
          form.isLocked ? (
            <ListRow
              key={key}
              title={t(`workspace.page.fields.${key}`)}
              subtitle={locks[key].class === 'immutable' ? t('workspace.page.immutable') : t(`workspace.page.why.${why}`)}
              value={<Locked value={value} />}
            />
          ) : (
            <ListRow key={key} title={t(`workspace.page.fields.${key}`)} subtitle={t(`workspace.page.why.${why}`)} value={value} onPress={() => setPicking(key)} />
          ),
        )}
      </GroupedList>

      <GroupedList header={t('workspace.page.canChange')} footer={t('workspace.phone.canChangeFoot')}>
        <ListRow title={t('workspace.page.fields.defaultLocale')} value={<span lang={language}>{LANGUAGE_LABELS[language]}</span>} onPress={() => setPicking('defaultLocale')} />
        <ListRow title={t('workspace.page.fields.defaultDateFormat')} value={sample(regional.defaultDateFormat)} onPress={() => setPicking('defaultDateFormat')} />
        <ListRow title={t('workspace.page.fields.defaultTimeFormat')} value={t(`preferences.page.clocks.${regional.defaultTimeFormat === '24h' ? '24h' : '12h'}`)} onPress={() => setPicking('defaultTimeFormat')} />
        {regional.defaultCalendarSystem === 'bikram_sambat' && (
          <ListRow
            title={t('workspace.page.fields.enableDualDateDisplay')}
            subtitle={t('workspace.page.secondCalendarSub')}
            control={
              <Switch aria-label={t('workspace.page.fields.enableDualDateDisplay')} checked={!!regional.enableDualDateDisplay} onChange={(on) => set('enableDualDateDisplay', on)} />
            }
          />
        )}
        <ListRow title={t('workspace.page.fields.defaultNumberFormat')} value={localDigits(GROUPING[regional.defaultNumberFormat] ?? regional.defaultNumberFormat, i18n.language)} onPress={() => setPicking('defaultNumberFormat')} />
      </GroupedList>

      {picking && (
        <PickerSheet
          open
          onClose={() => setPicking(null)}
          title={t(`workspace.page.fields.${picking}`)}
          options={choices[picking].options}
          value={choices[picking].value}
          onSelect={(value) => choose(picking, value)}
        />
      )}
    </MobilePageFrame>
  )
}
