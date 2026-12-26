/**
 * Step 2: Workspace Confirm — Display auto-configured settings and require confirmation.
 * NOT skippable.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { allowedValuesFor } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { WorkspaceSettings } from '@edforge/types'
import { InlineAlert, NativeSelect } from '@edforge/ui'
import { useShell } from '../../../lib/shell-context'
import { tenantService } from '../../../services/tenant.service'
import { SettingsRow } from '../../settings/SettingsShared'
import { constrainOptionsByArchetype } from '../../../pages/settings/archetype-options'
import { CURRENCIES, TIMEZONES, savedCurrencyOption } from '../../../pages/settings/workspace-form'
import type { OnboardingStepProps } from '../onboarding.types'

const CALENDAR_LABELS: Record<string, string> = {
  gregorian: 'Gregorian',
  bikram_sambat: 'Bikram Sambat',
}

const NUMBER_FORMAT_LABELS: Record<string, string> = {
  international: 'International (1,000,000)',
  south_asian: 'South Asian (10,00,000)',
}

const COUNTRY_LABELS: Record<string, string> = {
  NPL: 'Nepal',
  IND: 'India',
  USA: 'United States',
  GBR: 'United Kingdom',
}

function SettingRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-[rgb(var(--border-primary))] last:border-0">
      <span className="text-lg w-fixed-28 shrink-0 text-center">{icon}</span>
      <div className="min-w-0 flex-1 break-words">
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{label}</span>
        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{value}</p>
      </div>
    </div>
  )
}

export function WorkspaceConfirmStep({ onNext, onBack }: OnboardingStepProps) {
  const { user, workspaceSettings, tenant } = useShell()
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const tenantId = user?.tenantId ?? ''
  const country = (tenant as any)?.country || (tenant as any)?.address?.country || ''
  const countryLabel = COUNTRY_LABELS[country] || ''

  const { t } = useTranslation('settings')
  const archetype = tenant?.archetype ?? null
  const savedCurrency = workspaceSettings?.defaultCurrency || 'USD'
  const savedTimezone = workspaceSettings?.defaultTimezone || 'UTC'
  const [currency, setCurrency] = useState(savedCurrency)
  // A new tenant starts on New York time whatever its country, so offer this device's zone there.
  const [timezone, setTimezone] = useState(() => {
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone
    const open = allowedValuesFor('timezone', archetype, country || null)
    return savedTimezone === 'America/New_York' && here && !open ? here : savedTimezone
  })

  const zones = TIMEZONES.map((z) => ({ value: z.value as string, label: `${z.value} (${z.offset})` }))
  if (!zones.some((z) => z.value === timezone)) zones.push({ value: timezone, label: timezone })
  const tz = constrainOptionsByArchetype(zones, 'timezone', { archetype, country: country || null, current: timezone })
  const notOffered = savedCurrencyOption(savedCurrency, t)
  const currencies = [
    ...constrainOptionsByArchetype(
      CURRENCIES.map((c) => ({ value: c as string, label: t(`workspace.page.currencies.${c}`) })),
      'currency',
      { archetype, country: country || null, current: currency },
    ),
    ...(notOffered ? [notOffered] : []),
  ]
  const calendar = CALENDAR_LABELS[workspaceSettings?.defaultCalendarSystem || 'gregorian'] || 'Gregorian'
  const numberFormat = NUMBER_FORMAT_LABELS[workspaceSettings?.defaultNumberFormat || 'international'] || 'International'

  const handleConfirm = async () => {
    setConfirming(true)
    setError(null)
    try {
      // Only what changed, as Settings, Workspace sends it.
      const regional = {
        ...(currency !== savedCurrency && { defaultCurrency: currency }),
        ...(timezone !== savedTimezone && { defaultTimezone: timezone }),
      }
      if (Object.keys(regional).length) {
        await tenantService.updateWorkspaceSettings(tenantId, { regional: regional as WorkspaceSettings['regional'] })
      }
      await tenantService.confirmWorkspaceSettings(tenantId)
      await queryClient.invalidateQueries({ queryKey: ['workspaceSettings', tenantId] })
      onNext()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm settings')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="bg-[rgb(var(--background-secondary))] rounded-2xl p-fixed-36 break-words border border-[rgb(var(--border-primary))]">
      <h2 className="text-xl font-bold text-[rgb(var(--text-primary))] mb-1">Workspace Settings</h2>
      <p className="text-sm text-[rgb(var(--text-secondary))] mb-6">
        Check these before you continue.
      </p>

      {countryLabel && (
        <p className="mb-6 text-sm text-[rgb(var(--text-secondary))]">Configured for {countryLabel}</p>
      )}

      <div className="mb-6">
        <SettingsRow
          stacked
          title={t('workspace.page.fields.defaultCurrency')}
          description={t('workspace.page.why.currency')}
          action={<NativeSelect aria-label={t('workspace.page.fields.defaultCurrency')} className="w-full min-w-0" value={currency} onChange={(v) => v && setCurrency(v)} options={currencies} />}
        />
        <SettingsRow
          stacked
          title={t('workspace.page.fields.defaultTimezone')}
          description={t('workspace.page.why.timezone')}
          action={<NativeSelect aria-label={t('workspace.page.fields.defaultTimezone')} className="w-full min-w-0" value={timezone} onChange={(v) => v && setTimezone(v)} options={tz} />}
        />
        <SettingRow icon="📅" label="Calendar System" value={calendar} />
        <SettingRow icon="#" label="Number Format" value={numberFormat} />
      </div>

      <InlineAlert variant="warning" title={t('workspace.page.unlockedTitle')} className="mb-8">
        {t('workspace.page.unlockedLine')}
      </InlineAlert>

      {error && (
        <p className="text-xs text-[rgb(var(--state-danger-fg))] mb-4">{error}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-fixed-12 [&>:last-child]:ms-auto">
        <button
          onClick={onBack}
          className="text-sm text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-secondary))] transition-colors"
        >
          Back
        </button>
        <button
          onClick={handleConfirm}
          disabled={confirming}
          className="px-fixed-24 py-2.5 rounded-full bg-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-hover))]  dark: text-[rgb(var(--on-tint))] font-semibold text-sm transition-all disabled:opacity-50 active:scale-[0.98]"
        >
          {confirming ? 'Confirming...' : 'Confirm & Continue'}
        </button>
      </div>
    </div>
  )
}
