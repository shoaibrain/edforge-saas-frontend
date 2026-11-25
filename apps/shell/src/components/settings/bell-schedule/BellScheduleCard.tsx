import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button, IconButton } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { BellScheduleResponseDto, UpdateBellScheduleDto } from '@aibrains/shared-types'
import { useDeleteBellSchedule, useSetDefaultBellSchedule, useUpdateBellSchedule } from '@/hooks/useBellSchedules'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { ConfirmDeleteModal } from '../ConfirmDeleteModal'
import { PeriodDrawer } from './PeriodDrawer'
import { ScheduleEditModal } from './ScheduleEditModal'
import { blankPeriod, nextSchedulePeriods, periodToForm, type PeriodFormValues } from './period-form'

const PERIOD_TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  instructional: { bg: 'rgba(55,138,221,0.1)', text: '#378ADD' },
  homeroom: { bg: 'rgba(127,119,221,0.1)', text: '#7F77DD' },
  assembly: { bg: 'rgba(239,159,39,0.08)', text: '#EF9F27' },
  lunch: { bg: 'rgba(29,158,117,0.08)', text: '#1D9E75' },
  recess: { bg: 'rgba(239,159,39,0.08)', text: '#EF9F27' },
  break: { bg: 'rgba(239,159,39,0.08)', text: '#EF9F27' },
  advisory: { bg: 'rgba(127,119,221,0.1)', text: '#7F77DD' },
}

function periodCount(schedule: BellScheduleResponseDto): number {
  return schedule.periodCount ?? schedule.classPeriods?.length ?? 0
}

interface BellScheduleCardProps {
  schoolId: string
  schedule: BellScheduleResponseDto
  calendarSystem: string
  canEdit: boolean
  canDelete: boolean
}

