/**
 * Picks one of the school's ClassPeriods by id. There is no free-text name:
 * a period that doesn't exist yet is made through the caller's `onCreate`.
 */

import { useId } from 'react'
import { Coffee, Plus } from 'lucide-react'
import type { ClassPeriodResponseDto } from '@aibrains/shared-types'
import { minutesOf, localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { useClassPeriods } from '@/hooks/useClassPeriods'
import { inPeriodSet } from './period-set'

export interface ClassPeriodPickerProps {
  schoolId: string
  /** `undefined` lists every period; `null` only those in no set; a name only that set's. */
  periodSet?: string | null
  value: string | null
  onChange: (classPeriodId: string) => void
  /** Shows "New period"; the caller opens its own creation path. */
  onCreate?: () => void
  /** Accessible name of the list; defaults to "Periods". */
  label?: string
  className?: string
}

export function ClassPeriodPicker({ schoolId, periodSet, value, onChange, onCreate, label, className }: ClassPeriodPickerProps) {
  const { t, i18n } = useTranslation('scheduling')
  const name = useId()
  const { data, isLoading, isError } = useClassPeriods(schoolId)
  const lang = i18n.language
  const n = (v: number) => localDigits(v, lang)
  const time = (hhmm: string) => {
    const total = minutesOf(hhmm)
    return Number.isNaN(total) ? hhmm : `${n(Math.floor(total / 60))}:${localDigits(String(total % 60).padStart(2, '0'), lang)}`
  }
  const short = (p: ClassPeriodResponseDto) => {
    const num = /(\d+)\s*$/.exec(p.classPeriodName)?.[1]
    return num ? t('bell.short', { n: n(Number(num)) }) : Array.from(p.classPeriodName.trim())[0] ?? ''
  }

  const periods = (data?.items ?? []).filter((p) => inPeriodSet(p, periodSet)).sort((a, b) => a.sortOrder - b.sortOrder || minutesOf(a.startTime) - minutesOf(b.startTime))

  const create = onCreate && (
    <button
      type="button"
      onClick={onCreate}
      className="inline-flex h-11 items-center gap-1.5 self-start rounded-lg px-2 text-sm font-semibold text-[rgb(var(--area-academics-ink))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
    >
      <Plus aria-hidden className="h-4 w-4" />
      {t('periods.new')}
    </button>
  )

  if (isLoading) return <p className="text-sm text-[rgb(var(--text-secondary))]">{t('periods.loading')}</p>
  if (isError) return <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">{t('periods.failed')}</p>

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {periods.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('periods.none')}</p>
      ) : (
        <div role="radiogroup" aria-label={label ?? t('periods.label')} className="flex flex-col gap-2">
          {periods.map((p) => {
            const checked = p.periodId === value
            const brk = !p.isAcademic
            return (
              <label
                key={p.periodId}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-3.5 rounded-xl border px-3.5 py-3 transition-colors',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[rgb(var(--border-focus))] has-[:focus-visible]:ring-offset-2',
                  checked
                    ? 'border-[rgb(var(--area-academics))] bg-[rgb(var(--area-academics-soft)/0.45)] shadow-[inset_0_0_0_1px_rgb(var(--area-academics))]'
                    : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
                )}
              >
                {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- the board's period row (badge, name, times) is not a RadioGroup option; a native radio keeps arrow keys and VoiceOver */}
                <input
                  type="radio"
                  name={name}
                  value={p.periodId}
                  checked={checked}
                  onChange={() => onChange(p.periodId)}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    'flex h-10 w-10 flex-none items-center justify-center rounded-[11px] font-extrabold',
                    brk
                      ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
                      : checked
                        ? 'bg-[rgb(var(--area-academics))] text-[rgb(var(--text-on-accent))]'
                        : 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
                  )}
                >
                  {brk ? <Coffee className="h-5 w-5" /> : short(p)}
                </span>
                <span className="min-w-0 flex-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
                  <b className="block text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">
                    {t('bell.editorTitle', { name: p.classPeriodName, from: time(p.startTime), to: time(p.endTime) })}
                  </b>
                  {t('bell.min', { n: n(p.durationMinutes) })}
                </span>
              </label>
            )
          })}
        </div>
      )}
      {create}
    </div>
  )
}
