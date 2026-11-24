import type { GuardianLinkStatus } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { linkFailureKey } from '../../../lib/school/students'

const TONE: Record<GuardianLinkStatus, { pill: string; dot: string }> = {
  linked: { pill: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]', dot: 'bg-[rgb(var(--crayon-teal))]' },
  invited: { pill: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]', dot: 'bg-[rgb(var(--crayon-blue))]' },
  missing: { pill: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]', dot: 'bg-[rgb(var(--crayon-gold))]' },
  failed: { pill: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]', dot: 'bg-[rgb(var(--crayon-red))]' },
}

/** Whether a guardian's portal account is linked, with the reason when linking failed. */
export function GuardianLinkBadge({ status, failureCode, className }: { status: GuardianLinkStatus; failureCode?: string; className?: string }) {
  const { t } = useTranslation('academics')
  const tone = TONE[status]
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <span className={cn('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold', tone.pill)}>
        <i className={cn('block h-1.5 w-1.5 rounded-full', tone.dot)} aria-hidden="true" />
        {t(`guardian.link.${status}`)}
      </span>
      {status === 'failed' && <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`guardian.linkFailure.${linkFailureKey(failureCode)}`, { code: failureCode ?? '' })}</span>}
    </span>
  )
}
