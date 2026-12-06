/**
 * Add or edit a period (P-8 board 8, S5-05): name, start and end (length
 * shown), kind, and the set it belongs to. One period, whichever source holds
 * the set: a class-period set writes `/class-periods` (the set is the period's
 * `periodSet`), a bell set rewrites its bell schedule's periods. Times can't
 * overlap another period in the set: refused here before the write, and the
 * server's 409 is said in the same words. Later periods never move by
 * themselves.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { minutesOf } from '@edforge/date-utils'
import { Field, Input, Select } from '@edforge/ui'
import type { BellScheduleResponseDto, ClassPeriodDto, ClassPeriodResponseDto, ClassPeriodType, UpdateClassPeriodDto } from '@aibrains/shared-types'
import { useUpdateBellSchedule } from '@/hooks/useBellSchedules'
import { useCreateClassPeriod, useDeleteClassPeriod, useUpdateClassPeriod } from '@/hooks/useClassPeriods'
import { EditorPanel } from './EditorPanel'
import { Choice } from './fields'
import { clockOf, type PeriodSet, type SetRowKind } from './sets'
import { usePeriodText, useWriteError } from './view'
import { bellPeriodsAfter, bellRowIndex, periodTypeFor, setLabelOf } from './period-writes'

export interface PeriodPanelProps {
  phone: boolean
  schoolId: string
  sets: readonly PeriodSet[]
  schedules: readonly BellScheduleResponseDto[]
  classPeriods: readonly ClassPeriodResponseDto[]
  /** The set the period is in, or the one Add period was pressed on. */
  setKey: string
  /** The period being edited, or null for a new one. */
  rowId: string | null
  onClose: () => void
}

const INPUT = 'min-h-11'
const NO_SET = 'set:'

