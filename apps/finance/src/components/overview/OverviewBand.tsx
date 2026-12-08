/**
 * The Finance overview's band (S10-02, Round 4 C-08), the same at every
 * width. The head row names the year's billing and the owed definition; the
 * strip is the year's collection against what was billed, as one share bar.
 * Owed by age and Paid by method are charts under the band
 * (`OverviewCharts`). Then the figure columns, each with its one action.
 *
 * Every figure is the owed model's (`owedSummary`), the one Today and
 * Student accounts read. When the model gives no figure (a malformed,
 * partial or cut-short summary) the band says why and draws no bar and no
 * Late column, never a 0.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Figure, ProgressBarChart, PulseBand, PulseSection } from '@edforge/ui'
import type { OwedFigures, OwedSummary } from '@edforge/finance-services'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { PHONE_SURFACE, type BandColumns } from './overview-view'

/**
 * The year's collection against what was billed (C-08 chart 1): one share
 * bar, the paid-so-far percent before it, collected and billed under it.
 */
export function CollectedStrip({ owed, short }: { owed: OwedFigures; short: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const c = (key: string, o?: Record<string, unknown>) => t(`overviewPage.charts.collected.${key}`, vals(o))
  const { collected, billed, rate } = owed.paidSoFar
  return (
    <ProgressBarChart
      value={collected}
      max={billed}
      lead={rate !== null ? <Figure name="paidSoFar" value={Math.round(rate)}>{num(Math.round(rate))}%</Figure> : undefined}
      start={c('start', { amount: short(collected) })}
      end={c('end', { amount: short(billed) })}
    />
  )
}

/** The band while the year's summary is on its first read: its shape, no numbers. */
function BandSkeleton({ label }: { label: string }) {
  const bar = 'block rounded-md bg-[rgb(var(--background-tertiary))]'
  return (
    <div role="status" aria-label={label} className="flex animate-pulse flex-col gap-3">
      <span className={`${bar} h-4.5 w-full`} />
      <span className={`${bar} h-3 w-2/3`} />
    </div>
  )
}

export interface OverviewBandProps {
  owed: OwedSummary | null
  columns: BandColumns | null
  /** Billed this year (the owed model's), null until it is in. */
  billed: number | null
  loading: boolean
  /** The year chip, after the billed figure. */
  year?: ReactNode
  short: (n: number) => string
  /** Each column's one action. */
  go: { late: () => void; drafts: () => void; dueWeek: () => void }
  hrefs: { late: string; drafts: string; dueWeek: string }
}

export function OverviewBand({ owed, columns, billed, loading, year, short, go, hrefs }: OverviewBandProps) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const o = owed?.ok ? owed : null
  const late = columns?.late ?? null
  const drafts = columns?.drafts ?? null
  const dueWeek = columns?.dueWeek ?? null
  return (
    <PulseBand
      label={k('band')}
      className={PHONE_SURFACE}
      head={
        <>
          <span>
            {k('billed')}{' '}
            {billed !== null && !loading && <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{short(billed)}</b>}
          </span>
          {year}
          <span className="max-md:basis-full">
            <span aria-hidden="true" className="max-md:hidden">· </span>
            {k('definition')}
          </span>
        </>
      }
      strip={loading ? <BandSkeleton label={k('loading')} /> : o ? <CollectedStrip owed={o} short={short} /> : owed && !owed.ok ? <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{t(`overviewPage.owedModel.${owed.reason}`)}</p> : undefined}
    >
      {!loading && late && (
        <PulseSection
          tone="red"
          label={k('late.label')}
          value={num(late.invoices)}
          unit={k('late.unit', { count: late.invoices })}
          caption={
            <>
              <Figure name="late" value={late.amount}>{short(late.amount)}</Figure>
              {late.over60 > 0 && <> · {k('late.over60', { count: late.over60 })}</>}
              {late.accountsOver30 !== null && late.accountsOver30 > 0 && <> · {k('late.accountsOver30', { count: late.accountsOver30 })}</>}
            </>
          }
          go={late.invoices > 0 ? { label: k('late.go'), href: hrefs.late, onClick: go.late } : undefined}
        />
      )}
      {!loading && drafts && (
        <PulseSection
          tone="blue"
          label={k('drafts.label')}
          value={num(drafts.count)}
          unit={k('drafts.unit', { count: drafts.count })}
          caption={drafts.count > 0 ? short(drafts.amount) : undefined}
          go={drafts.count > 0 ? { label: k('drafts.go'), href: hrefs.drafts, onClick: go.drafts } : undefined}
        />
      )}
      {!loading && dueWeek && (
        <PulseSection
          tone="orange"
          label={k('dueWeek.label')}
          value={num(dueWeek.accounts)}
          unit={k('dueWeek.unit', { count: dueWeek.accounts })}
          caption={dueWeek.accounts > 0 ? short(dueWeek.amount) : undefined}
          go={dueWeek.accounts > 0 ? { label: k('dueWeek.go'), href: hrefs.dueWeek, onClick: go.dueWeek } : undefined}
        />
      )}
    </PulseBand>
  )
}
