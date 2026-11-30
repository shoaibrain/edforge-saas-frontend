import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, IconButton, InlineAlert } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { isRefusal } from '@edforge/api-client'
import type { ClassPeriodResponseDto, CreateClassPeriodDto, UpdateClassPeriodDto } from '@aibrains/shared-types'
import { useClassPeriods, useCreateClassPeriod, useDeleteClassPeriod, useUpdateClassPeriod } from '@/hooks/useClassPeriods'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { ConfirmDeleteModal } from '../ConfirmDeleteModal'
import { PeriodDrawer } from './PeriodDrawer'
import { blankPeriod, minutesOf, periodToForm, type PeriodFormValues } from './period-form'

// The published shared-types this app pins predates `periodSet`.
type ClassPeriod = ClassPeriodResponseDto & { periodSet?: string }

interface ClassPeriodsPanelProps {
  schoolId: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

/** The school's class periods: the slots classes are timetabled into, kept apart from the bell schedules. */
export function ClassPeriodsPanel({ schoolId, canCreate, canEdit, canDelete }: ClassPeriodsPanelProps) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const { data, error } = useClassPeriods(schoolId)
  const createPeriod = useCreateClassPeriod(schoolId)
  const updatePeriod = useUpdateClassPeriod(schoolId)
  const deletePeriod = useDeleteClassPeriod(schoolId)
  const [editor, setEditor] = useState<{ period: ClassPeriod | null; initial: PeriodFormValues } | null>(null)
  const [deleting, setDeleting] = useState<ClassPeriod | null>(null)

  const periods: ClassPeriod[] = [...(data?.items ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder || minutesOf(a.startTime) - minutesOf(b.startTime),
  )

  const done = (key: string) => () => {
    toast.success(t(key))
    setEditor(null)
  }

  const save = (values: PeriodFormValues) => {
    const period = editor?.period
    const periodSet = values.periodSet.trim()
    if (!period) {
      const create: CreateClassPeriodDto & { periodSet?: string } = {
        classPeriodName: values.classPeriodName.trim(),
        startTime: values.startTime,
        endTime: values.endTime,
        periodType: values.periodType,
        isAcademic: values.isAcademic,
        sortOrder: Math.min(periods.length, 20),
        ...(periodSet && { periodSet }),
      }
      createPeriod.mutate(
        create,
        { onSuccess: done('academicSetup.bellSchedule.toasts.periodSaved'), onError: onWriteError },
      )
      return
    }
    const before = periodToForm(period)
    const changes: UpdateClassPeriodDto & { periodSet?: string } = {}
    if (values.classPeriodName.trim() !== before.classPeriodName) changes.classPeriodName = values.classPeriodName.trim()
    if (values.startTime !== before.startTime) changes.startTime = values.startTime
    if (values.endTime !== before.endTime) changes.endTime = values.endTime
    if (values.periodType !== before.periodType) changes.periodType = values.periodType
    if (values.isAcademic !== before.isAcademic) changes.isAcademic = values.isAcademic
    if (periodSet !== before.periodSet) changes.periodSet = periodSet
    if (Object.keys(changes).length === 0) {
      setEditor(null)
      return
    }
    updatePeriod.mutate(
      { periodId: period.periodId, data: changes },
      { onSuccess: done('academicSetup.bellSchedule.toasts.periodSaved'), onError: onWriteError },
    )
  }

  const remove = () => {
    if (!deleting) return
    deletePeriod.mutate(deleting.periodId, {
      onSuccess: () => {
        toast.success(t('academicSetup.bellSchedule.toasts.periodDeleted'))
        setDeleting(null)
      },
      onError: onWriteError,
    })
  }

  return (
    <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl mt-3 overflow-hidden">
      <div className="px-4 py-3 border-b border-[rgb(var(--border-primary)/0.2)] flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('academicSetup.classPeriods.title')}</h3>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.classPeriods.description')}</p>
        </div>
        {canCreate && !isRefusal(error) && (
          <Button size="sm" variant="ghost" onClick={() => setEditor({ period: null, initial: blankPeriod(periods[periods.length - 1]?.endTime) })}>
            <Plus className="w-3.5 h-3.5" /> {t('schoolBellSchedule.actions.addPeriod')}
          </Button>
        )}
      </div>
      {isRefusal(error) ? (
        <div className="p-4">
          <InlineAlert variant="info">{t('academicSetup.classPeriods.refused')}</InlineAlert>
        </div>
      ) : periods.length === 0 ? (
        <p className="px-4 py-3 text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.classPeriods.empty')}</p>
      ) : (
        <div className="py-1.5">
          {periods.map(period => (
            <div key={period.periodId} className="flex items-center gap-2.5 px-4 py-1">
              <span className="text-xs text-[rgb(var(--text-secondary))] min-w-20">{period.classPeriodName}</span>
              {period.periodSet && (
                <span className="text-xs font-medium rounded px-1.5 bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))]">
                  {period.periodSet}
                </span>
              )}
              <span className="text-xs text-[rgb(var(--text-tertiary))] tabular-nums">{period.startTime} – {period.endTime}</span>
              <span className="text-xs text-[rgb(var(--text-tertiary))] ml-auto">
                {t(`schoolBellSchedule.periodTypes.${period.periodType}.label`, { defaultValue: period.periodType })}
              </span>
              {canEdit && (
                <IconButton
                  icon={Pencil}
                  signature="edit"
                  iconSize={12}
                  className="h-6 w-6"
                  label={t('academicSetup.bellSchedule.editPeriod', { name: period.classPeriodName })}
                  onClick={() => setEditor({ period, initial: periodToForm(period) })}
                />
              )}
              {canDelete && (
                <IconButton
                  icon={Trash2}
                  signature="remove"
                  iconSize={12}
                  className="h-6 w-6"
                  label={t('academicSetup.bellSchedule.deletePeriod', { name: period.classPeriodName })}
                  onClick={() => setDeleting(period)}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {editor && (
        <PeriodDrawer
          title={editor.period ? t('schoolBellSchedule.periodForm.editTitle') : t('schoolBellSchedule.periodForm.addTitle')}
          description={editor.period ? t('schoolBellSchedule.periodForm.editStandalone') : t('schoolBellSchedule.periodForm.addStandalone')}
          initial={editor.initial}
          isPending={createPeriod.isPending || updatePeriod.isPending}
          onClose={() => setEditor(null)}
          onSave={save}
          showPeriodSet
        />
      )}
      <ConfirmDeleteModal
        open={deleting !== null}
        title={t('schoolBellSchedule.deletePeriod.title')}
        message={t('academicSetup.classPeriods.confirmDelete', { name: deleting?.classPeriodName ?? '' })}
        isPending={deletePeriod.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  )
}
