/**
 * The leaders' card on top of Staff (design 2.0.1, people-staff-staff): who isn't here today.
 * Its lead line uses the presets' own counts (All = In today + Away + Not marked). It never
 * shows who is on EdForge, a count of people online or an hour chart (PC-6). Each away row
 * names the kind of absence and when the person is back, never the reason they gave (D-19).
 * Whoever isn't in yet comes first. Under each person, who has their classes today, or the class
 * still without a cover and Find a cover (from the school's timetable). When everyone is in it is
 * one quiet line. See all filters the Staff list in place to everyone who isn't in (rule 5b).
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Check } from 'lucide-react'
import { cn, focusRing } from '@edforge/ui'
import { uncoveredToday, type DayCounts, type StaffCover, type TodayRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { useAwayWords, useCoverWords } from './away-words'

const ROWS_SHOWN = 4

const SMALL = 'text-phone-footnote leading-4.5'

/**
 * Find a cover opens Academics' cover page for the class (interactions rule 6). That page isn't built,
 * so the button is drawn and does nothing yet; offline it is dimmed with "Needs a connection".
 */
function FindCover({ offline, describedBy }: { offline: boolean; describedBy: string }) {
  const { t } = useTranslation('people')
  const button = (
    <button
      type="button"
      aria-disabled={offline || undefined}
      aria-describedby={describedBy}
      className={cn(
        'inline-flex min-h-10 flex-none items-center justify-center rounded-xl bg-background-tertiary px-4 text-sm font-semibold leading-5.5 text-text-primary touch:min-h-11 touch:text-base',
        offline ? 'cursor-not-allowed opacity-45' : 'hover:brightness-97',
        focusRing,
      )}
    >
      {t('staffDir.cover.find')}
    </button>
  )
  if (!offline) return <span className="flex-none phone:ml-13">{button}</span>
  return (
    <span className="flex flex-none flex-col items-start gap-0.5 phone:ml-13">
      {button}
      <small className="text-xs text-[rgb(var(--text-secondary))]">{t('staffDir.cover.needsConnection')}</small>
    </span>
  )
}

export function TodayCard({
  counts,
  rows,
  asOf,
  coverOf,
  findCover,
  countNotIn,
  onSeeAll,
}: {
  counts: DayCounts
  rows: readonly TodayRow[]
  asOf?: string
  /** Who has each class of a person today; undefined while the timetable is unknown. */
  coverOf: (row: TodayRow['row']) => StaffCover | undefined
  /** Whether Find a cover is shown (its page isn't built). */
  findCover?: boolean
  /** False until the school day has started and someone has been marked: nobody is "not in" before that. */
  countNotIn: boolean
  onSeeAll: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const words = useAwayWords()
  const cover = useCoverWords()
  const n = (v: number) => localDigits(v, i18n.language)
  const label = t('staffDir.card.label')

  if (counts.away === 0 && counts.unmarked === 0) {
    return (
      <section aria-label={label} data-today-card="all-in" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-4.5 py-3">
        <p className="m-0 text-phone-subhead font-medium leading-5 text-[rgb(var(--text-secondary))]">{t('staffDir.card.allIn', { count: counts.all, n: n(counts.all) })}</p>
      </section>
    )
  }

  const listed = countNotIn ? rows : rows.filter((r) => r.place !== 'unmarked')
  const notIn = listed.filter((r) => r.place === 'unmarked')
  const unmarked = !countNotIn && counts.unmarked > 0 ? t('staffDir.line.unmarked', { count: counts.unmarked, n: n(counts.unmarked), of: n(counts.all) }) : undefined

  if (unmarked && counts.away === 0) {
    return (
      <section aria-label={label} data-today-card="not-marked" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-4.5 py-3">
        <p className="m-0 text-phone-subhead font-medium leading-5 text-[rgb(var(--text-secondary))]">{unmarked}</p>
      </section>
    )
  }

  const parts = [
    counts.away > 0 && t('staffDir.card.away', { count: counts.away, n: n(counts.away) }),
    countNotIn && counts.unmarked > 0 && (notIn.length === 1 ? t('staffDir.card.notInName', { name: notIn[0].row.name }) : t('staffDir.card.notIn', { count: counts.unmarked, n: n(counts.unmarked) })),
  ].filter((p): p is string => !!p)
  const rest = parts.length === 2 ? t('staffDir.card.both', { a: parts[0], b: parts[1] }) : t('staffDir.card.one', { a: parts[0] })
  const head = unmarked
    ? `${t('staffDir.card.one', { a: parts[0] })} ${unmarked}`
    : asOf
    ? t('staffDir.card.leadAsOf', { in: n(counts.in), total: n(counts.all), time: asOf })
    : `${t('staffDir.card.lead', { in: n(counts.in), total: n(counts.all) })} ${rest}`
  const shown = listed.length > ROWS_SHOWN ? listed.slice(0, ROWS_SHOWN - 1) : listed
  const covers = new Map(listed.map((r) => [r.row.id, coverOf(r.row)]))
  const sub = cover.summary(uncoveredToday([...covers.values()]))

  return (
    <section aria-label={label} data-today-card="" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-4.5 py-4">
      <p className="ef-display m-0 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">{head}</p>
      {sub && <p className={cn(SMALL, 'm-0 mt-0.5 text-[rgb(var(--text-secondary))]')}>{sub}</p>}
      <div className="mt-3 grid gap-x-6 md:grid-cols-2">
        {shown.map((r) => {
          const c = covers.get(r.row.id)
          const gap = c?.uncovered[0]
          const goes = gap ? undefined : c && cover.goesTo(c)
          const needId = `today-needs-${r.row.id}`
          return (
            <div key={r.row.id} className="flex items-center gap-3 border-t-[0.5px] border-separator py-2.5 phone:flex-wrap" data-today-row={r.place}>
              <StaffAvatar decorative name={r.row.name || '?'} size="md" staffId={r.row.id} photoUrl={r.row.staff.photoUrl} />
              <span className="flex min-w-0 flex-1 flex-col phone:basis-4/5" data-clarity-mask="true">
                <b className="text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">{r.row.name}</b>
                {/* The staff start time ("· staff start at 9:00 AM") waits on a read of the school's day routine. */}
                <small className={cn(SMALL, 'text-[rgb(var(--text-secondary))]')}>{r.place === 'unmarked' ? t('staffDir.card.notInYet') : words.line(r.away ?? { kind: 'away' }, r.back)}</small>
                {gap ? (
                  <small id={needId} className={cn(SMALL, 'text-[rgb(var(--state-warning-fg))]')}>{cover.needs(gap)}</small>
                ) : goes ? (
                  <small className={cn(SMALL, 'flex items-center gap-1 text-[rgb(var(--text-secondary))]')} data-today-cover="">
                    <Check aria-hidden="true" className="h-3.5 w-3.5 flex-none text-[rgb(var(--state-success-fg))]" strokeWidth={2} />
                    {goes}
                  </small>
                ) : null}
              </span>
              {gap && findCover && <FindCover offline={!!asOf} describedBy={needId} />}
            </div>
          )
        })}
      </div>
      {shown.length < listed.length && (
        <p className="m-0 mt-2 text-phone-footnote">
          <button type="button" onClick={onSeeAll} className={cn('rounded font-medium text-[rgb(var(--tint-ink))] hover:underline', focusRing)}>
            {t('staffDir.card.seeAll', { n: n(listed.length) })}
          </button>
        </p>
      )}
    </section>
  )
}
