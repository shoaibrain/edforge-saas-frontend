/**
 * The day a roll is read for: a button under the title that opens a month.
 * School days up to the last day offered can be chosen; days with no school
 * (the calendar's ledger) and days ahead cannot. A Bikram Sambat school gets
 * the calendar kit's BS month, the Gregorian day beneath each.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { CalendarMonth, Sheet, cn, useIsPhone } from '@edforge/ui'
import { bsMonthMatrix, bsMonthName, gregorianToBs, localDigits, useSchoolSettings } from '@edforge/date-utils'
import { useSchoolCalendarRange } from '../../../hooks/useDayStatus'
import { useWeekend } from '../../../hooks/useSchoolDays'
import { useAcademicsI18n } from '../../../lib/i18n'
import { monthDays, shiftMonth, weekdayNames } from '../../../lib/take-attendance'
import { useDayWords } from './day-words'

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
  const bs = useSchoolSettings()?.calendarSystem === 'bikram_sambat'
  const words = useDayWords()
  const bsOf = (d: string) => {
    const { year, month } = gregorianToBs(d)
    return { year, month }
  }
  const [bsMonth, setBsMonth] = useState(() => (bs ? bsOf(day) : null))
  const shownBs = bs ? (bsMonth ?? bsOf(day)) : null
  const stepBs = (by: number) => {
    if (!shownBs) return
    const index = shownBs.year * 12 + shownBs.month - 1 + by
    setBsMonth({ year: Math.floor(index / 12), month: (index % 12) + 1 })
  }
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const format = (d: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(at(d))

  const days = monthDays(month)
  const bsDays = shownBs ? bsMonthMatrix(shownBs.year, shownBs.month, 0).flat().filter((c) => c.inMonth).map((c) => c.ad) : null
  const first = bsDays?.[0] ?? days.first
  const end = bsDays?.[bsDays.length - 1] ?? days.last
  const calendar = useSchoolCalendarRange(schoolId, first, end < last ? end : last, open)
  const { weekend } = useWeekend(schoolId, open)
  const barred = (d: string) => {
    if (d > last) return t(last === today ? 'takeAttendance.day.ahead' : 'takeAttendance.day.closed')
    // The calendar's own word for a day wins; a day it does not list follows the school's week.
    const listed = calendar.data?.get(d)?.isInstructionalDay
    if (listed === false || (listed === undefined && weekend.includes(at(d).getUTCDay()))) return t('takeAttendance.day.noSchool')
    return calendar.isLoading ? t('takeAttendance.loading') : undefined
  }
  const choose = (d: string) => {
    close()
    onChoose(d)
  }
  const bsTitle = shownBs && `${bsMonthName(shownBs.month, words.ne ? 'ne' : 'en')} ${words.ne ? localDigits(String(shownBs.year), 'ne') : shownBs.year}`
  const bsName = (by: number) => shownBs && bsMonthName(((shownBs.month - 1 + by + 12) % 12) + 1, words.ne ? 'ne' : 'en')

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
    // The kit's month moves its own focus.
    if (bs) return
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    const from = (e.target as HTMLElement).dataset.date
    if (!by || !from) return
    e.preventDefault()
    const to = at(from)
    to.setUTCDate(to.getUTCDate() + by)
    e.currentTarget.querySelector<HTMLElement>(`[data-date="${to.toISOString().slice(0, 10)}"]:enabled`)?.focus()
  }

  const grid = (
    <div onKeyDown={onKeyDown} className="text-sm leading-[1.55]">
      <div className="mb-2 flex items-center gap-1">
        <b className="min-w-0 flex-1 text-[rgb(var(--text-primary))]">{bsTitle ?? format(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className={ARROW} aria-label={bsName(-1) ?? format(`${shiftMonth(month, -1)}-01`, { month: 'long' })} onClick={() => (bs ? stepBs(-1) : setMonth(shiftMonth(month, -1)))}>
          <ChevronLeft aria-hidden="true" className="h-4.5 w-4.5" />
        </button>
        <button type="button" className={ARROW} aria-label={bsName(1) ?? format(`${shiftMonth(month, 1)}-01`, { month: 'long' })} disabled={bs ? end >= last : shiftMonth(month, 1) > last.slice(0, 7)} onClick={() => (bs ? stepBs(1) : setMonth(shiftMonth(month, 1)))}>
          <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" />
        </button>
      </div>
      {shownBs ? (
        <CalendarMonth
          year={shownBs.year}
          month={shownBs.month}
          today={today}
          selected={day}
          legend={false}
          daysOff={weekend}
          disabledDay={barred}
          onSelect={choose}
          onMonthChange={(next) => setBsMonth(next)}
        />
      ) : (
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
          const why = barred(d)
          return (
            <button
              key={d}
              type="button"
              data-date={d}
              disabled={!!why}
              aria-current={d === day ? 'date' : undefined}
              aria-label={[format(d, { weekday: 'long', month: 'long', day: 'numeric' }), why].filter(Boolean).join(', ')}
              onClick={() => choose(d)}
              className={cn(
                'h-11 w-11 rounded-full text-sm leading-[1.55] tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))] disabled:cursor-default disabled:text-[rgb(var(--text-secondary))] disabled:opacity-[0.38]',
                d === day ? 'bg-[rgb(var(--tint))] font-semibold text-[rgb(var(--on-tint))]' : d === today ? 'font-semibold text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
      )}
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
        aria-label={t('takeAttendance.day.button', { day: words.long(day) })}
        onClick={() => {
          setMonth(day.slice(0, 7))
          if (bs) setBsMonth(bsOf(day))
          setOpen((o) => !o)
        }}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[rgb(var(--background-tertiary))] pl-3.5 pr-3 text-sm font-medium leading-5.5 text-[rgb(var(--text-primary))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]"
      >
        <Calendar aria-hidden="true" className="h-4 w-4" />
        {words.pill(day)}
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </button>
      {phone ? (
        <Sheet open={open} onClose={close} ariaLabel={t('takeAttendance.day.choose')} panelElement="div" className="!bg-[rgb(var(--background-elevated))]">
          {grid}
        </Sheet>
      ) : (
        open && (
          <div role="dialog" aria-label={t('takeAttendance.day.choose')} className={cn('absolute left-0 top-full z-20 mt-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-elevated))] p-4 shadow-[var(--shadow-float)]', bs ? 'w-105' : 'w-85')}>
            {grid}
          </div>
        )
      )}
    </div>
  )
}

const ARROW =
  'grid h-9 w-9 place-items-center rounded-full text-[rgb(var(--tint))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))] disabled:opacity-40'
