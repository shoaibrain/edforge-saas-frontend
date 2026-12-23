import type { CSSProperties } from 'react'
import type { TermDay, TermModel } from '../engine'
import { cn } from '../../../utils'
import { DayLegend, ExamRule, MARK_WORDS, type MarkWords } from './DayLegend'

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
  /** Opens the week that starts on this day. */
  onOpen: (start: string) => void
  words?: TermGridWords
  className?: string
}

const ROW =
  'relative grid min-h-11 grid-cols-[112px_repeat(var(--days),40px)_minmax(0,1fr)] items-center gap-x-1.5 rounded-xl px-2 py-1 text-text-primary phone:grid-cols-[72px_repeat(var(--days),minmax(0,1fr))] phone:gap-y-0.5 phone:py-2'

/** The term as its weeks (DR-072), one line each on what shapes it; a row opens that week. */
export function TermGrid({ term, name, today, weekdays, formatNumber, formatDate, onOpen, words = TERM_GRID_WORDS, className }: TermGridProps) {
  const days = { '--days': weekdays.length } as CSSProperties
  const current = term.current === undefined ? undefined : term.weeks[term.current]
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
            <div
              key={week.start}
              role="row"
              data-week={week.start}
              className={cn(ROW, now ? 'bg-[color-mix(in_srgb,rgb(var(--tint-soft))_40%,transparent)]' : i - 1 !== term.current && 'shadow-[inset_0_0.5px_0_rgb(var(--separator))]')}
            >
              <span role="rowheader">
                <button
                  type="button"
                  aria-current={now ? 'date' : undefined}
                  onClick={() => onOpen(week.start)}
                  className="flex w-full flex-col border-0 bg-transparent p-0 text-left after:absolute after:inset-0 after:z-[1] after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[rgb(var(--border-focus))]"
                >
                  <b className={cn('text-phone-subhead leading-5', week.number === undefined ? 'font-medium text-text-secondary' : 'font-semibold')}>
                    {week.number === undefined ? words.break : words.numbered(week.number)}
                  </b>{' '}
                  <span className="text-xs font-normal leading-4 text-text-secondary">{formatDate(week.start)}</span>
                </button>
              </span>
              {week.days.map((day, column) => (
                <Day key={day.date} day={day} rule={ruleAt(week.days, column)} today={today} number={formatNumber(day.date)} words={words} />
              ))}
              <span role="cell" className="pl-2.5 text-phone-footnote leading-4.5 text-text-secondary phone:col-[2/-1] phone:empty:hidden phone:px-0.5">
                {week.note}
              </span>
            </div>
          )
        })}
      </div>
      <DayLegend words={words} />
    </div>
  )
}

/** From the week's first exam day to its last, under a day off, as the Year draws it. */
function ruleAt(days: readonly TermDay[], column: number) {
  const exams = days.map((day) => day.exam)
  const [first, last] = [exams.indexOf(true), exams.lastIndexOf(true)]
  return first >= 0 && column >= first && column <= last ? { first: column === first, last: column === last } : undefined
}

function Day({ day, today, number, rule, words }: { day: TermDay; today: string; number: string; rule?: { first: boolean; last: boolean }; words: TermGridWords }) {
  const now = day.date === today
  const said = [day.closed && words.closed, day.exam && words.exam, now && words.today].filter(Boolean).join(', ')
  return (
    <span
      role="cell"
      data-day={day.date}
      className={cn(
        'relative grid h-8 place-items-center rounded-lg text-phone-footnote leading-none tabular-nums phone:h-7.5',
        day.outside ? 'text-text-tertiary' : (day.closed || day.date < today) && 'text-text-secondary',
        day.closed && 'bg-background-tertiary',
        now && 'bg-tint font-bold text-on-tint',
      )}
    >
      {number}
      {rule && <ExamRule {...rule} className={cn(!rule.first && '-left-0.75', !rule.last && '-right-0.75')} />}
      {said && <span className="sr-only">{`, ${said}`}</span>}
    </span>
  )
}