export function BellScheduleCard({ schoolId, schedule, calendarSystem, canEdit, canDelete }: BellScheduleCardProps) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const updateSchedule = useUpdateBellSchedule(schoolId)
  const deleteSchedule = useDeleteBellSchedule(schoolId)
  const setDefault = useSetDefaultBellSchedule(schoolId)
  const [editingSchedule, setEditingSchedule] = useState(false)
  const [deletingSchedule, setDeletingSchedule] = useState(false)
  const [periodEditor, setPeriodEditor] = useState<{ index: number | null; initial: PeriodFormValues } | null>(null)
  const [deletingPeriod, setDeletingPeriod] = useState<number | null>(null)

  const periods = schedule.classPeriods ?? []
  const count = periodCount(schedule)
  // Mirrors the backend activation gate: a single-period default doesn't count.
  const isPlaceholderDefault = schedule.isDefault && count <= 1

  const patch = (data: UpdateBellScheduleDto, successKey: string, done: () => void) => {
    if (Object.keys(data).length === 0) {
      done()
      return
    }
    updateSchedule.mutate(
      { bellScheduleId: schedule.bellScheduleId, data },
      {
        onSuccess: () => {
          toast.success(t(successKey))
          done()
        },
        onError: onWriteError,
      },
    )
  }

  const savePeriod = (values: PeriodFormValues) => {
    if (!periodEditor) return
    patch(
      { classPeriods: nextSchedulePeriods(periods, periodEditor.index, values) },
      'academicSetup.bellSchedule.toasts.periodSaved',
      () => setPeriodEditor(null),
    )
  }

  const removePeriod = () => {
    if (deletingPeriod === null) return
    patch(
      { classPeriods: nextSchedulePeriods(periods, deletingPeriod, null) },
      'academicSetup.bellSchedule.toasts.periodDeleted',
      () => setDeletingPeriod(null),
    )
  }

  const removeSchedule = () => {
    deleteSchedule.mutate(schedule.bellScheduleId, {
      onSuccess: () => {
        toast.success(t('academicSetup.bellSchedule.toasts.scheduleDeleted'))
        setDeletingSchedule(false)
      },
      onError: onWriteError,
    })
  }

  return (
    <div className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-lg overflow-hidden">
      <div className="px-3 py-2.5 flex items-center justify-between border-b border-[rgba(255,255,255,0.04)]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[rgb(var(--text-primary))]">{schedule.bellScheduleName}</span>
          {schedule.isDefault && (
            <span className="text-xs font-medium px-1.5 py-px rounded bg-[rgba(29,158,117,0.08)] text-[#1D9E75] border border-[rgba(29,158,117,0.2)]">
              {t('schoolBellSchedule.badges.default')}
            </span>
          )}
          {isPlaceholderDefault && (
            <span
              data-testid="bell-schedule-placeholder-chip"
              title={t('academicSetup.bellSchedule.placeholderTooltip')}
              className="text-xs font-medium px-1.5 py-px rounded bg-[rgba(239,159,39,0.12)] text-[#EF9F27] border border-[rgba(239,159,39,0.35)]"
            >
              {t('academicSetup.bellSchedule.placeholderChip')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {/* A placeholder can't become the default: the backend's activation gate would still refuse it. */}
          {canEdit && !schedule.isDefault && count > 1 && (
            <button
              data-testid="bell-schedule-set-default-button"
              type="button"
              onClick={() => setDefault.mutate(schedule.bellScheduleId)}
              disabled={setDefault.isPending}
              className="text-xs font-medium px-2 py-0.5 rounded bg-[rgba(29,158,117,0.08)] text-[#1D9E75] border border-[rgba(29,158,117,0.25)] hover:bg-[rgba(29,158,117,0.14)] disabled:opacity-50 transition-colors"
            >
              {t('schoolBellSchedule.actions.setAsDefault')}
            </button>
          )}
          <span className="text-xs text-[rgb(var(--text-tertiary))] px-1">
            {t(`schoolBellSchedule.dayTypes.${schedule.dayType ?? 'regular'}.label`, { defaultValue: schedule.dayType })}
          </span>
          {canEdit && (
            <IconButton
              icon={Pencil}
              signature="edit"
              iconSize={12}
              className="h-6 w-6"
              label={t('academicSetup.bellSchedule.editSchedule', { name: schedule.bellScheduleName })}
              onClick={() => setEditingSchedule(true)}
            />
          )}
          {canDelete && !schedule.isDefault && (
            <IconButton
              icon={Trash2}
              signature="remove"
              iconSize={12}
              className="h-6 w-6"
              label={t('academicSetup.bellSchedule.deleteSchedule', { name: schedule.bellScheduleName })}
              onClick={() => setDeletingSchedule(true)}
            />
          )}
        </div>
      </div>
      <div className="py-1.5">
        {periods.map((period, idx) => {
          const colors = PERIOD_TYPE_COLORS[period.periodType] || PERIOD_TYPE_COLORS.instructional
          return (
            <div key={`${period.periodNumber}-${period.startTime}`} className="flex items-center gap-2.5 px-3 py-1">
              <span
                // allow-presentation-style: period-type dot is data-driven (colors.text)
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ background: colors.text }}
              />
              <span className="text-xs text-[rgb(var(--text-secondary))] min-w-20">{period.classPeriodName}</span>
              <span className="text-xs text-[rgb(var(--text-tertiary))] tabular-nums">{period.startTime} – {period.endTime}</span>
              <span
                // allow-presentation-style: period-type chip colors are data-driven (colors)
                className="text-xs font-medium px-1.5 py-px rounded ml-auto"
                style={{ background: colors.bg, color: colors.text }}
              >
                {t(`schoolBellSchedule.periodTypes.${period.periodType}.label`, { defaultValue: period.periodType })}
              </span>
              {canEdit && (
                <IconButton
                  icon={Pencil}
                  signature="edit"
                  iconSize={12}
                  className="h-6 w-6"
                  label={t('academicSetup.bellSchedule.editPeriod', { name: period.classPeriodName })}
                  onClick={() => setPeriodEditor({ index: idx, initial: periodToForm(period) })}
                />
              )}
              {/* The backend needs at least one period in a schedule. */}
              {canEdit && periods.length > 1 && (
                <IconButton
                  icon={Trash2}
                  signature="remove"
                  iconSize={12}
                  className="h-6 w-6"
                  label={t('academicSetup.bellSchedule.deletePeriod', { name: period.classPeriodName })}
                  onClick={() => setDeletingPeriod(idx)}
                />
              )}
            </div>
          )
        })}
        {canEdit && (
          <div className="px-3 pt-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPeriodEditor({ index: null, initial: blankPeriod(periods[periods.length - 1]?.endTime) })}
            >
              <Plus className="w-3.5 h-3.5" /> {t('schoolBellSchedule.actions.addPeriod')}
            </Button>
          </div>
        )}
      </div>

      {editingSchedule && (
        <ScheduleEditModal
          schedule={schedule}
          calendarSystem={calendarSystem}
          isPending={updateSchedule.isPending}
          onClose={() => setEditingSchedule(false)}
          onSave={changes => patch(changes, 'academicSetup.bellSchedule.toasts.scheduleSaved', () => setEditingSchedule(false))}
        />
      )}
      {periodEditor && (
        <PeriodDrawer
          title={periodEditor.index === null ? t('schoolBellSchedule.periodForm.addTitle') : t('schoolBellSchedule.periodForm.editTitle')}
          description={t(
            periodEditor.index === null ? 'schoolBellSchedule.periodForm.addInSchedule' : 'schoolBellSchedule.periodForm.editInSchedule',
            { schedule: schedule.bellScheduleName },
          )}
          initial={periodEditor.initial}
          isPending={updateSchedule.isPending}
          onClose={() => setPeriodEditor(null)}
          onSave={savePeriod}
        />
      )}
      <ConfirmDeleteModal
        open={deletingPeriod !== null}
        title={t('schoolBellSchedule.deletePeriod.title')}
        message={t('academicSetup.bellSchedule.confirmDeletePeriod', {
          name: deletingPeriod !== null ? periods[deletingPeriod]?.classPeriodName ?? '' : '',
          schedule: schedule.bellScheduleName,
        })}
        isPending={updateSchedule.isPending}
        onCancel={() => setDeletingPeriod(null)}
        onConfirm={removePeriod}
      />
      <ConfirmDeleteModal
        open={deletingSchedule}
        title={t('schoolBellSchedule.deleteSchedule.title')}
        message={t('academicSetup.bellSchedule.confirmDeleteSchedule', { name: schedule.bellScheduleName })}
        isPending={deleteSchedule.isPending}
        onCancel={() => setDeletingSchedule(false)}
        onConfirm={removeSchedule}
      />
    </div>
  )
}
