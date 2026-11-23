import { EyeOff, ShieldAlert } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { guardianContactMarker, type GuardianContactFields } from '../../../lib/school/students'

export function GuardianContactMarker({ guardian, className }: { guardian: GuardianContactFields; className?: string }) {
  const { t } = useTranslation('academics')
  const marker = guardianContactMarker(guardian)
  if (!marker) return null
  const restricted = marker === 'restricted'
  const Icon = restricted ? ShieldAlert : EyeOff
  const hint = t(restricted ? 'guardian.contactRestrictedHint' : 'guardian.contactHiddenHint')
  return (
    <span
      title={hint}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        restricted
          ? 'bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))]'
          : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(restricted ? 'guardian.contactRestricted' : 'guardian.contactHidden')}
      <span className="sr-only">{hint}</span>
    </span>
  )
}
