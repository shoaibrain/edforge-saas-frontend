import type { YearDay, YearMonth } from '../engine'
import { cn } from '../../../utils'
import { DayLegend, MARK_WORDS, type MarkWords } from './DayLegend'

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
  /** Opens the month. */
  onOpen: (id: string) => void
  words?: MarkWords
  className?: string
}

/** The whole year at once: closed days, exam days and today, nothing else (CL-9). */
export function YearGrid({ months, weekdays, onOpen, words = MARK_WORDS, className }: YearGridProps) {
  return (
    <div className={cn('grid grid-cols-4 content-start gap-3 p-4 touch:grid-cols-3 touch:phone:grid-cols-1 phone:px-0 phone:py-3', className)}>
      {months.map((month) => {
        const current = month.days.some((day) => day.today)
        return (
          <section key={month.id} data-month={month.id} className={cn('relative flex flex-col gap-1.5 rounded-[14px] p-3 text-text-primary', current && 'shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]')}>
            <h3 className="m-0 font-sans">
              {/* The button covers the month, so the whole card opens it while its name stays short. */}
              <button
                type="button"
                aria-current={current ? 'date' : undefined}
                onClick={() => onOpen(month.id)}
                className="flex w-full items-baseline justify-between border-0 bg-transparent p-0 text-left after:absolute after:inset-0 after:z-[1] after:rounded-[14px] after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[rgb(var(--border-focus))]"
              >
                <b className="text-phone-subhead font-bold leading-5">{month.name}</b> <span className="text-xs font-normal leading-5.5 text-text-tertiary">{month.year}</span>
              </button>
            </h3>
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
          </section>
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
      {day.exam && (
        <i data-exam="" className={cn('absolute -bottom-0.5 h-0.75 bg-area-academics-mark', day.exam.first ? 'left-1 rounded-l-xs' : 'left-0', day.exam.last ? 'right-1 rounded-r-xs' : 'right-0')} />
      )}
    </span>
  )
}
