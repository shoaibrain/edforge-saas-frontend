/**
 * Add or edit a bell set (P-8 board 7, S5-04): a bell schedule of the school.
 * A new set starts from the school-day or exam-day preset (the server fills
 * its periods for the school's kind) or blank with its first period, since a
 * bell schedule always has one. An existing set is renamed, made the default
 * (its own write, at once) or deleted. Days and grades aren't edited here:
 * the API keeps days on each period and has no grades (BE-CAL-1).
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { retrySingleHolder } from '@edforge/api-client'
import { minutesOf, schoolToday } from '@edforge/date-utils'
import { Button, Field, Input } from '@edforge/ui'
import type { BellScheduleResponseDto } from '@aibrains/shared-types'
import { bellScheduleKeys, useApplyBellSchedulePreset, useCreateBellSchedule, useDeleteBellSchedule, useUpdateBellSchedule } from '@/hooks/useBellSchedules'
import { setDefaultBellSchedule } from '@/services/bell-schedule.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { EditorPanel } from './EditorPanel'
import { Choice, ToggleRow } from './fields'
import { usePeriodText, useWriteError } from './view'

export type BellStart = 'academic' | 'exam_day' | 'blank'

export interface BellSetPanelProps {
  phone: boolean
  schoolId: string
  /** The set being edited, or null for a new one. */
  schedule: BellScheduleResponseDto | null
  /** Whether the school already has a default bell set. */
  hasDefault: boolean
  onClose: () => void
  /** A new set was saved: its set key, to show it. */
  onCreated: (key: string) => void
}

const INPUT = 'min-h-11'

export function BellSetPanel({ phone, schoolId, schedule, hasDefault, onClose, onCreated }: BellSetPanelProps) {
  const { t, n } = usePeriodText()
  const writeError = useWriteError()
  const queryClient = useQueryClient()
  const [start, setStart] = useState<BellStart>('academic')
  const [name, setName] = useState(schedule?.bellScheduleName ?? '')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [makeDefault, setMakeDefault] = useState(!hasDefault)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = useCreateBellSchedule(schoolId)
  const preset = useApplyBellSchedulePreset(schoolId)
  const update = useUpdateBellSchedule(schoolId)
  const remove = useDeleteBellSchedule(schoolId)
  const setDefault = useMutation({
    mutationFn: (id: string) => retrySingleHolder(() => setDefaultBellSchedule(schoolId, id, REFUSAL_SHOWN)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: bellScheduleKeys.list(schoolId) }),
  })

  const conflict = t('periods.bellSet.conflict')
  const fail = (err: unknown) => setError(writeError(err, conflict))
  const trimmed = name.trim()
  const blank = !schedule && start === 'blank'
  const nameMissing = (blank || !!schedule) && !trimmed
  const timesMissing = blank && (!from || !to)
  const timesBackwards = blank && !!from && !!to && minutesOf(to) <= minutesOf(from)

  const save = () => {
    setTried(true)
    setError(null)
    if (nameMissing || timesMissing || timesBackwards) return
    if (schedule) {
      if (trimmed === schedule.bellScheduleName) return onClose()
      update.mutate(
        { bellScheduleId: schedule.bellScheduleId, data: { bellScheduleName: trimmed } },
        {
          onSuccess: () => {
            toast.success(t('periods.bellSet.saved', { name: trimmed }))
            onClose()
          },
          onError: fail,
        },
      )
      return
    }
    const done = (made: BellScheduleResponseDto) => {
      toast.success(t('periods.bellSet.created', { name: made.bellScheduleName }))
      onCreated(`bell:${made.bellScheduleId}`)
    }
    if (start === 'blank') {
      create.mutate(
        {
          bellScheduleName: trimmed,
          dayType: 'regular',
          effectiveDate: schoolToday(),
          isDefault: makeDefault,
          isActive: true,
          classPeriods: [
            {
              classPeriodName: t('periods.nameNoSet', { n: 1 }),
              periodNumber: 0,
              periodType: 'instructional',
              startTime: from,
              endTime: to,
              durationMinutes: minutesOf(to) - minutesOf(from),
              isAcademic: true,
            },
          ],
        },
        { onSuccess: done, onError: fail },
      )
      return
    }
    preset.mutate(
      { type: start, effectiveDate: schoolToday(), isDefault: makeDefault, ...(trimmed && { bellScheduleName: trimmed }) },
      { onSuccess: done, onError: fail },
    )
  }

  const makeItDefault = () => {
    if (!schedule) return
    setError(null)
    setDefault.mutate(schedule.bellScheduleId, {
      onSuccess: () => toast.success(t('periods.bellSet.defaulted', { name: schedule.bellScheduleName })),
      onError: fail,
    })
  }

  const deleteIt = () => {
    if (!schedule) return
    setError(null)
    remove.mutate(schedule.bellScheduleId, {
      onSuccess: () => {
        toast.success(t('periods.bellSet.deleted', { name: schedule.bellScheduleName }))
        onClose()
      },
      onError: fail,
    })
  }

  const count = schedule?.classPeriods?.length ?? 0
  return (
    <EditorPanel
      phone={phone}
      open
      title={schedule ? t('periods.bellSet.editTitle', { name: schedule.bellScheduleName }) : t('periods.bellSet.newTitle')}
      onClose={onClose}
      saveLabel={t('periods.bellSet.save')}
      onSave={save}
      saving={create.isPending || preset.isPending || update.isPending}
      onDelete={schedule ? deleteIt : undefined}
      deleteLabel={t('periods.bellSet.delete')}
      confirmDelete={schedule ? t('periods.bellSet.confirmDelete', { name: schedule.bellScheduleName, count, n: n(count) }) : undefined}
      deleting={remove.isPending}
      error={error}
    >
      {!schedule && (
        <Choice
          label={t('periods.bellSet.startFrom')}
          value={start}
          onChange={(v) => setStart(v as BellStart)}
          options={(['academic', 'exam_day', 'blank'] as const).map((v) => ({ value: v, label: t(`periods.bellSet.from.${v}`) }))}
        />
      )}

      <Field label={t('periods.bellSet.name')} required={blank || !!schedule} optionalText={t('periods.write.optional')} error={tried && nameMissing ? t('periods.write.needName') : undefined}>
        <Input size="lg" className={INPUT} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>

      {blank && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 text-sm font-medium text-[rgb(var(--text-secondary))]">{t('periods.bellSet.firstPeriod')}</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('periods.table.starts')} required error={tried && !from ? t('periods.write.needTime') : undefined}>
              <Input size="lg" className={INPUT} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field
              label={t('periods.table.ends')}
              required
              error={tried && !to ? t('periods.write.needTime') : tried && timesBackwards ? t('periods.write.endAfterStart') : undefined}
            >
              <Input size="lg" className={INPUT} type="time" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        </fieldset>
      )}

      {!schedule && <ToggleRow label={t('periods.bellSet.makeDefault')} checked={makeDefault} onChange={setMakeDefault} />}

      {schedule &&
        (schedule.isDefault ? (
          <p className="m-0 flex min-h-11 items-center">
            <span className="inline-flex items-center rounded-full bg-[rgb(var(--tint-soft))] px-2.5 py-0.5 text-xs font-semibold text-[rgb(var(--tint-ink))]">
              {t('periods.bellSet.isDefault')}
            </span>
          </p>
        ) : (
          <Button variant="outline" className="h-11 min-h-11 self-start" onClick={makeItDefault} isLoading={setDefault.isPending}>
            {t('periods.bellSet.setDefault')}
          </Button>
        ))}
    </EditorPanel>
  )
}
