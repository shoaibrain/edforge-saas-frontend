/**
 * The school year planner on tablet and desktop (N4, SY-02a): the year's
 * status and switcher, its figures, the 12-month timeline (terms as bands,
 * exam weeks, closures, school days per month, today), the terms and the
 * holidays and breaks, and the school week. A term or a month can be selected (`?select=`) to read
 * its numbers; for people who can change the calendar a term opens its
 * editor instead (P-8 screen 4).
 */
import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { Flag, GraduationCap } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { Button, InlineAlert, Select, StatusBadge } from '@edforge/ui'
import { cn } from '@/lib/utils'
import {
  dayOfMonth,
  monthClosures,
  monthIndexOf,
  monthSchoolDays,
  schoolDaysBetween,
  termColumns,
  termLanes,
  todayFraction,
  yearFigures,
  yearStatus,
  type PlanMonth,
  type PlanTerm,
} from './plan'
import { adMonthOf, monthName, yearName, type PlannerProps } from './view'
import { HolidaysList, TermsList } from './YearLists'

const LABEL_COL = '7.5rem'
const STATUS_TONE = { settingUp: 'warning', open: 'success', closing: 'info', closed: 'neutral' } as const

export function DesktopPlanner(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const { year, years, months, terms, ledger, today, calendar, language, search, setSearch } = props
  const n = (v: number) => localDigits(String(v), language)
  const status = yearStatus(year, months, today)
  const figures = ledger ? yearFigures(ledger, today) : null
  const range = formatSchoolDateRange(year.startDate, year.endDate, 'medium', { calendar, language, secondary: calendar === 'bikram_sambat' })
  const withExams = terms.filter((term) => term.examStart).length

  useEffect(() => {
    if (!search.panel) return
    document.getElementById(search.panel === 'terms' ? 'year-row-terms' : 'year-row-closed')?.scrollIntoView?.({ block: 'center' })
  }, [search.panel])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-9 pt-6 sm:px-7">
      <header className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="m-0 text-3xl font-bold leading-tight text-[rgb(var(--text-primary))]">{props.title}</h1>
            <StatusBadge tone={STATUS_TONE[status]} size="md">
              {t(`year.status.${status}`)}
            </StatusBadge>
            {years.length > 1 && (
              <Select
                aria-label={t('year.switchYear')}
                value={year.id}
                onChange={(id) => id && setSearch({ year: id, select: undefined })}
                options={years.map((y) => ({ value: y.id, label: yearName(y, calendar, language) }))}
                buttonClassName="min-h-11"
              />
            )}
          </div>
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{[range, props.week.text].filter(Boolean).join(' · ')}</p>
        </div>
        {props.closeYear && (
          <Button variant="outline" className="min-h-11" onClick={props.closeYear}>
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            {t('year.close.button')}
          </Button>
        )}
        {props.write?.makeCurrent && (
          <Button variant="outline" className="min-h-11" onClick={props.write.makeCurrent}>
            {t('year.open.makeCurrent')}
          </Button>
        )}
        {props.write?.openYear && (
          <div className="flex flex-col items-end gap-1">
            <Button className="min-h-11" onClick={props.write.openYear} disabled={!!props.write.opensFrom}>
              <Flag className="h-4 w-4" aria-hidden="true" />
              {t('year.open.button', { year: yearName(year, calendar, language) })}
            </Button>
            {props.write.opensFrom && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('year.open.opensFrom', { date: props.write.opensFrom })}</span>}
          </div>
        )}
      </header>

      <dl aria-label={t('year.figures.label')} className="m-0 flex flex-wrap gap-x-10 gap-y-3">
        {figures && <Figure value={n(figures.total)} label={t('year.figures.total')} />}
        {figures && <Figure value={n(figures.left)} label={t('year.figures.left')} />}
        {figures && <Figure value={n(figures.done)} label={t('year.figures.done')} />}
        <Figure
          value={n(terms.length)}
          label={[t('year.figures.terms', { count: terms.length }), terms.length ? t('year.figures.examWeeks', { n: n(withExams), total: n(terms.length) }) : ''].filter(Boolean).join(' · ')}
        />
        {figures && <Figure value={n(figures.closed)} label={t('year.figures.closed')} />}
      </dl>

      {props.write?.startNext && (
        <section
          aria-label={t('year.next.notSetUp', { year: props.write.startNext.name })}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5 py-3"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium text-[rgb(var(--text-primary))]">{t('year.next.notSetUp', { year: props.write.startNext.name })}</span>
            {props.write.startNext.starts && (
              <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('year.next.starts', { date: props.write.startNext.starts })}</span>
            )}
          </span>
          <Button variant="outline" className="min-h-11" onClick={props.write.startNext.start}>
            {t('year.next.start', { year: props.write.startNext.name })}
          </Button>
        </section>
      )}

      {props.nextPlanning && (
        <section
          aria-label={t('year.next.inPlanning', { year: props.nextPlanning.name })}
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5 py-3"
        >
          <span className="min-w-0 flex-1 text-base font-medium text-[rgb(var(--text-primary))]">{t('year.next.inPlanning', { year: props.nextPlanning.name })}</span>
          <Button variant="outline" className="min-h-11" onClick={props.nextPlanning.show}>
            {t('year.next.goTo', { year: props.nextPlanning.name })}
          </Button>
        </section>
      )}

      {props.ledgerFailed && <InlineAlert variant="warning">{t('year.timeline.noLedger')}</InlineAlert>}

      <Timeline {...props} />

      <Selection {...props} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TermsList {...props} />
        <HolidaysList {...props} />
      </div>

      <section aria-labelledby="year-week" className="rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))]">
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-3">
          <h2 id="year-week" className="m-0 flex-1 text-base font-medium text-[rgb(var(--text-primary))]">
            {t('year.week.title')}
          </h2>
          <span className="text-base text-[rgb(var(--text-secondary))]">
            {[props.week.text || t('year.week.notSet'), props.week.locked].filter(Boolean).join(' · ')}
          </span>
          {props.week.canChange && (
            <Button variant="outline" className="min-h-11" onClick={props.onChangeWeek}>
              {t('year.week.change')}
            </Button>
          )}
        </div>
      </section>
    </div>
  )
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col">
      <dd className="m-0 order-1 text-3xl font-bold leading-tight tabular-nums text-[rgb(var(--text-primary))]">{value}</dd>
      <dt className="order-2 text-sm text-[rgb(var(--text-secondary))]">{label}</dt>
    </div>
  )
}

