/**
 * The school-year strip on a phone (#717 plan §4 B5, T3): the year's months
 * in the school's calendar, past ones grey, the current one in the area
 * mark, with the phase line above ("Term 2 · week 6 of 12") and the next
 * milestone ("Unit test 3 in 5 days"). Built on tokens here because the
 * shell's YearStrip cannot be imported.
 */
import { bsMonthName } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import { monthState, type SchoolMonth } from '../../../lib/school/calendar'

export interface YearMonthsProps {
  months: readonly SchoolMonth[]
  today: string
  bs: boolean
  language: string
  phaseLine: string
  milestone?: string
  label: string
}

export function YearMonths({ months, today, bs, language, phaseLine, milestone, label }: YearMonthsProps) {
  const short = (m: SchoolMonth) =>
    bs ? bsMonthName(m.month, language, 'short') : new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' }).format(new Date(`${m.start}T00:00:00Z`))
  return (
    <section aria-label={label} className="flex flex-col gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <b className="text-lg font-bold text-[rgb(var(--text-primary))]">{phaseLine}</b>
        {milestone && <span className="text-base text-[rgb(var(--text-secondary))]">{milestone}</span>}
      </div>
      <ol className="m-0 grid list-none gap-1 p-0" style={{ gridTemplateColumns: `repeat(${Math.max(months.length, 1)}, minmax(0, 1fr))` }}>
        {months.map((m) => {
          const state = monthState(m, today)
          return (
            <li key={m.key} aria-current={state === 'current' ? 'date' : undefined} className="flex min-w-0 flex-col items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  'block h-2 w-full rounded-full',
                  state === 'done' && 'bg-[rgb(var(--text-tertiary)/0.55)]',
                  state === 'current' && 'bg-[rgb(var(--area-academics))]',
                  state === 'future' && 'bg-[rgb(var(--track))]',
                )}
              />
              <span className={cn('truncate text-sm', state === 'current' ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]')}>{short(m)}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
