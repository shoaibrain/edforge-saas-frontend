/**
 * A month of the child's school calendar with the asked days drawn on it, the
 * month being the school's own (Bikram Sambat or Gregorian). Days
 * the school is closed stay hollow; a day the calendar doesn't hold is drawn
 * plain, and no count of school days is given for a run that has one.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@edforge/ui'
import { bsOf, formatSchoolDate, getBsMonthNames, getDaysInBSMonth, localDigits, useSchoolSettings } from '@edforge/date-utils'
import { getCalendarDates } from '../../../services/calendar.service'

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const DAY = 86_400_000
const at = (day: string) => Date.parse(`${day}T00:00:00Z`)
const between = (first: string, last: string) => Array.from({ length: Math.round((at(last) - at(first)) / DAY) + 1 }, (_, i) => iso(at(first) + i * DAY))

/** The month a day falls in: its first and last day, its heading and the number each day is drawn with. */
function monthOf(day: string, bikramSambat: boolean, language: string) {
  const bs = bikramSambat ? bsOf(day) : null
  if (bs) {
    const first = iso(at(day) - (bs.day - 1) * DAY)
    return {
      first,
      last: iso(at(first) + (getDaysInBSMonth(bs.year, bs.month) - 1) * DAY),
      title: localDigits(`${getBsMonthNames(language.startsWith('ne') ? 'ne' : 'en')[bs.month - 1]} ${bs.year}`, language),
      num: (d: string) => localDigits(String(bsOf(d)?.day ?? ''), language),
    }
  }
  const [y, m] = day.split('-').map(Number) as [number, number]
  const first = `${day.slice(0, 7)}-01`
  return {
    first,
    last: iso(Date.UTC(y, m, 0)),
    title: new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(at(first)),
    num: (d: string) => String(Number(d.slice(8))),
  }
}

export function useSchoolDays(schoolId: string, first: string, last: string) {
  const query = useQuery({
    queryKey: ['calendar-dates', schoolId, first, last],
    queryFn: () => getCalendarDates(schoolId, { startDate: first, endDate: last, limit: 100 }),
    staleTime: 5 * 60_000,
  })
  const read = new Map((query.data?.items ?? []).map((d) => [d.date.slice(0, 10), d]))
  const closed = (day: string) => {
    const d = read.get(day)
    return !!d && (d.isHoliday === true || d.isInstructionalDay === false)
  }
  const all = between(first, last)
  const count = all.every((day) => read.has(day)) ? all.filter((day) => !closed(day)).length : null
  return { closed, count }
}

export function LeaveCalendar({ schoolId, from, to, today, onPick }: { schoolId: string; from: string; to: string; today: string; onPick?: (day: string) => void }) {
  const { t, i18n } = useTranslation('messages')
  const [shown, setShown] = useState(from)
  const bikramSambat = useSchoolSettings()?.calendarSystem === 'bikram_sambat'
  const { first, last, title, num } = monthOf(shown, bikramSambat, i18n.language || 'en')
  const { closed } = useSchoolDays(schoolId, first, last)
  const lead = new Date(at(first)).getUTCDay()
  const style = { language: i18n.language, timeZone: 'UTC' }
  const turn = (by: -1 | 1) => setShown(iso(by < 0 ? at(first) - DAY : at(last) + DAY))
  /** A day of the month before or after, there to fill the week. */
  const outside = (day: string) => (
    <span key={day} aria-hidden="true" className="grid min-h-11 place-items-center text-base tabular-nums text-[rgb(var(--text-tertiary))]">
      {num(day)}
    </span>
  )
  const nav = 'grid h-11 w-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[rgb(var(--tint))]'
  return (
    <div role="group" aria-label={title} className="my-1.5 rounded-[var(--radius-md)] border border-[rgb(var(--separator))] px-1.5 pt-1.5 pb-2">
      <div className="flex items-center justify-between">
        <button type="button" className={nav} aria-label={t('leave.previousMonth')} onClick={() => turn(-1)}>
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <b className="text-base font-semibold">{title}</b>
        <button type="button" className={nav} aria-label={t('leave.nextMonth')} onClick={() => turn(1)}>
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={`weekday-${i}`} aria-hidden="true" className="pb-1 text-center text-xs font-semibold text-[rgb(var(--text-secondary))]">
            {new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + i))}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => outside(iso(at(first) - (lead - i) * DAY)))}
        {between(first, last).map((day) => {
          const inside = day >= from && day <= to
          const off = closed(day)
          return (
            <button
              key={day}
              type="button"
              disabled={!onPick || day < today}
              aria-pressed={inside}
              aria-label={[formatSchoolDate(day, 'weekday', style), off && t('leave.closed')].filter(Boolean).join(', ')}
              onClick={() => onPick?.(day)}
              className={cn(
                'min-h-11 border-0 bg-transparent text-base tabular-nums text-[rgb(var(--text-primary))] enabled:cursor-pointer',
                off && 'text-[rgb(var(--text-secondary))]',
                day === today && 'underline decoration-2 underline-offset-4',
                inside && !off && 'bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]',
                inside && off && 'rounded-[10px] outline-dashed outline-[1.5px] -outline-offset-4 outline-[rgb(var(--separator))] line-through',
                inside && day === from && 'rounded-l-[10px] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
                inside && day === to && 'rounded-r-[10px] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
              )}
            >
              {num(day)}
            </button>
          )
        })}
        {Array.from({ length: (7 - ((lead + between(first, last).length) % 7)) % 7 }, (_, i) => outside(iso(at(last) + (i + 1) * DAY)))}
      </div>
    </div>
  )
}