function Row({ id, count, rows = 1, label, children }: { id?: string; count: number; rows?: number; label: ReactNode; children: ReactNode }) {
  return (
    <div
      id={id}
      className="grid items-center gap-y-1 border-t border-[rgb(var(--cal-separator)/0.5)] py-3 first:border-t-0"
      style={{ gridTemplateColumns: `${LABEL_COL} repeat(${count}, minmax(0, 1fr))` }}
    >
      <span className="text-sm font-medium text-[rgb(var(--text-secondary))]" style={{ gridColumn: 1, gridRow: `1 / span ${rows}` }}>
        {label}
      </span>
      {children}
    </div>
  )
}

const col = (from: number, to = from, row = 1): CSSProperties => ({ gridColumn: `${from + 2} / ${to + 3}`, gridRow: row })

function Timeline({ months, terms, ledger, names, today, calendar, language, search, setSearch }: PlannerProps) {
  const { t } = useTranslation('calendar')
  const n = (v: number) => localDigits(String(v), language)
  const frac = todayFraction(months, today)
  const selected = search.select
  const toggle = (value: string) => setSearch({ select: selected === value ? undefined : value })
  if (!months.length) return null
  const count = months.length
  // Terms sharing a month column sit in lanes, so every band is its own hit target.
  const lanes = termLanes(months, terms)
  const laneCount = Math.max(1, ...lanes.map((lane) => lane + 1))

  return (
    <section aria-label={t('year.timeline.label')} className="overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--cal-surface))]">
      <div className="relative min-w-190 px-5 py-3">
        <Row count={count} label={<span className="sr-only">{t('year.timeline.label')}</span>}>
          {months.map((m, i) => (
            <span key={m.key} style={col(i)} className="flex flex-col px-1">
              <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{monthName(m, calendar, language, 'short')}</b>
              <span className="text-sm text-[rgb(var(--text-tertiary))]">{adMonthOf(m, calendar, language)}</span>
            </span>
          ))}
        </Row>

        <Row id="year-row-terms" count={count} rows={laneCount} label={t('year.timeline.terms')}>
          <span aria-hidden="true" className="h-full min-h-12 rounded-lg bg-[rgb(var(--cal-track))]" style={{ gridColumn: '2 / -1', gridRow: `1 / span ${laneCount}` }} />
          {terms.length === 0 && (
            // Secondary, not tertiary: it sits on the track, which fails 4.5:1 in dark (S14-04).
            <span className="px-3 text-sm text-[rgb(var(--text-secondary))]" style={{ gridColumn: '2 / -1', gridRow: 1 }}>
              {t('year.timeline.noTerms')}
            </span>
          )}
          {terms.map((term, index) => {
            const span = termColumns(months, term)
            if (!span) return null
            const value = `term:${term.id}`
            const on = selected === value
            const days = ledger ? schoolDaysBetween(ledger, term.start, term.end) : null
            return (
              <button
                key={term.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(value)}
                style={col(span.from, span.to, lanes[index] + 1)}
                className={cn(
                  'z-[1] mx-0.5 flex min-h-12 min-w-0 flex-col justify-center rounded-lg border-s-4 border-[rgb(var(--cal-term-band))] px-3 text-start',
                  on ? 'bg-[rgb(var(--cal-selected-fill))] ring-2 ring-[rgb(var(--cal-selected-ring))]' : 'bg-[rgb(var(--cal-track))]',
                )}
              >
                <b className="hyphens-auto text-sm font-semibold text-[rgb(var(--text-primary))] wrap-break-word">{term.name}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))] wrap-break-word">
                  {[termMonths(months, term, calendar, language), days === null ? '' : t('schoolDays', { count: days, n: n(days) })].filter(Boolean).join(' · ')}
                </span>
              </button>
            )
          })}
        </Row>

        <Row count={count} label={t('year.timeline.exams')}>
          {terms.map((term) => {
            if (!term.examStart || !term.examEnd) return null
            const i = monthIndexOf(months, term.examStart)
            if (i < 0) return null
            const end = months[monthIndexOf(months, term.examEnd)] ?? months[i]
            const rangeText = t('year.timeline.examRange', { from: n(dayOfMonth(months[i], term.examStart)), to: n(dayOfMonth(end, term.examEnd)) })
            return (
              <span key={term.id} style={col(i)} className="px-1">
                <span
                  aria-label={t('year.timeline.examLabel', { term: term.name, range: `${rangeText} ${monthName(months[i], calendar, language)}` })}
                  className="inline-flex rounded-md bg-[rgb(var(--cal-exam-soft))] px-2 py-0.5 text-sm font-semibold tabular-nums text-[rgb(var(--cal-exam-ink))]"
                >
                  {rangeText}
                </span>
              </span>
            )
          })}
        </Row>

        <Row id="year-row-closed" count={count} label={t('year.timeline.closed')}>
          {ledger &&
            months.map((m, i) => {
              const c = monthClosures(ledger, m, names)
              if (!c.days) return null
              return (
                <span key={m.key} style={col(i)} className="flex flex-wrap items-center gap-1 px-1" aria-label={t('year.timeline.closedDays', { month: monthName(m, calendar, language), n: n(c.days) })}>
                  {c.named.map((g) => (
                    // The whole name, wrapped (and hyphenated) inside the month's column: "Summer vacation", never "Sum…" (HQ QA).
                    <span key={g.name} className="max-w-full hyphens-auto rounded-md bg-[rgb(var(--cal-closed-fill))] px-1 py-0.5 text-xs font-medium leading-tight text-[rgb(var(--text-primary))] wrap-anywhere" title={g.name}>
                      {g.name}
                    </span>
                  ))}
                  {c.other > 0 && (
                    <span className="rounded-md bg-[rgb(var(--cal-closed-fill))] px-1.5 py-0.5 text-sm tabular-nums text-[rgb(var(--cal-closed-text))]">{n(c.other)}</span>
                  )}
                </span>
              )
            })}
        </Row>

        <Row count={count} label={t('year.timeline.schoolDays')}>
          {ledger &&
            months.map((m, i) => {
              const days = monthSchoolDays(ledger, m)
              const value = `month:${i + 1}`
              const on = selected === value
              return (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={on}
                  aria-label={t('year.timeline.monthDays', { month: monthName(m, calendar, language), n: n(days) })}
                  onClick={() => toggle(value)}
                  style={col(i)}
                  className={cn('mx-auto flex min-h-11 w-11 flex-col items-center gap-1 rounded-lg py-1', on && 'ring-2 ring-[rgb(var(--cal-selected-ring))]')}
                >
                  <span aria-hidden="true" className="relative block h-11 w-7 overflow-hidden rounded bg-[rgb(var(--cal-track))]">
                    <span className="absolute inset-x-0 bottom-0 bg-[rgb(var(--cal-term-band))]" style={{ height: `${Math.min(100, (days / m.length) * 100)}%` }} />
                  </span>
                  <span aria-hidden="true" className="text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                    {n(days)}
                  </span>
                </button>
              )
            })}
        </Row>

        {frac !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-3 w-0.5 bg-[rgb(var(--cal-now))]"
            style={{ left: `calc(1.25rem + ${LABEL_COL} + (100% - 2.5rem - ${LABEL_COL}) * ${frac})` }}
          >
            <span className="absolute -top-1 start-1.5 whitespace-nowrap text-sm font-semibold text-[rgb(var(--cal-now))]">{t('year.timeline.today')}</span>
          </div>
        )}
      </div>
    </section>
  )
}

