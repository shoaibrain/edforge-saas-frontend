/**
 * Sets one bell on every school day from `from` to `to` (at most 100 days), or clears the
 * dates' own bell. One bulk-update request; days without a calendar row are skipped by the server.
 */

import { useId, useMemo, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { readDomainCode } from '@edforge/api-client/errors'
import { localDigits, minutesOf, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, Sheet, cn } from '@edforge/ui'
import type { BellScheduleResponseDto, BulkUpdateCalendarDatesResponse } from '@edforge/types/scheduling'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { schedulingErrorMessage } from '@/lib/scheduling/errors'
import { MAX_RANGE_DAYS, bellCoversRange, rangeDays, useApplyBellToDates } from './useApplyBellToDates'

const CLEAR = ''

export interface DateRangeBellSheetProps {
  open: boolean
  onClose: () => void
  schoolId: string
  /** The caller's `canEditCalendar`; without it the sheet never renders. */
  allowed: boolean
  /** Preselected bell; `null` preselects "Clear". */
  bellScheduleId?: string | null
  from?: string
  to?: string
}

export function DateRangeBellSheet({ open, onClose, schoolId, allowed, bellScheduleId, from: initialFrom = '', to: initialTo = '' }: DateRangeBellSheetProps) {
  const { t, i18n } = useTranslation('scheduling')
  const lang = i18n.language
  const calendarSystem = useSchoolSettings()?.calendarSystem ?? 'bikram_sambat'
  const today = useSchoolToday()
  const groupName = useId()
  const datesNoteId = useId()

  const initialChoice = bellScheduleId === null ? CLEAR : bellScheduleId
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)
  const [choice, setChoice] = useState<string | undefined>(initialChoice)
  const [result, setResult] = useState<{ cleared: boolean; counts: BulkUpdateCalendarDatesResponse }>()
  const [error, setError] = useState<string>()
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setFrom(initialFrom)
      setTo(initialTo)
      setChoice(initialChoice)
      setResult(undefined)
      setError(undefined)
    }
  }

  const bells = useBellSchedules(schoolId, open && allowed)
  const apply = useApplyBellToDates(schoolId)

  const days = rangeDays(from, to)
  const complete = !!from && !!to
  const backwards = complete && to < from
  const tooLong = days > MAX_RANGE_DAYS
  const rangeOk = complete && !backwards && !tooLong

  const eligible = useMemo(
    () => (bells.data?.items ?? []).filter((b) => (rangeOk ? bellCoversRange(b, from, to) : b.isActive)),
    [bells.data, rangeOk, from, to],
  )
  const chosen = choice === CLEAR ? CLEAR : eligible.some((b) => b.bellScheduleId === choice) ? choice : undefined

  if (!allowed) return null

  const n = (v: number) => localDigits(v, lang)
  const clock = (hhmm: string | undefined) => {
    const total = hhmm ? minutesOf(hhmm) : Number.NaN
    return Number.isNaN(total) ? '' : `${n(Math.floor(total / 60))}:${localDigits(String(total % 60).padStart(2, '0'), lang)}`
  }
  const hours = (b: BellScheduleResponseDto) => {
    const start = clock(b.startTime ?? b.classPeriods[0]?.startTime)
    const end = clock(b.endTime ?? b.classPeriods[b.classPeriods.length - 1]?.endTime)
    const periods = t('dateBell.periods', { count: b.instructionalPeriodCount })
    return start && end ? `${start} – ${end} · ${periods}` : periods
  }

  const edited = () => {
    setResult(undefined)
    setError(undefined)
  }

  const datesNote = !complete
    ? t('dateBell.pickDates')
    : backwards
      ? t('dateBell.backwards')
      : tooLong
        ? t('dateBell.tooLong', { count: days })
        : t('dateBell.days', { count: days })

  const save = () => {
    if (!rangeOk || chosen === undefined) return
    const cleared = chosen === CLEAR
    setError(undefined)
    apply.mutate(
      { from, to, bellScheduleId: cleared ? null : chosen },
      {
        onSuccess: (counts) => setResult({ cleared, counts }),
        onError: (err) => {
          const message = schedulingErrorMessage(err, (key, values) => t(key, values))
          setError(readDomainCode(err) === 'BELL_SCHEDULE_NOT_FOUND' ? t('dateBell.nothingChanged', { reason: message }) : message)
        },
      },
    )
  }

  const summary = result
    ? [
        t(result.cleared ? 'dateBell.cleared' : 'dateBell.set', { count: result.counts.updated }),
        ...(result.counts.skipped > 0 ? [t('dateBell.skipped', { count: result.counts.skipped })] : []),
      ].join(' · ')
    : undefined

  const row = (value: string, title: ReactNode, subtitle: ReactNode) => (
    <label
      key={value || 'clear'}
      className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-[rgb(var(--border-focus))]"
    >
      {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- an inset grouped row with a check, as the sheet boards draw it; a native radio keeps arrow keys and VoiceOver */}
      <input
        type="radio"
        name={groupName}
        value={value}
        checked={chosen === value}
        onChange={() => {
          setChoice(value)
          edited()
        }}
        className="sr-only"
      />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-base leading-snug', chosen === value ? 'font-semibold text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]')}>{title}</span>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">{subtitle}</span>
      </span>
      <Check aria-hidden className={cn('h-4.5 w-4.5 flex-none text-[rgb(var(--tint-ink))]', chosen === value ? 'visible' : 'invisible')} />
    </label>
  )

  const groupHeader = 'ef-hig-section-header m-0 px-4 pb-1.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]'
  const groupBody = 'flex flex-col divide-y divide-[rgb(var(--border-primary)/0.15)] overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]'
  const groupFoot = 'm-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]'

  const footer = result ? (
    <Button size="lg" className="w-full" onClick={onClose}>
      {t('dateBell.done')}
    </Button>
  ) : (
    <Button
      size="lg"
      className="w-full"
      onClick={save}
      disabled={!rangeOk || chosen === undefined}
      isLoading={apply.isPending}
      aria-describedby={datesNoteId}
    >
      {apply.isPending ? t('dateBell.saving') : t('dateBell.save')}
    </Button>
  )

  return (
    <Sheet open={open} onClose={onClose} title={t('dateBell.title')} appearance="grouped" closeDisabled={apply.isPending} closeOnBack footer={footer}>
      <div className="flex flex-col gap-6">
        <section className="flex flex-col">
          <h2 className={groupHeader}>{t('dateBell.datesHeader')}</h2>
          <div className={groupBody}>
            {([['from', from, setFrom], ['to', to, setTo]] as const).map(([key, value, set]) => (
              <div key={key} className="flex min-h-13 items-center gap-3 px-4 py-2">
                <span className="flex-1 text-base text-[rgb(var(--text-primary))]">{t(`dateBell.${key}`)}</span>
                <DateInput
                  value={value}
                  onChange={(iso) => {
                    set(iso)
                    edited()
                  }}
                  calendarSystem={calendarSystem}
                  label={t(`dateBell.${key}`)}
                  compact
                  today={today}
                  className="w-48"
                />
              </div>
            ))}
          </div>
          <p
            id={datesNoteId}
            aria-live="polite"
            className={cn(groupFoot, (backwards || tooLong) && 'font-semibold text-[rgb(var(--state-danger-fg))]')}
          >
            {datesNote}
          </p>
        </section>

        <section className="flex flex-col">
          <h2 className={groupHeader}>{t('dateBell.bellHeader')}</h2>
          {bells.isLoading ? (
            <p role="status" className={cn(groupBody, 'px-4 py-3 text-sm text-[rgb(var(--text-secondary))]')}>
              {t('dateBell.loading')}
            </p>
          ) : bells.isError ? (
            <p role="alert" className={cn(groupBody, 'px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]')}>
              {t('dateBell.failed')}
            </p>
          ) : (
            <div role="radiogroup" aria-label={t('dateBell.bellHeader')} className={groupBody}>
              {eligible.map((b) => row(b.bellScheduleId, b.bellScheduleName, hours(b)))}
              {row(CLEAR, t('dateBell.clear'), t('dateBell.clearHint'))}
            </div>
          )}
          <p className={groupFoot}>{eligible.length === 0 && rangeOk && !bells.isLoading ? t('dateBell.noBells') : t('dateBell.bellFooter')}</p>
        </section>

        {(summary || error) && (
          <p
            role={error ? 'alert' : 'status'}
            className={cn(
              'm-0 rounded-xl px-4 py-3 text-sm font-semibold',
              error ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
            )}
          >
            {error ?? summary}
          </p>
        )}
      </div>
    </Sheet>
  )
}