export function PeriodPanel({ phone, schoolId, sets, schedules, classPeriods, setKey, rowId, onClose }: PeriodPanelProps) {
  const text = usePeriodText()
  const { t } = text
  const writeError = useWriteError()
  const home = sets.find((s) => s.key === setKey)
  const row = rowId ? home?.rows.find((r) => r.id === rowId) ?? null : null
  const source = row ? home!.source : null
  const original = row && source === 'periods' ? classPeriods.find((p) => p.periodId === row.id) : undefined

  const [name, setName] = useState(row?.name ?? '')
  const [from, setFrom] = useState(row?.startTime ?? (home?.rows.length ? clockOf(home.end) : ''))
  const [to, setTo] = useState(row?.endTime ?? '')
  const [kind, setKind] = useState<SetRowKind>(row?.kind ?? 'class')
  const [target, setTarget] = useState(row || home ? setKey : NO_SET)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)

  const createPeriod = useCreateClassPeriod(schoolId)
  const updatePeriod = useUpdateClassPeriod(schoolId)
  const deletePeriod = useDeleteClassPeriod(schoolId)
  const updateBell = useUpdateBellSchedule(schoolId)

  // A period moves only between sets of its own source; a new one may go to any set.
  const choices = sets.filter((s) => !source || s.source === source)
  const options = [
    ...choices.map((s) => ({ value: s.key, label: s.source === 'bell' ? `${text.setName(s)} · ${t('periods.bellSchedule')}` : text.setName(s) })),
    ...(source !== 'bell' && !choices.some((s) => s.key === NO_SET) ? [{ value: NO_SET, label: t('periods.noSet') }] : []),
  ]
  const into = sets.find((s) => s.key === target)
  const intoBell = target.startsWith('bell:')

  const trimmed = name.trim()
  const start = from ? minutesOf(from) : NaN
  const end = to ? minutesOf(to) : NaN
  const length = from && to && end > start ? end - start : null
  const backwards = !!from && !!to && end <= start
  const clash = !backwards && from && to ? into?.rows.find((r) => r.id !== row?.id && r.start < end && start < r.end) : undefined

  const conflict = t('periods.period.conflict')
  const fail = (err: unknown) => setError(writeError(err, conflict))
  const saved = () => {
    toast.success(t('periods.period.saved', { name: trimmed }))
    onClose()
  }

  const type = periodTypeFor(kind, row?.periodType)
  const bellPeriod = (base?: ClassPeriodDto): ClassPeriodDto => ({
    ...base,
    classPeriodName: trimmed,
    periodNumber: 0,
    periodType: type,
    startTime: from,
    endTime: to,
    durationMinutes: end - start,
    isAcademic: kind === 'class',
  })

  const save = async () => {
    setTried(true)
    setError(null)
    if (!trimmed || !from || !to || backwards || clash) return
    setBusy('save')
    try {
      if (!intoBell) {
        const periodSet = setLabelOf(target)
        if (!row) {
          const count = into?.rows.length ?? 0
          await createPeriod.mutateAsync({
            classPeriodName: trimmed,
            startTime: from,
            endTime: to,
            sortOrder: Math.min(count, 60),
            periodType: type as ClassPeriodType,
            isAcademic: kind === 'class',
            ...(periodSet && { periodSet }),
          })
          return saved()
        }
        const data: UpdateClassPeriodDto = {}
        if (trimmed !== row.name) data.classPeriodName = trimmed
        if (from !== row.startTime) data.startTime = from
        if (to !== row.endTime) data.endTime = to
        if (type !== (original?.periodType ?? row.periodType)) data.periodType = type as ClassPeriodType
        if ((kind === 'class') !== (original?.isAcademic ?? row.kind === 'class')) data.isAcademic = kind === 'class'
        if (target !== setKey) data.periodSet = periodSet
        if (Object.keys(data).length === 0) return onClose()
        await updatePeriod.mutateAsync({ periodId: row.id, data })
        return saved()
      }
      const toSchedule = schedules.find((s) => `bell:${s.bellScheduleId}` === target)
      if (!toSchedule) return
      const fromIndex = row ? bellRowIndex(row.id) : null
      if (row && target === setKey) {
        const base = toSchedule.classPeriods[fromIndex!]
        await updateBell.mutateAsync({ bellScheduleId: toSchedule.bellScheduleId, data: { classPeriods: bellPeriodsAfter(toSchedule.classPeriods, fromIndex, bellPeriod(base)) } })
        return saved()
      }
      // New, or moved from another bell set: add it to the new set first, then take it out of the old one.
      const fromSchedule = row ? schedules.find((s) => `bell:${s.bellScheduleId}` === setKey) : undefined
      const base = fromSchedule && fromIndex !== null ? fromSchedule.classPeriods[fromIndex] : undefined
      await updateBell.mutateAsync({ bellScheduleId: toSchedule.bellScheduleId, data: { classPeriods: bellPeriodsAfter(toSchedule.classPeriods, null, bellPeriod(base)) } })
      if (fromSchedule && fromIndex !== null) {
        await updateBell.mutateAsync({ bellScheduleId: fromSchedule.bellScheduleId, data: { classPeriods: bellPeriodsAfter(fromSchedule.classPeriods, fromIndex, null) } })
      }
      return saved()
    } catch (err) {
      fail(err)
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!row || !home) return
    setError(null)
    setBusy('delete')
    try {
      if (home.source === 'periods') {
        await deletePeriod.mutateAsync(row.id)
      } else {
        const schedule = schedules.find((s) => `bell:${s.bellScheduleId}` === setKey)
        if (!schedule) return
        if (schedule.classPeriods.length <= 1) {
          setError(t('periods.period.lastPeriod'))
          return
        }
        await updateBell.mutateAsync({ bellScheduleId: schedule.bellScheduleId, data: { classPeriods: bellPeriodsAfter(schedule.classPeriods, bellRowIndex(row.id), null) } })
      }
      toast.success(t('periods.period.deleted', { name: row.name }))
      onClose()
    } catch (err) {
      fail(err)
    } finally {
      setBusy(null)
    }
  }

  const title = row && home ? t('periods.period.title', { name: text.rowName(home, row) }) : t('periods.period.newTitle')
  return (
    <EditorPanel
      phone={phone}
      open
      title={title}
      onClose={onClose}
      saveLabel={t('periods.period.save')}
      onSave={() => void save()}
      saving={busy === 'save'}
      onDelete={row ? () => void remove() : undefined}
      deleteLabel={t('periods.period.delete')}
      confirmDelete={row && home ? t('periods.period.confirmDelete', { name: text.rowName(home, row) }) : undefined}
      deleting={busy === 'delete'}
      error={error}
    >
      <Field label={t('periods.period.name')} required error={tried && !trimmed ? t('periods.write.needName') : undefined}>
        <Input size="lg" className={INPUT} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('periods.table.starts')} required error={tried && !from ? t('periods.write.needTime') : undefined}>
          <Input size="lg" className={INPUT} type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field
          label={t('periods.table.ends')}
          required
          error={tried && !to ? t('periods.write.needTime') : tried && backwards ? t('periods.write.endAfterStart') : undefined}
        >
          <Input
            size="lg"
            className={INPUT}
            type="time"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            suffix={length !== null ? <span className="pe-3 text-xs tabular-nums text-[rgb(var(--text-tertiary))]">{text.minutes(length)}</span> : undefined}
          />
        </Field>
      </div>

      <Choice
        label={t('periods.table.kind')}
        value={kind}
        onChange={(v) => setKind(v as SetRowKind)}
        options={(['class', 'break', 'other'] as const).map((v) => ({ value: v, label: t(`periods.kind.${v}`) }))}
      />

      <Select label={t('periods.period.set')} size="lg" options={options} value={target} onChange={(v) => v && setTarget(v)} />

      {tried && clash && into ? (
        <p role="alert" className="m-0 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('periods.period.overlap', { name: text.rowName(into, clash), range: text.range(clash.start, clash.end) })}
        </p>
      ) : (
        <p className="m-0 rounded-xl border border-[rgb(var(--border-primary)/0.15)] px-3 py-2.5 text-sm text-[rgb(var(--text-secondary))]">{t('periods.period.rule')}</p>
      )}
    </EditorPanel>
  )
}
