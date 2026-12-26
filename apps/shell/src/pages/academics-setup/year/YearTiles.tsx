/**
 * The year as twelve mini months (DeskYear 4 × 3, PhoneYearGlance 2 columns):
 * each month's days carry the shared calendar marks (SET-A5) with the key
 * above, the term the month belongs to, and its school days from the ledger.
 * The current month is ringed. A Gregorian school's months have no BS grid,
 * so each shows its name and school days only.
 */
import { useTranslation } from '@edforge/i18n'
import { adMonthShort, localDigits } from '@edforge/date-utils'
import { CalendarKey, MiniMonth } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { monthSchoolDays, termOfMonth, type PlanMonth } from './plan'
import { monthName, termTone, type PlannerProps } from './view'

export function YearKey({ week }: Pick<PlannerProps, 'week'>) {
  const off = [0, 1, 2, 3, 4, 5, 6].find((d) => week.days.length > 0 && !week.days.includes(d))
  return <CalendarKey dayOff={off ?? 6} />
}

function adSpan(month: PlanMonth, language: string): string {
  const end = new Date(`${month.end}T00:00:00Z`)
  const from = adMonthShort(Number(month.start.slice(5, 7)), language)
  const to = adMonthShort(end.getUTCMonth() + 1, language)
  return from === to ? from : `${from} – ${to}`
}

/** "Fourth Term (Magh–Chaitra)" fits a card as "Fourth Term"; the sidebar keeps the full name. */
function shortTerm(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name
}

export function YearTiles({ months, terms, ledger, days, today, calendar, language, week, columns }: PlannerProps & { columns: 2 | 3 }) {
  const { t } = useTranslation('calendar')
  const n = (v: number) => localDigits(String(v), language)
  const daysOff = [0, 1, 2, 3, 4, 5, 6].filter((d) => week.days.length > 0 && !week.days.includes(d))
  return (
    <ul className={cn('m-0 grid list-none gap-2.5 p-0', columns === 3 ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 gap-2')}>
      {months.map((m) => {
        const index = termOfMonth(m, terms)
        const term = index >= 0 ? terms[index] : null
        const current = m.start <= today && today <= m.end
        const past = m.end < today
        const school = ledger ? monthSchoolDays(ledger, m) : null
        return (
          <li
            key={m.key}
            aria-current={current ? 'date' : undefined}
            className={cn(
              'relative flex min-w-0 flex-col gap-1 rounded-[14px] border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--cal-surface))]',
              columns === 3 ? 'p-2.5' : 'p-2',
              current && 'ring-2 ring-[rgb(var(--text-primary))]',
              past && '[&_h2]:text-[rgb(var(--text-secondary))]',
            )}
          >
            {calendar === 'bikram_sambat' ? (
              <MiniMonth year={m.year} month={m.month} today={today} daysOff={daysOff.length ? daysOff : undefined} days={days} />
            ) : (
              <h2 className="m-0 truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{`${monthName(m, calendar, language)} ${n(m.year)}`}</h2>
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              {term && (
                <span className="flex min-w-0 items-center gap-1 text-2xs font-semibold leading-4 text-[rgb(var(--text-primary))]">
                  <span aria-hidden="true" className={cn('h-2 w-2 flex-none rounded-full', termTone(index, terms.length).dot)} />
                  <span className="truncate">{shortTerm(term.name)}</span>
                </span>
              )}
              <p className="m-0 truncate text-2xs leading-4 text-[rgb(var(--text-secondary))]">
                {[
                  school !== null ? t('schoolDays', { count: school, n: n(school) }) : null,
                  calendar === 'bikram_sambat' ? adSpan(m, language) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
