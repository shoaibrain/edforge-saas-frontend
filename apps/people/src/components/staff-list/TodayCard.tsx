/**
 * The leaders' card on top of Staff (design 2.0.1, people-staff-staff): who isn't here today.
 * Its lead line uses the presets' own counts (All = In today + Away + Not marked). It never
 * shows who is on EdForge, a count of people online or an hour chart (PC-6). Each away row
 * names the kind of absence and when the person is back, never the reason they gave (D-19).
 * Whoever isn't in yet comes first. When everyone is in it is one quiet line.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn, focusRing } from '@edforge/ui'
import type { DayCounts, TodayRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { useAwayWords } from './away-words'

/** More rows than this and the card shows the first three with See all. */
const ROWS_SHOWN = 4

export function TodayCard({ counts, rows, asOf }: { counts: DayCounts; rows: readonly TodayRow[]; asOf?: string }) {
  const { t, i18n } = useTranslation('people')
  const words = useAwayWords()
  const [all, setAll] = useState(false)
  const n = (v: number) => localDigits(v, i18n.language)
  const label = t('staffDir.card.label')

  if (counts.away === 0 && counts.unmarked === 0) {
    return (
      <section aria-label={label} data-today-card="all-in" className="mb-4 rounded-lg bg-[rgb(var(--background-secondary))] px-4.5 py-3">
        <p className="m-0 text-phone-subhead font-medium leading-5 text-[rgb(var(--text-secondary))]">{t('staffDir.card.allIn', { count: counts.all, n: n(counts.all) })}</p>
      </section>
    )
  }

  const notIn = rows.filter((r) => r.place === 'unmarked')
  const parts = [
    counts.away > 0 && t('staffDir.card.away', { count: counts.away, n: n(counts.away) }),
    counts.unmarked > 0 && (notIn.length === 1 ? t('staffDir.card.notInName', { name: notIn[0].row.name }) : t('staffDir.card.notIn', { count: counts.unmarked, n: n(counts.unmarked) })),
  ].filter((p): p is string => !!p)
  const rest = parts.length === 2 ? t('staffDir.card.both', { a: parts[0], b: parts[1] }) : t('staffDir.card.one', { a: parts[0] })
  const head = asOf
    ? t('staffDir.card.leadAsOf', { in: n(counts.in), total: n(counts.all), time: asOf })
    : `${t('staffDir.card.lead', { in: n(counts.in), total: n(counts.all) })} ${rest}`
  const shown = !all && rows.length > ROWS_SHOWN ? rows.slice(0, ROWS_SHOWN - 1) : rows

  return (
    <section aria-label={label} data-today-card="" className="mb-4 rounded-lg bg-[rgb(var(--background-secondary))] px-4.5 py-4">
      <p className="ef-display m-0 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">{head}</p>
      {/* "Every class is covered except …" and each row's cover need today's cover from the timetable, which the backend doesn't have yet (edforge #2392). */}
      <ul className="m-0 mt-3 grid list-none gap-x-6 p-0 md:grid-cols-2">
        {shown.map((r) => (
          <li key={r.row.id} className="flex items-center gap-3 border-t-[0.5px] border-separator py-2.5" data-today-row={r.place}>
            <StaffAvatar decorative name={r.row.name || '?'} size="md" staffId={r.row.id} photoUrl={r.row.staff.photoUrl} />
            <span className="flex min-w-0 flex-1 flex-col" data-clarity-mask="true">
              <b className="text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))]">{r.row.name}</b>
              {/* The staff start time ("· staff start at 9:00 AM") and Find a cover wait on the day routine read and today's cover (edforge #2392). */}
              <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{r.place === 'unmarked' ? t('staffDir.card.notInYet') : words.line(r.away ?? { kind: 'away' }, r.back)}</small>
            </span>
          </li>
        ))}
      </ul>
      {shown.length < rows.length && (
        <p className="m-0 mt-2 text-phone-footnote">
          <button type="button" onClick={() => setAll(true)} className={cn('rounded font-medium text-[rgb(var(--tint-ink))] hover:underline', focusRing)}>
            {t('staffDir.card.seeAll', { n: n(rows.length) })}
          </button>
        </p>
      )}
    </section>
  )
}
