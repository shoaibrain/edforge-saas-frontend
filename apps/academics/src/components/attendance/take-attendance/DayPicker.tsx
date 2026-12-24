/**
 * The day a roll is read for: a button under the title that opens a month.
 * School days up to the last day offered can be chosen; days with no school
 * (the calendar's ledger) and days ahead cannot.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Sheet, cn, useIsPhone } from '@edforge/ui'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { useAcademicsI18n } from '../../../lib/i18n'
import { monthDays, shiftMonth, weekdayNames } from '../../../lib/take-attendance'

export interface DayPickerProps {
  schoolId: string
  /** The day shown. */
  day: string
  today: string
  /** The last day offered: today, or the day a closed classroom closed. */
  last: string
  /** The line under the month. */
  note: string
  onChoose: (day: string) => void
}

const at = (day: string) => new Date(`${day}T12:00:00Z`)

export function DayPicker({ schoolId, day, today, last, note, onChoose }: DayPickerProps) {
  const { t, locale } = useAcademicsI18n()
  const phone = useIsPhone()
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(day.slice(0, 7))
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const format = (d: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(at(d))

  const days = monthDays(month)
  const calendar = useSchoolCalendarRange(schoolId, days.first, days.last < last ? days.last : last, open)

  useEffect(() => {
    if (!open || phone) return
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open, phone])

  const close = () => {
    setOpen(false)
    button.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    const from = (e.target as HTMLElement).dataset.date
    if (!by || !from) return
    e.preventDefault()
    const to = at(from)
    to.setUTCDate(to.getUTCDate() + by)
    e.currentTarget.querySelector<HTMLElement>(`[data-date="${to.toISOString().slice(0, 10)}"]:enabled`)?.focus()
  }

  const grid = (
    <div onKeyDown={onKeyDown}>
      <div className="mb-2 flex items-center gap-1">
        <b className="min-w-0 flex-1 text-sm text-[rgb(var(--text-primary))]">{format(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className={ARROW} aria-label={format(`${shiftMonth(month, -1)}-01`, { month: 'long' })} onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
        </button>
        <button type="button" className={ARROW} aria-label={format(`${shiftMonth(month, 1)}-01`, { month: 'long' })} disabled={shiftMonth(month, 1) > last.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" />
        </button>
      </div>
      <div className="grid grid-cols-7 justify-items-center gap-0.5">
        {weekdayNames(locale).map((name) => (
          <span key={name} aria-hidden="true" className="h-6 text-xs text-[rgb(var(--text-secondary))]">
            {name}
          </span>
        ))}
        {Array.from({ length: days.lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {days.dates.map((d) => {
          const ahead = d > last
          const shut = calendar.data?.get(d)?.isInstructionalDay === false
          return (
            <button
              key={d}
              type="button"
              data-date={d}
              disabled={ahead || shut || calendar.isLoading}
              aria-current={d === day ? 'date' : undefined}
              aria-label={[
                format(d, { weekday: 'long', month: 'long', day: 'numeric' }),
                shut && t('takeAttendance.day.noSchool'),
                ahead && t(last === today ? 'takeAttendance.day.ahead' : 'takeAttendance.day.closed'),
              ].filter(Boolean).join(', ')}
              onClick={() => {
                close()
                onChoose(d)
              }}
              className={cn(
                'h-11 w-11 rounded-full text-sm tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))] disabled:cursor-default disabled:opacity-40',
                d === day ? 'bg-[rgb(var(--tint))] font-semibold text-[rgb(var(--on-tint))]' : d === today ? 'font-semibold text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
      <p className="m-0 mt-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]">{note}</p>
    </div>
  )

  return (
    // Escape is heard here: focus stays on the date button until it moves into the month.
    <div ref={root} className="relative mb-3.5 self-start" onKeyDown={(e) => e.key === 'Escape' && open && close()}>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('takeAttendance.day.button', { day: format(day, { weekday: 'long', month: 'long', day: 'numeric' }) })}
        onClick={() => {
          setMonth(day.slice(0, 7))
          setOpen((o) => !o)
        }}
        className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] px-3.5 text-sm font-medium text-[rgb(var(--text-primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]"
      >
        <Calendar aria-hidden="true" className="h-4.5 w-4.5" />
        {format(day, { weekday: 'short', month: 'short', day: 'numeric' })}
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </button>
      {phone ? (
        <Sheet open={open} onClose={close} ariaLabel={t('takeAttendance.day.choose')}>
          {grid}
        </Sheet>
      ) : (
        open && (
          <div role="dialog" aria-label={t('takeAttendance.day.choose')} className="absolute left-0 top-full z-20 mt-2 w-85 rounded-[var(--radius-lg)] bg-[rgb(var(--background-elevated))] p-4 shadow-[var(--shadow-float)]">
            {grid}
          </div>
        )
      )}
    </div>
  )
}

const ARROW =
  'grid h-9 w-9 place-items-center rounded-full text-[rgb(var(--tint-ink))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))] disabled:opacity-40'
