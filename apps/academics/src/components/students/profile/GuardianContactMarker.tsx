import { EyeOff, ShieldAlert } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { guardianContactMarker, type GuardianContactFields } from '../../../lib/school/students'

export function GuardianContactMarker({ guardian, className }: { guardian: GuardianContactFields; className?: string }) {
  const { t } = useTranslation('academics')
  const marker = guardianContactMarker(guardian)
  if (!marker) return null
  const warns = marker !== 'hidden'
  const Icon = warns ? ShieldAlert : EyeOff
  const word = { restricted: 'contactRestricted', hidden: 'contactHidden', elsewhere: 'contactElsewhere' }[marker]
  const hint = t(`guardian.${word}Hint`)
  return (
    <span
      title={hint}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        warns
          ? 'bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))]'
          : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`guardian.${word}`)}
      <span className="sr-only">{hint}</span>
    </span>
  )
}
