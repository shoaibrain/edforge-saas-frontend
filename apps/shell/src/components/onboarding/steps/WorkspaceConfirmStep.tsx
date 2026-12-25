/* eslint-disable edforge-design-system/no-arbitrary-tailwind-values -- allow-arbitrary-spacing: fixed px so only the text grows at large text sizes */
/**
 * Step 2: Workspace Confirm — Display auto-configured settings and require confirmation.
 * NOT skippable.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useShell } from '../../../lib/shell-context'
import { tenantService } from '../../../services/tenant.service'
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
      <span className="text-lg w-[28px] shrink-0 text-center">{icon}</span>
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

  const currency = workspaceSettings?.defaultCurrency || 'USD'
  const calendar = CALENDAR_LABELS[workspaceSettings?.defaultCalendarSystem || 'gregorian'] || 'Gregorian'
  const timezone = workspaceSettings?.defaultTimezone || 'UTC'
  const numberFormat = NUMBER_FORMAT_LABELS[workspaceSettings?.defaultNumberFormat || 'international'] || 'International'

  const handleConfirm = async () => {
    setConfirming(true)
    setError(null)
    try {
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
    <div className="bg-[rgb(var(--background-secondary))] rounded-2xl p-[36px] break-words border border-[rgb(var(--border-primary))]">
      <h2 className="text-xl font-bold text-[rgb(var(--text-primary))] mb-1">Workspace Settings</h2>
      <p className="text-sm text-[rgb(var(--text-secondary))] mb-6">
        Check these before you continue.
      </p>

      {countryLabel && (
        <p className="mb-6 text-sm text-[rgb(var(--text-secondary))]">Configured for {countryLabel}</p>
      )}

      <div className="mb-6">
        <SettingRow icon="💱" label="Currency" value={currency} />
        <SettingRow icon="📅" label="Calendar System" value={calendar} />
        <SettingRow icon="🕐" label="Timezone" value={timezone} />
        <SettingRow icon="#" label="Number Format" value={numberFormat} />
      </div>

      <p className="text-xs text-[rgb(var(--text-tertiary))] mb-8">
        You can change these in Settings, Workspace until the first school year starts.
      </p>

      {error && (
        <p className="text-xs text-[rgb(var(--state-danger-fg))] mb-4">{error}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-[12px] [&>:last-child]:ms-auto">
        <button
          onClick={onBack}
          className="text-sm text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-secondary))] transition-colors"
        >
          Back
        </button>
        <button
          onClick={handleConfirm}
          disabled={confirming}
          className="px-[24px] py-2.5 rounded-full bg-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-hover))]  dark: text-[rgb(var(--on-tint))] font-semibold text-sm transition-all disabled:opacity-50 active:scale-[0.98]"
        >
          {confirming ? 'Confirming...' : 'Confirm & Continue'}
        </button>
      </div>
    </div>
  )
}
