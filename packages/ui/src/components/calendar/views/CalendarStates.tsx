import { useId, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../../../utils'
import { Skeleton } from '../../Skeleton'

export interface CalendarEmptyWords {
  kicker: string
  start: (year: string) => string
  startLine: (source: string) => string
  length: (days: number) => string
  waiting: (school: string) => string
  waitingLine: string
}

export const CALENDAR_EMPTY_WORDS: CalendarEmptyWords = {
  kicker: 'Nothing on the calendar yet',
  start: (year) => `Start with the ${year} public holidays`,
  startLine: (source) => `They come from ${source}. Untick any day your school stays open, then save. Teachers and parents see them straight away.`,
  length: (days) => (days === 1 ? '1 day' : `${days} days`),
  waiting: (school) => `${school} hasn’t added its dates yet`,
  waitingLine: 'Holidays, events and exams show here as soon as the school adds them.',
}

export interface PublicHoliday {
  id: string
  /** "Nov 25 to 27". */
  when: string
  name: string
  days: number
}

export interface CalendarEmptyProps {
  school: string
  /** For whoever can add the school's days off: the public holidays, ready to check. Everyone else gets one quiet line. */
  start?: {
    /** "2026–27". */
    year: string
    /** Where the list is from: "the federal list". */
    source: string
    holidays: readonly PublicHoliday[]
    /** "And the rest of the year, from August to June". */
    rest?: string
    /** The buttons, the filled one first. */
    actions: ReactNode
  }
  words?: CalendarEmptyWords
  className?: string
}

const LINE = 'border-t-[0.5px] border-separator py-2.5'

/** Every view of a school that has no dates yet (CL-6). Goes in a `CalendarPane`. */
export function CalendarEmpty({ school, start, words = CALENDAR_EMPTY_WORDS, className }: CalendarEmptyProps) {
  const heading = useId()
  return (
    <section aria-labelledby={heading} className={cn('mx-auto my-2 box-border flex max-w-140 flex-col gap-2.5 px-7 pb-6 pt-7 text-phone-subhead text-text-primary phone:m-0 phone:max-w-none phone:px-4.5 phone:pb-4.5 phone:pt-5', className)}>
      <p className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{words.kicker}</p>
      <h2 id={heading} className="m-0 text-phone-title3 font-bold leading-7 tracking-normal">
        {start ? words.start(start.year) : words.waiting(school)}
      </h2>
      <p className="m-0 leading-5.25 text-text-secondary">{start ? words.startLine(start.source) : words.waitingLine}</p>
      {start && (
        <>
          <ul className="mb-1 mt-1.5 list-none p-0">
            {start.holidays.map((holiday) => (
              <li key={holiday.id} className={cn('flex items-baseline gap-3.5 leading-5 phone:flex-wrap phone:gap-x-2.5 phone:gap-y-0', LINE)}>
                <span className="w-42 flex-none tabular-nums text-text-secondary phone:w-full phone:text-phone-footnote phone:leading-4.5">{holiday.when}</span>
                <b className="min-w-0 flex-1 font-semibold">{holiday.name}</b>
                <span className="text-phone-footnote leading-5 tabular-nums text-text-tertiary">{words.length(holiday.days)}</span>
              </li>
            ))}
            {start.rest && <li className={cn('text-sm leading-5 text-text-secondary', LINE)}>{start.rest}</li>}
          </ul>
          <div className="mt-1.5 flex flex-wrap gap-2 phone:flex-col">{start.actions}</div>
        </>
      )}
    </section>
  )
}

/** What a page says over a calendar that is missing a part, beside "Try again". */
export const CALENDAR_ERROR_WORDS = {
  /** The names of the layers that didn't load: "Fees". */
  layers: (names: readonly string[]) => `Couldn’t load the ${names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`} ${names.length === 1 ? 'layer' : 'layers'}. Everything else on the calendar is up to date.`,
  classes: 'Couldn’t load your classes. Everything else on the calendar is up to date.',
  cover: 'Couldn’t load who is covering today. Classes and attendance are up to date.',
}

const spread = (index: number) => `${40 + ((index * 13) % 40)}%`
const many = (length: number) => Array.from({ length }, (_, i) => i)

/** Week, Schedule, Term, Year and a person's own Day while they load; Month has 8 rows. Goes in a `CalendarPane`, in the page's `LoadingState`. */
export function CalendarSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-5.5 px-4.5 py-3">
      {many(rows).map((row) => (
        <div key={row} className="flex items-center gap-6">
          <Skeleton className="w-16" />
          <Skeleton style={{ width: spread(row) }} />
        </div>
      ))}
    </div>
  )
}

const BREAK_AFTER = 3
const PERIODS = 8
const COLUMNS: CSSProperties = { gridTemplateColumns: `76px repeat(${BREAK_AFTER}, minmax(0, 1fr)) 36px repeat(${PERIODS - BREAK_AFTER}, minmax(0, 1fr))` }

/** The school's Day while it loads. Goes in a `CalendarPane`, in the page's `LoadingState`. */
export function ClassWallSkeleton() {
  const periods = many(PERIODS).map((period) => ({ period, className: period === BREAK_AFTER ? 'col-start-6' : undefined }))
  return (
    <div className="border-b-[0.5px] border-separator px-5 pb-5 pt-4.5">
      <Skeleton className="mb-4 h-3.25 w-[46%]" />
      <div style={COLUMNS} className="mb-1 grid gap-x-1 border-b-[0.5px] border-separator pb-1.5 pt-2">
        <span />
        {periods.map(({ period, className }) => (
          <span key={period} className={cn('flex h-4 items-center px-1.5', className)}>
            <Skeleton className="h-3 w-3/5" />
          </span>
        ))}
      </div>
      {many(14).map((row) => (
        <div key={row} style={COLUMNS} className={cn('relative mb-1 grid h-6.5 items-center gap-x-1', row > 0 && row % 3 === 0 && "mt-3 before:absolute before:inset-x-0 before:-top-1.25 before:border-t-[0.5px] before:border-separator before:content-['']")}>
          <Skeleton className="h-3 w-8.5" />
          {periods.map(({ period, className }) => (
            <span key={period} className={cn('h-6.5 rounded-md bg-[rgb(var(--text-tertiary)/0.12)]', className)} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** The same on a phone. */
export function PhoneClassWallSkeleton() {
  return (
    <div className="border-b-[0.5px] border-separator pb-4 pt-3.5">
      <div className="px-3">
        <Skeleton className="mb-4 h-3.25 w-[70%]" />
      </div>
      {many(PERIODS).map((row) => (
        <div key={row} className="box-content flex min-h-14 items-center gap-3 border-t-[0.5px] border-separator px-3">
          <span className="w-18.5 flex-none">
            <Skeleton className="h-3.25 w-14" />
          </span>
          <span className="min-w-0 flex-1">
            <Skeleton className="h-3.25" style={{ width: spread(row) }} />
          </span>
        </div>
      ))}
    </div>
  )
}
