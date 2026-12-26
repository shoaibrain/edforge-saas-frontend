import type { YearDay, YearMonth } from '../engine'
import { cn } from '../../../utils'
import { DayLegend, ExamRule, MARK_WORDS, type MarkWords } from './DayLegend'

export interface YearGridMonth extends YearMonth {
  id: string
  /** "February". */
  name: string
  /** "2027". */
  year: string
}

export interface YearGridProps {
  /** Built by `yearMonth`, in the school year's order. */
  months: readonly YearGridMonth[]
  /** The seven weekday letters, from the day the school's week starts on. */
  weekdays: readonly string[]
  /** The month's own address, and what a plain press does with it. */
  hrefFor: (id: string) => string
  onOpen: (id: string) => void
  words?: MarkWords
  className?: string
}

/** The whole year at once: closed days, exam days and today, nothing else (CL-9). */
export function YearGrid({ months, weekdays, hrefFor, onOpen, words = MARK_WORDS, className }: YearGridProps) {
  return (
    <div className={cn('grid grid-cols-4 content-start gap-3 p-4 touch:grid-cols-3 touch:phone:grid-cols-1 phone:px-0 phone:py-3', className)}>
      {months.map((month) => {
        const current = month.days.some((day) => day.today)
        return (
          <a
            key={month.id}
            data-month={month.id}
            href={hrefFor(month.id)}
            aria-label={`${month.name} ${month.year}`}
            aria-current={current ? 'date' : undefined}
            onClick={(event) => {
              // A new tab or window keeps the link's own behaviour.
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              onOpen(month.id)
            }}
            className={cn(
              'flex flex-col gap-1.5 rounded-[14px] p-3 text-text-primary no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
              current && 'shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]',
            )}
          >
            <span className="flex items-baseline justify-between">
              <b className="text-phone-subhead font-bold leading-5">{month.name}</b>
              <span className="text-xs font-normal leading-5.5 text-text-tertiary">{month.year}</span>
            </span>
            {/* The caption below says what the marks show. */}
            <div aria-hidden="true" className="grid grid-cols-7 gap-y-0.75">
              {weekdays.map((letter, i) => (
                <span key={i} className="text-center text-xs font-semibold leading-3.5 text-text-tertiary">
                  {letter}
                </span>
              ))}
              {month.days.map((day, i) => (
                <Day key={day.date} day={day} column={i === 0 ? month.lead + 1 : undefined} />
              ))}
            </div>
            <span className="min-h-4 text-xs leading-4 text-text-secondary">{month.note}</span>
          </a>
        )
      })}
      <DayLegend words={words} />
    </div>
  )
}

function Day({ day, column }: { day: YearDay; column?: number }) {
  return (
    <span
      data-day={day.date}
      style={column === undefined ? undefined : { gridColumnStart: column }}
      className={cn(
        'relative grid h-6 place-items-center text-xs leading-none tabular-nums phone:h-8 phone:text-phone-footnote phone:leading-none',
        day.weekend && 'text-text-tertiary',
        day.closed && 'bg-[color-mix(in_srgb,rgb(var(--text-secondary))_14%,transparent)] text-text-secondary',
        day.closed?.first && 'rounded-l-[7px]',
        day.closed?.last && 'rounded-r-[7px]',
      )}
    >
      <b className={cn('grid h-6 w-6 place-items-center rounded-full font-medium phone:h-7 phone:w-7', day.today && 'bg-tint font-bold text-on-tint')}>{day.number}</b>
      {day.exam && <ExamRule {...day.exam} />}
    </span>
  )
}