function termMonths(months: readonly PlanMonth[], term: PlanTerm, calendar: PlannerProps['calendar'], language: string): string {
  const span = termColumns(months, term)
  if (!span) return ''
  const from = monthName(months[span.from], calendar, language)
  return span.from === span.to ? from : `${from}–${monthName(months[span.to], calendar, language)}`
}

function Selection({ months, terms, ledger, names, today, calendar, language, search, setSearch, write }: PlannerProps) {
  const { t } = useTranslation('calendar')
  const n = (v: number) => localDigits(String(v), language)
  const select = search.select
  // A term opens its editor for people who can change it.
  if (!select || (write && select.startsWith('term:'))) return null
  let heading = ''
  const lines: [string, string][] = []
  if (select.startsWith('term:')) {
    const term = terms.find((x) => `term:${x.id}` === select)
    if (!term) return null
    heading = term.name
    lines.push([t('year.selection.dates'), formatSchoolDateRange(term.start, term.end, 'medium', { calendar, language })])
    if (ledger) {
      lines.push([t('year.selection.schoolDays'), n(schoolDaysBetween(ledger, term.start, term.end))])
      const after = today < term.start ? term.start : addIsoDays(today, 1)
      lines.push([t('year.selection.left'), n(after > term.end ? 0 : schoolDaysBetween(ledger, after, term.end))])
    }
    lines.push([
      t('year.selection.examWeek'),
      term.examStart && term.examEnd ? formatSchoolDateRange(term.examStart, term.examEnd, 'medium', { calendar, language }) : t('year.selection.notSet'),
    ])
  } else {
    const month = months[Number(select.slice(6)) - 1]
    if (!month) return null
    heading = `${monthName(month, calendar, language)} ${localDigits(String(month.year), language)}`
    lines.push([t('year.selection.dates'), formatSchoolDateRange(month.start, month.end, 'medium', { calendar: 'gregorian', language })])
    if (ledger) {
      const c = monthClosures(ledger, month, names)
      lines.push([t('year.selection.schoolDays'), n(monthSchoolDays(ledger, month))])
      lines.push([t('year.selection.closed'), [n(c.days), ...c.named.map((g) => g.name)].join(' · ')])
    }
  }
  return (
    <section aria-label={t('year.selection.label')} className="flex flex-col gap-2 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <div className="flex items-center gap-3">
        <h2 className="m-0 flex-1 text-lg font-semibold text-[rgb(var(--text-primary))]">{heading}</h2>
        <Button variant="ghost" className="min-h-11" onClick={() => setSearch({ select: undefined })}>
          {t('year.selection.clear')}
        </Button>
      </div>
      <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
        {lines.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 text-base">
            <dt className="text-[rgb(var(--text-secondary))]">{label}</dt>
            <dd className="m-0 text-end font-medium tabular-nums text-[rgb(var(--text-primary))]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
