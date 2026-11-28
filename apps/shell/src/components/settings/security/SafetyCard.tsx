/**
 * "How EdForge keeps your account safe": five plain lines, each one true
 * today. Add a line only when the product makes it true (no lost-phone or
 * two-step reset promise until BA2).
 */
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { SettingsCard } from '@/components/settings/SettingsShared'

export const SAFETY_POINTS = ['strongPassword', 'adminTwoStep', 'devices', 'recorded', 'keptApart'] as const

export function SafetyCard() {
  const { t } = useTranslation('settings')
  return (
    <SettingsCard as="aside" title={t('security.v2.safe.title')}>
      <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">
        {SAFETY_POINTS.map((key) => (
          <li key={key} className="flex items-start gap-2.5 text-sm text-[rgb(var(--text-primary))]">
            <Check className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" />
            {t(`security.v2.safe.${key}`)}
          </li>
        ))}
      </ul>
    </SettingsCard>
  )
}
