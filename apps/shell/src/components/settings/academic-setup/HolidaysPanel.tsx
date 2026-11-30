import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  Button,
  DateInput,
  Field,
  IconButton,
  InlineAlert,
  Input,
  Modal,
  ModalFooter,
  PreviewApply,
  Select,
  type PreviewLine,
} from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { isRefusal, readApiError } from '@edforge/api-client'
import { adToBS, formatSchoolDate, formatSchoolDateRange } from '@edforge/date-utils'
import type { HolidaySeedResponse } from '@aibrains/shared-types'
import type { CreateHolidayDto, Holiday, HolidayType } from '@/services/tenant.service'
import { useCreateHoliday, useDeleteHoliday, useHolidaySeeds, useHolidays } from '@/hooks/useCalendar'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { useTenant } from '@/lib/shell-context'
import { ConfirmDeleteModal } from '../ConfirmDeleteModal'

const HOLIDAY_TYPES: HolidayType[] = ['federal', 'state', 'school', 'break', 'professional_development']

/** Seed entries as holidays: public and religious days are public holidays, multi-day blocks are breaks. */
function seedHolidays(seed: NonNullable<HolidaySeedResponse['seed']>): CreateHolidayDto[] {
  return [
    ...seed.singleDay.map(d => ({
      name: d.name,
      date: d.date,
      holidayType: (d.category === 'school_specific' ? 'school' : 'federal') as HolidayType,
    })),
    ...seed.blocks.map(b => ({ name: b.name, date: b.startDate, endDate: b.endDate, holidayType: 'break' as HolidayType })),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

interface HolidaysPanelProps {
  schoolId: string
  yearId: string
  yearStart?: string
  yearEnd?: string
  calendarSystem: string
  canCreate: boolean
  canDelete: boolean
}

export function HolidaysPanel({ schoolId, yearId, yearStart, yearEnd, calendarSystem, canCreate, canDelete }: HolidaysPanelProps) {
  const { t, i18n } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const { data: holidays = [], error } = useHolidays(schoolId, yearId)
  const deleteHoliday = useDeleteHoliday(schoolId, yearId)
  const [adding, setAdding] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [deleting, setDeleting] = useState<Holiday | null>(null)

  const takenDates = useMemo(() => new Set(holidays.map(h => h.date)), [holidays])
  const dateText = (h: { date: string; endDate?: string }) =>
    h.endDate && h.endDate !== h.date
      ? formatSchoolDateRange(h.date, h.endDate, 'medium', { calendar: calendarSystem, language: i18n.language })
      : formatSchoolDate(h.date, 'medium', { calendar: calendarSystem, language: i18n.language })

  const remove = () => {
    if (!deleting) return
    deleteHoliday.mutate(deleting.holidayId, {
      onSuccess: () => {
        toast.success(t('academicSetup.holidays.deleted'))
        setDeleting(null)
      },
      onError: onWriteError,
    })
  }

  return (
    <div className="mt-3 bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[rgb(var(--border-primary)/0.2)] flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('academicSetup.holidays.title')}</h3>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.holidays.description')}</p>
        </div>
        {canCreate && !isRefusal(error) && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSeeding(true)}>{t('academicSetup.holidays.fromList')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
              <Plus className="w-3.5 h-3.5" /> {t('academicSetup.holidays.add')}
            </Button>
          </div>
        )}
      </div>
      {isRefusal(error) ? (
        <div className="p-4">
          <InlineAlert variant="info">{t('academicSetup.holidays.refused')}</InlineAlert>
        </div>
      ) : holidays.length === 0 ? (
        <p className="px-4 py-3 text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.holidays.empty')}</p>
      ) : (
        <div className="py-1.5">
          {holidays.map(h => (
            <div key={h.holidayId} className="flex items-center gap-2.5 px-4 py-1">
              <span className="text-xs text-[rgb(var(--text-tertiary))] tabular-nums min-w-32">{dateText(h)}</span>
              <span className="text-xs font-medium text-[rgb(var(--text-secondary))]">{h.name}</span>
              <span className="text-xs text-[rgb(var(--text-tertiary))] ml-auto">
                {t(`academicSetup.holidays.types.${h.holidayType}`, { defaultValue: h.holidayType })}
              </span>
              {canDelete && (
                <IconButton
                  icon={Trash2}
                  signature="remove"
                  iconSize={12}
                  className="h-6 w-6"
                  label={t('academicSetup.holidays.delete', { name: h.name })}
                  onClick={() => setDeleting(h)}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {adding && (
        <AddHolidayModal
          schoolId={schoolId}
          yearId={yearId}
          yearStart={yearStart}
          yearEnd={yearEnd}
          calendarSystem={calendarSystem}
          takenDates={takenDates}
          onClose={() => setAdding(false)}
        />
      )}
      {seeding && (
        <HolidaySeedsModal
          schoolId={schoolId}
          yearId={yearId}
          yearStart={yearStart}
          takenDates={takenDates}
          dateText={dateText}
          onClose={() => setSeeding(false)}
        />
      )}
      <ConfirmDeleteModal
        open={deleting !== null}
        title={t('academicSetup.holidays.deleteTitle')}
        message={t('academicSetup.holidays.confirmDelete', { name: deleting?.name ?? '' })}
        isPending={deleteHoliday.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </div>
  )
}

function AddHolidayModal({ schoolId, yearId, yearStart, yearEnd, calendarSystem, takenDates, onClose }: {
  schoolId: string
  yearId: string
  yearStart?: string
  yearEnd?: string
  calendarSystem: string
  takenDates: Set<string>
  onClose: () => void
}) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const createHoliday = useCreateHoliday(schoolId, yearId)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [holidayType, setHolidayType] = useState<HolidayType>('school')

  // The server keys a holiday by its date, so a second one on the same day would replace the first.
  const dateError = !date
    ? undefined
    : takenDates.has(date)
      ? t('academicSetup.holidays.dateTaken')
      : (yearStart && date < yearStart.slice(0, 10)) || (yearEnd && date > yearEnd.slice(0, 10))
        ? t('academicSetup.holidays.outsideYear')
        : undefined
  const endError = endDate && date && endDate < date ? t('academicSetup.holidays.endAfterStart') : undefined
  const canSave = name.trim().length >= 2 && !!date && !dateError && !endError

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    createHoliday.mutate(
      { name: name.trim(), date, endDate: endDate || undefined, holidayType },
      {
        onSuccess: () => {
          toast.success(t('academicSetup.holidays.added'))
          onClose()
        },
        onError: onWriteError,
      },
    )
  }

  return (
    <Modal open onClose={onClose} title={t('academicSetup.holidays.addTitle')}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('academicSetup.holidays.name')} required>
          <Input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={100} />
        </Field>
        <div className="grid grid-cols-2 phone:grid-cols-1 gap-3">
          <DateInput label={t('academicSetup.holidays.date')} value={date} onChange={setDate} calendarSystem={calendarSystem} error={dateError} className="w-full" />
          <DateInput label={t('academicSetup.holidays.endDate')} value={endDate} onChange={setEndDate} calendarSystem={calendarSystem} error={endError} className="w-full" />
        </div>
        <Select
          label={t('academicSetup.holidays.type')}
          value={holidayType}
          onChange={v => { if (v) setHolidayType(v as HolidayType) }}
          options={HOLIDAY_TYPES.map(value => ({ value, label: t(`academicSetup.holidays.types.${value}`) }))}
        />
        <ModalFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={createHoliday.isPending} disabled={!canSave}>{t('academicSetup.holidays.add')}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

function HolidaySeedsModal({ schoolId, yearId, yearStart, takenDates, dateText, onClose }: {
  schoolId: string
  yearId: string
  yearStart?: string
  takenDates: Set<string>
  dateText: (h: { date: string; endDate?: string }) => string
  onClose: () => void
}) {
  const { t } = useTranslation('settings')
  const { archetype, country } = useTenant()
  const bsYear = yearStart ? adToBS(yearStart.slice(0, 10))?.year : undefined
  const seeds = useHolidaySeeds({ archetype: archetype ?? undefined, region: country ?? undefined, year: bsYear }, true)
  const createHoliday = useCreateHoliday(schoolId, yearId)
  const [applying, setApplying] = useState(false)
  const [failures, setFailures] = useState<{ name: string; message: string }[]>([])

  const seed = seeds.data?.seed ?? null
  const pending = seed ? seedHolidays(seed).filter(h => !takenDates.has(h.date)) : []
  const lines: PreviewLine[] = pending.map(h => ({
    id: h.date,
    tone: h.holidayType === 'break' ? 'gold' : 'teal',
    label: h.name,
    detail: `${dateText(h)} · ${t(`academicSetup.holidays.types.${h.holidayType}`)}`,
  }))
  const unavailable = !country || !bsYear || (seeds.isSuccess && !seed)

  const apply = async () => {
    setApplying(true)
    const failed: { name: string; message: string }[] = []
    for (const holiday of pending) {
      try {
        await createHoliday.mutateAsync(holiday)
      } catch (err) {
        failed.push({ name: holiday.name, message: isRefusal(err) ? t('common.refused') : readApiError(err).message })
        if (isRefusal(err)) break
      }
    }
    setApplying(false)
    setFailures(failed)
    if (failed.length === 0) {
      toast.success(t('academicSetup.holidays.seedsAdded', { count: pending.length }))
      onClose()
    }
  }

  return (
    <Modal open onClose={onClose} title={t('academicSetup.holidays.fromListTitle')} size="lg">
      {unavailable ? (
        <>
          <InlineAlert variant="info">{t('academicSetup.holidays.noList')}</InlineAlert>
          <ModalFooter>
            <Button variant="ghost" onClick={onClose}>{t('common.close')}</Button>
          </ModalFooter>
        </>
      ) : (
        <PreviewApply
          title={t('academicSetup.holidays.previewTitle')}
          summary={seed ? t('academicSetup.holidays.previewSummary', { year: seed.academicYearLabel }) : undefined}
          state={seeds.isPending ? 'loading' : seeds.isError ? 'failed' : 'ready'}
          loadingLabel={t('academicSetup.holidays.loadingList')}
          failed={{ message: t('academicSetup.holidays.listFailed'), retryLabel: t('common.retry'), onRetry: () => seeds.refetch() }}
          lines={lines}
          empty={t('academicSetup.holidays.allAdded')}
          refusal={failures.length > 0 ? (
            <InlineAlert variant="danger" title={t('academicSetup.holidays.someFailed', { count: failures.length })}>
              <ul className="list-disc ml-4">
                {failures.map(f => <li key={f.name}>{f.name}: {f.message}</li>)}
              </ul>
            </InlineAlert>
          ) : undefined}
          back={{ label: t('common.cancel'), onClick: onClose }}
          primary={pending.length > 0 ? {
            label: failures.length > 0
              ? t('academicSetup.holidays.retryRest', { count: pending.length })
              : t('academicSetup.holidays.addCount', { count: pending.length }),
            onClick: apply,
            busy: applying,
          } : undefined}
        />
      )}
    </Modal>
  )
}
