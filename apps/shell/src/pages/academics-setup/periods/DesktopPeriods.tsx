/**
 * Periods and bells on tablet and desktop (N5, PD-02, P-8 board 7): the period
 * sets down the side with a bar of each day and Add bell set under them, and
 * the chosen set's day as a timeline and a table; a bell set is edited from
 * its heading, a period from its row, and Add period in the header adds one
 * to the chosen set. Days show only where a bell schedule names them; grades never
 * (BE-CAL-1).
 */
import { Pencil, Plus } from 'lucide-react'
import { Button, InlineAlert, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { usePeriodText, type PeriodsProps } from './view'
import { DayBar, SetTag } from './parts'
import { Overlaps } from './Overlaps'

export function DesktopPeriods({ sets, hours, overlaps, selected, select, openOldPlanner, partial, openBellSet, openPeriod }: PeriodsProps) {
  const text = usePeriodText()
  const { t, n } = text

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pb-9 pt-6 sm:px-7">
      <header className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1 className="m-0 text-3xl font-bold leading-tight text-[rgb(var(--text-primary))]">{t('periods.title')}</h1>
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
            {[hours ? t('periods.lead', { range: text.range(hours.start, hours.end) }) : '', t('periods.setCount', { count: sets.length, n: n(sets.length) })]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {openOldPlanner && (
          <Button variant="outline" className="min-h-11" onClick={openOldPlanner}>
            {t('periods.oldPlanner')}
          </Button>
        )}
        {selected && (
          <Button className="h-11 min-h-11 gap-2 rounded-full" onClick={() => openPeriod(selected.key, null)}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            {t('periods.addPeriod')}
          </Button>
        )}
      </header>

      {partial && <InlineAlert variant="warning">{t('periods.partFailed')}</InlineAlert>}

      <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <ul aria-label={t('periods.listLabel')} className="m-0 flex list-none flex-col gap-3 p-0">
            {sets.map((set) => {
              const on = set.key === selected?.key
              return (
                <li key={set.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => select(set.key)}
                    className={cn(
                      'flex min-h-11 w-full flex-col gap-2 rounded-2xl border bg-[rgb(var(--cal-surface))] px-4 py-3 text-start',
                      on ? 'border-[rgb(var(--cal-selected-ring))] bg-[rgb(var(--cal-selected-fill))] ring-1 ring-[rgb(var(--cal-selected-ring))]' : 'border-[rgb(var(--border-primary)/0.4)]',
                    )}
                  >
                    <SetTag set={set} />
                    {hours && <DayBar set={set} hours={hours} size="mini" />}
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{text.summary(set)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <Button variant="secondary" className="h-11 min-h-11 gap-2 rounded-2xl text-[rgb(var(--tint-ink))]" onClick={() => openBellSet(null)}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            {t('periods.addBellSet')}
          </Button>
          <Overlaps overlaps={overlaps} />
        </div>

        {selected && hours && (
          <section aria-labelledby="periods-set" className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--cal-surface))] p-5">
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 id="periods-set" className="m-0 flex flex-wrap items-center gap-2 text-xl font-semibold text-[rgb(var(--text-primary))]">
                  <SetTag set={selected} />
                </h2>
                <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{text.summary(selected)}</p>
              </div>
              {selected.source === 'bell' && (
                <Button variant="outline" className="h-11 min-h-11 gap-2" onClick={() => openBellSet(selected.key)}>
                  <Pencil aria-hidden="true" className="h-4 w-4" />
                  {t('periods.editBellSet')}
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="m-0 text-sm font-medium text-[rgb(var(--text-secondary))]">{t('periods.theDay')}</h3>
              <Ticks hours={hours} />
              <DayBar set={selected} hours={hours} size="full" label={t('periods.dayLabel', { set: text.setName(selected), range: text.range(selected.start, selected.end) })} />
            </div>

            <Table aria-label={t('periods.tableLabel', { set: text.setName(selected) })}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('periods.table.period')}</TableHead>
                  <TableHead>{t('periods.table.starts')}</TableHead>
                  <TableHead>{t('periods.table.ends')}</TableHead>
                  <TableHead>{t('periods.table.length')}</TableHead>
                  <TableHead>{t('periods.table.kind')}</TableHead>
                  <TableHead>
                    <span className="sr-only">{t('periods.period.column')}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selected.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium">{text.rowName(selected, row)}</TableCell>
                    <TableCell className="tabular-nums">{text.clock(row.start)}</TableCell>
                    <TableCell className="tabular-nums">{text.clock(row.end)}</TableCell>
                    <TableCell className="tabular-nums">{text.minutes(row.minutes)}</TableCell>
                    <TableCell>{t(`periods.kind.${row.kind}`)}</TableCell>
                    <TableCell className="w-11 py-0 text-end">
                      <button
                        type="button"
                        onClick={() => openPeriod(selected.key, row.id)}
                        aria-label={t('periods.period.title', { name: text.rowName(selected, row) })}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]"
                      >
                        <Pencil aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )}
      </div>
    </div>
  )
}

function Ticks({ hours }: { hours: { start: number; end: number } }) {
  const { clock } = usePeriodText()
  const span = Math.max(hours.end - hours.start, 1)
  const ticks: number[] = []
  for (let m = Math.ceil(hours.start / 60) * 60; m <= hours.end; m += 60) ticks.push(m)
  return (
    <div aria-hidden="true" className="relative h-5 text-sm tabular-nums text-[rgb(var(--text-secondary))]">
      {ticks.map((m) => (
        <span key={m} className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full" style={{ insetInlineStart: `${((m - hours.start) / span) * 100}%` }}>
          {clock(m)}
        </span>
      ))}
    </div>
  )
}
