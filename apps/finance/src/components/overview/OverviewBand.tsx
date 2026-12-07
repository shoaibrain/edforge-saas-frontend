/**
 * The Finance overview's band (S10-02, P-3 board 2, L-1), the same at every
 * width. The head row names the year's billing and the owed definition; the
 * strip is the year's money as one bar: collected, not due, then late in
 * three ages, with Owed drawn as the bracket over the last four so its
 * definition is on the screen. Previous dues sit outside the bar, named
 * apart. Then the figure columns, each with its one action.
 *
 * Every figure is the owed model's (`owedSummary`), the one Today and
 * Student accounts read. When the model gives no figure (a malformed,
 * partial or cut-short summary) the band says why and draws no bar and no
 * Late column, never a 0.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Figure, PulseBand, PulseSection, cn } from '@edforge/ui'
import type { OwedFigures, OwedSummary } from '@edforge/finance-services'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { PHONE_SURFACE, type BandColumns } from './overview-view'

type Seg = { id: 'collected' | 'notDue' | 'late1' | 'late31' | 'late60'; value: number; fill: string; key: string }

const SEG_FILL = {
  collected: 'bg-[rgb(var(--crayon-teal))]',
  notDue: 'bg-[rgb(var(--crayon-blue-soft))] shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-blue))]',
  late1: 'bg-[rgb(var(--crayon-gold))]',
  late31: 'bg-[rgb(var(--crayon-orange))]',
  late60: 'bg-[rgb(var(--crayon-red))]',
} as const

function Key({ fill, children }: { fill: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <i aria-hidden="true" className={cn('block h-2.5 w-2.5 shrink-0 rounded-[3px]', fill)} />
      {children}
    </span>
  )
}

/** The year's money as one bar, Owed bracketed over not due + late. */
export function MoneyBar({ owed, short }: { owed: OwedFigures; short: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.hero.${key}`, vals(o))
  const om = (key: string, o?: Record<string, unknown>) => t(`overviewPage.owedModel.${key}`, vals(o))
  const rate = owed.paidSoFar.rate
  const collected: Seg = { id: 'collected', value: owed.paidSoFar.collected, fill: SEG_FILL.collected, key: k('collected') }
  const parts: Seg[] = [
    { id: 'notDue', value: owed.notDue.amount, fill: SEG_FILL.notDue, key: k('notDue') },
    { id: 'late1', value: owed.lateAges['1-30'].amount, fill: SEG_FILL.late1, key: k('late1') },
    { id: 'late31', value: owed.lateAges['31-60'].amount, fill: SEG_FILL.late31, key: k('late31') },
    { id: 'late60', value: owed.lateAges['60+'].amount, fill: SEG_FILL.late60, key: k('late60') },
  ]
  const shown = parts.filter((p) => p.value > 0)
  const prev = owed.previousDues
  const label = [collected, ...parts].map((s) => `${s.key} ${short(s.value)}`).join(', ')
  const seg = (s: Seg) => <span key={s.id} className={cn('block h-full min-w-1 rounded-[4px]', s.fill)} style={{ flexGrow: s.value, flexBasis: 0 }} />
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div role="img" aria-label={`${k('owedBracket', { amount: short(owed.owed) })}. ${label}`} className="flex items-end gap-0.5">
        {collected.value > 0 && <div className="flex h-4.5 min-w-1 items-stretch" style={{ flexGrow: collected.value, flexBasis: 0 }}>{seg(collected)}</div>}
        {owed.owed > 0 && (
          <div className="flex min-w-0 flex-col gap-1" style={{ flexGrow: owed.owed, flexBasis: 0 }}>
            <span aria-hidden="true" className="flex flex-col">
              <span className="truncate text-xs font-semibold leading-4 text-[rgb(var(--text-primary))]"><Figure name="owed" value={owed.owed}>{k('owedBracket', { amount: short(owed.owed) })}</Figure></span>
              <span className="mt-0.5 h-1.5 rounded-t-[3px] border-x-[1.5px] border-t-[1.5px] border-[rgb(var(--text-primary))]" />
            </span>
            <span className="flex h-4.5 gap-0.5">{shown.map(seg)}</span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
        <Key fill={collected.fill}>
          {collected.key} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{short(collected.value)}</b>
          {rate !== null && (
            <span className="tabular-nums">
              <span aria-hidden="true">· </span>
              <Figure name="paidSoFar" value={Math.round(rate)}>{k('paidPct', { pct: Math.round(rate) })}</Figure>
            </span>
          )}
        </Key>
        {parts.map((p) => (
          <Key key={p.id} fill={p.fill}>
            {p.key} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{short(p.value)}</b>
          </Key>
        ))}
        {prev && (
          <span className="md:ml-auto">
            {prev.accounts === undefined
              ? om('previousAmount', { amount: short(prev.amount) })
              : om('previous', { amount: short(prev.amount), count: prev.accounts })}
          </span>
        )}
      </div>
    </div>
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
      strip={loading ? <BandSkeleton label={k('loading')} /> : o ? <MoneyBar owed={o} short={short} /> : owed && !owed.ok ? <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{t(`overviewPage.owedModel.${owed.reason}`)}</p> : undefined}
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
