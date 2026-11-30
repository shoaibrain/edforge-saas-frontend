import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { IconButton } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDateRange } from '@edforge/date-utils'
import type { GradingPeriod } from '@/services/tenant.service'
import { useRetireGradingPeriod } from '@/hooks/useCalendar'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { ConfirmDeleteModal } from '../ConfirmDeleteModal'

/** Active grading periods no term points at, e.g. left behind by a smoke test, with a way to remove each. */
export function UnpairedGradingPeriods({ schoolId, yearId, periods, calendarSystem, canRemove }: {
  schoolId: string
  yearId: string
  periods: GradingPeriod[]
  calendarSystem: string
  canRemove: boolean
}) {
  const { t, i18n } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const retire = useRetireGradingPeriod(schoolId, yearId)
  const [removing, setRemoving] = useState<GradingPeriod | null>(null)

  if (periods.length === 0) return null

  const remove = () => {
    if (!removing) return
    retire.mutate(removing.id, {
      onSuccess: () => {
        toast.success(t('academicSetup.gradingPeriods.removed'))
        setRemoving(null)
      },
      onError: onWriteError,
    })
  }

  return (
    <div className="mt-3 bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[rgb(var(--border-primary)/0.2)]">
        <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('academicSetup.gradingPeriods.unpairedTitle')}</h3>
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.gradingPeriods.unpairedDescription')}</p>
      </div>
      <div className="py-1.5">
        {periods.map(period => (
          <div key={period.id} className="flex items-center gap-2.5 px-4 py-1">
            <span className="text-xs font-medium text-[rgb(var(--text-secondary))]">{period.name}</span>
            <span className="text-xs text-[rgb(var(--text-tertiary))]">
              {formatSchoolDateRange(period.startDate, period.endDate, 'medium', { calendar: calendarSystem, language: i18n.language })}
            </span>
            {canRemove && (
              <IconButton
                icon={Trash2}
                signature="remove"
                iconSize={12}
                className="h-6 w-6 ml-auto"
                label={t('academicSetup.gradingPeriods.remove', { name: period.name })}
                onClick={() => setRemoving(period)}
              />
            )}
          </div>
        ))}
      </div>
      <ConfirmDeleteModal
        open={removing !== null}
        title={t('academicSetup.gradingPeriods.removeTitle')}
        message={t('academicSetup.gradingPeriods.confirmRemove', { name: removing?.name ?? '' })}
        confirmLabel={t('academicSetup.gradingPeriods.removeConfirm')}
        isPending={retire.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </div>
  )
}
