/**
 * "Opt-in · N students" on a fee that bills only the students assigned to it.
 */
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { useFeeAssignments } from '@edforge/finance-services'
import { useAppStore } from '../../../stores/app.store'

export function OptInBadge({ feeId, className }: { feeId: string; className?: string }) {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const assigned = useFeeAssignments(schoolId, feeId).data
  return (
    <span className={cn('inline-flex h-5 items-center rounded-full bg-[rgb(var(--area-academics-soft))] px-2 text-xs font-semibold text-[rgb(var(--area-academics-ink))]', className)}>
      {assigned ? t('feesPage.tags.optInCount', { count: assigned.length }) : t('feesPage.tags.optIn')}
    </span>
  )
}
