import type { CSSProperties, MouseEvent } from 'react'
import type { TermDay, TermModel } from '../engine'
import { cn, focusRing } from '../../../utils'
import { isModifiedClick } from '../../data-table/row-href'
import { DayLegend, MARK_WORDS, type MarkWords } from './DayLegend'

export interface TermGridWords extends MarkWords {
  /** The table's name for a screen reader. */
  byWeek: (term: string) => string
  week: string
  numbered: (n: number) => string
  break: string
  /** What shapes the week; a heading only a screen reader hears. */
  about: string
  progress: (term: Pick<TermModel, 'count' | 'schoolDays' | 'done' | 'left'> & { week?: number }) => string
}

export const TERM_GRID_WORDS: TermGridWords = {
  ...MARK_WORDS,
  byWeek: (term) => `${term} by week`,
  week: 'Week',
  numbered: (n) => `Week ${n}`,
  break: 'Break',
  about: 'What is on',
  progress: ({ week, count, schoolDays, done, left }) => [week === undefined ? undefined : `Week ${week} of ${count}`, `${done} of ${schoolDays} school days done, ${left} left after today`].filter(Boolean).join(' · '),
}

export interface TermGridProps {
  /** Built by `termWeeks`. */
  term: TermModel
  /** "Winter term". */
  name: string
  today: string
  /** One for each school weekday, in the week's order. */
  weekdays: readonly { letter: string; name: string }[]
  /** "10", as the school's calendar counts the day. */
  formatNumber: (iso: string) => string
  /** "Feb 8". */
  formatDate: (iso: string) => string
  /** The address of the week that starts on this day. */
  hrefFor: (start: string) => string
  /** Opens that week without leaving the page. */
  onOpen: (start: string) => void
  words?: TermGridWords
  className?: string
}

const ROW =
  'grid min-h-11 grid-cols-[112px_repeat(var(--days),40px)_minmax(0,1fr)] items-center gap-x-1.5 rounded-xl px-2 phone:rounded-none py-1 text-text-primary phone:grid-cols-[72px_repeat(var(--days),minmax(0,1fr))] phone:gap-y-0.5 phone:py-2'

/** The term as its weeks (DR-072), one line each on what shapes it; a row opens that week. */
export function TermGrid({ term, name, today, weekdays, formatNumber, formatDate, hrefFor, onOpen, words = TERM_GRID_WORDS, className }: TermGridProps) {
  const days = { '--days': weekdays.length } as CSSProperties
  const current = term.current === undefined ? undefined : term.weeks[term.current]
  const open = (event: MouseEvent<HTMLElement>, start: string) => {
    if (isModifiedClick(event)) return
    event.preventDefault()
    onOpen(start)
  }
  return (
    <div className={cn('max-w-240 p-4 phone:px-0 phone:py-3', className)}>
      {current && <p className="m-0 mb-3 phone:px-4 text-phone-subhead leading-5.5 tabular-nums text-text-secondary">{words.progress({ ...term, week: current.number })}</p>}
      <div role="table" aria-label={words.byWeek(name)} style={days} className="flex flex-col">
        <div role="row" className={cn(ROW, 'min-h-7')}>
          <span role="columnheader" className="text-xs font-semibold leading-4 text-text-tertiary">
            {words.week}
          </span>
          {weekdays.map((weekday) => (
            <span key={weekday.name} role="columnheader" aria-label={weekday.name} className="text-center text-xs font-semibold leading-5.5 text-text-tertiary">
              {weekday.letter}
            </span>
          ))}
          <span role="columnheader" aria-label={words.about} className="phone:hidden" />
        </div>
        {term.weeks.map((week, i) => {
          const now = i === term.current
          return (
            <a
              key={week.start}
              role="row"
              href={hrefFor(week.start)}
              aria-current={now ? 'date' : undefined}
              onClick={(event) => open(event, week.start)}
              className={cn(
                ROW,
                'no-underline',
                now ? 'bg-[color-mix(in_srgb,rgb(var(--tint-soft))_40%,transparent)]' : i - 1 !== term.current && 'shadow-[inset_0_0.5px_0_rgb(var(--separator))]',
                focusRing,
                'focus-visible:ring-inset',
              )}
            >
              <span role="rowheader" className="flex flex-col">
                <b className={cn('text-phone-subhead leading-5', week.number === undefined ? 'font-medium text-text-secondary' : 'font-semibold')}>
                  {week.number === undefined ? words.break : words.numbered(week.number)}
                </b>{' '}
                <span className="text-xs leading-4 text-text-secondary">{formatDate(week.start)}</span>
              </span>
              {week.days.map((day) => (
                <Day key={day.date} day={day} today={today} number={formatNumber(day.date)} words={words} />
              ))}
              <span role="cell" className="pl-2.5 text-phone-footnote leading-4.5 text-text-secondary phone:col-[2/-1] phone:empty:hidden phone:px-0.5">
                {week.note}
              </span>
            </a>
          )
        })}
      </div>
      <DayLegend words={words} />
    </div>
  )
}

function Day({ day, today, number, words }: { day: TermDay; today: string; number: string; words: TermGridWords }) {
  const now = day.date === today
  const said = [day.closed && words.closed, day.exam && words.exam, now && words.today].filter(Boolean).join(', ')
  return (
    <span
      role="cell"
      data-day={day.date}
      className={cn(
        'grid h-8 place-items-center rounded-lg text-phone-footnote leading-none tabular-nums phone:h-7.5',
        day.outside ? 'text-text-tertiary' : (day.closed || day.date < today) && 'text-text-secondary',
        day.closed && 'bg-background-tertiary',
        now && 'bg-tint font-bold text-on-tint',
        !now &&
          day.exam &&
          /* allow-arbitrary-spacing: the line runs on across the days of a run, so it reaches half the gap on each side */
          "relative after:absolute after:-inset-x-[3px] after:-bottom-px after:h-[3px] after:bg-[rgb(var(--area-academics-mark))] after:content-['']",
      )}
    >
      {number}
      {said && <span className="sr-only">{`, ${said}`}</span>}
    </span>
  )
}
