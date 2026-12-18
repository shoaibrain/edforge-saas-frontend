/**
 * Collections report (review screen "Collections report", F-10). Route:
 * /finance/reports.
 *
 * One idea: is this term's money coming in, and which grades are behind? The
 * lead is a sentence a principal could read aloud, then billed against what
 * came in by school month (a month a long break falls in carries its name),
 * how it came in by method, and the grades furthest behind, least paid first.
 * Neutral ink only. Every figure is the server's dashboard summary for the
 * chosen period; a part it does not send is left out, never drawn as 0.
 */
import { useNavigate } from '@tanstack/react-router'
import { Download, Printer } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPill,
  FreshLine,
  MobilePageFrame,
  OfflineBanner,
  Skeleton,
  cn,
  useAccountBack,
  useIsPhone,
  useTableUrlState,
  type ListSearch,
  type SheetFilter,
  type TableSheet,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { monthName, monthShort, monthOf, type CalendarKind } from '../../lib/finance/calendar'
import { methodName } from '../../lib/finance-words'
import { gradeLabelOf } from '../billing/generate-invoice/labels'
import { downloadCsv } from '../billing/audit/audit-export'
import { YearUnavailable } from '../shared/YearUnavailable'
import { WHOLE_YEAR, useCollectionsReport, type CollectionsReport as Report } from './useCollectionsReport'
import { withoutCashInTen, type ReportGrade, type ReportMonth } from './report-model'

const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] p-5 ring-1 ring-inset ring-[rgb(var(--separator))]'
const BILLED_INK = 'bg-[rgb(var(--text-tertiary)/0.45)]'
const CAME_IN_INK = 'bg-[rgb(var(--text-secondary))]'

type T = (key: string, o?: Record<string, unknown>) => string

export function CollectionsReport() {
  const { t, i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const phone = useIsPhone()
  const data = useCollectionsReport()
  const { num, vals } = useLocalNumbers()
  const k: T = (key, o) => t(`reportsPage.${key}`, vals(o))
  const locale = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const back = useAccountBack({ label: t('setupFrame.back'), href: '/finance', onPress: () => void navigate({ to: '/' }) })

  const period = data.term ? data.term.name : k('wholeYear')
  const span = data.term ?? (data.year?.startDate && data.year?.endDate ? { startDate: data.year.startDate, endDate: data.year.endDate } : null)
  const sub = span ? k('sub', { period: data.term ? data.term.name : data.yearName, from: monthYear(span.startDate, data.kind, locale, num), to: monthYear(span.endDate, data.kind, locale, num) }) : period

  const termFilter: SheetFilter = { key: 'term', label: k('term'), all: k('wholeYear'), choices: data.terms.map((p) => ({ value: p.termId, label: p.name })) }
  const termPill = !data.noYear ? <FilterPill filter={termFilter} value={data.term?.termId} onChange={(v) => data.setTerm(v ?? WHOLE_YEAR)} /> : null

  const fresh = data.asOf ? <FreshLine asOf={data.asOf} /> : null
  const exportCsv = () => downloadCsv(reportCsv(data, k, t, locale), `collections-${(data.term?.name ?? data.yearName ?? 'year').replace(/[^\w-]+/g, '-').toLowerCase()}.csv`)
  const empty = !data.loading && !data.summary.isError && !!data.server && !data.totals

  const body = data.noYear ? (
    <EmptyState size="card" title={k('noYear')} />
  ) : data.yearsQuery.isError ? (
    <YearUnavailable error={data.yearsQuery.error} onRetry={() => void data.yearsQuery.refetch()} />
  ) : data.summary.isError ? (
    <ErrorState size="card" title={k('errorTitle')} description={k('errorBody')} action={<Button variant="secondary" onClick={() => void data.summary.refetch()}>{k('retry')}</Button>} />
  ) : data.loading ? (
    <ReportSkeleton />
  ) : empty ? (
    <EmptyState
      size="card"
      title={data.term ? k('emptyTitle', { period }) : k('emptyYearTitle')}
      description={k('emptyBody')}
      action={data.term ? <Button variant="secondary" onClick={() => data.setTerm(WHOLE_YEAR)}>{k('seeYear')}</Button> : undefined}
    />
  ) : (
    <ReportBody data={data} k={k} t={t} locale={locale} phone={phone} />
  )

  if (phone) {
    return (
      <>
        <OfflineBanner />
        <MobilePageFrame chrome="pushed" title={k('title')} back={back}>
          <div data-page="finance-reports" className="flex flex-col gap-4">
            <div className="flex flex-col gap-0.5">
              <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p>
              {fresh}
            </div>
            {termPill}
            {body}
          </div>
        </MobilePageFrame>
      </>
    )
  }

  return (
    <div data-page="finance-reports" className="flex flex-col gap-4 p-4 lg:p-6">
      <OfflineBanner />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{k('title')}</h1>
          <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>
          {fresh && <div className="mt-0.5 text-sm">{fresh}</div>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {termPill}
          <Button variant="ghost" disabled={!data.totals} onClick={exportCsv}>
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {k('export')}
          </Button>
          <Button variant="ghost" disabled={!data.totals} onClick={() => window.print()}>
            <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {k('print')}
          </Button>
        </div>
      </header>
      {body}
    </div>
  )
}

function monthYear(iso: string, kind: CalendarKind, locale: 'en' | 'ne', num: (v: number | string) => string): string {
  const m = monthOf(iso, kind)
  return `${monthName(m, kind, locale)} ${num(m.year)}`
}

function ReportBody({ data, k, t, locale, phone }: { data: Report; k: T; t: T; locale: 'en' | 'ne'; phone: boolean }) {
  const { num } = useLocalNumbers()
  const pct = (n: number) => `${num(n)}%`
  const totals = data.totals!
  const lowest = data.lowest
  const lowName = lowest ? monthName(lowest.month, data.kind, locale) : ''

  const chart = (
    <section className={CARD} aria-labelledby="rp-lead">
      <p id="rp-lead" className="m-0 mb-4 text-lg font-medium leading-relaxed text-[rgb(var(--text-primary))]">
        <b className="font-semibold">{k('lead', { pct: pct(totals.pct) })}</b>
        {lowest && <> {lowest.event ? k('lowestWith', { month: lowName, pct: pct(lowest.pct), event: lowest.event }) : k('lowest', { month: lowName, pct: pct(lowest.pct) })}</>}
      </p>
      {data.months.length > 0 ? (
        <MonthBars months={data.months} kind={data.kind} locale={locale} k={k} short={data.currency.formatShort} whole={data.currency.formatWhole} />
      ) : (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('noMonths')}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[rgb(var(--text-secondary))]">
        <span className="inline-flex items-center gap-1.5">
          <i className={cn('inline-block h-2.5 w-2.5 rounded-sm', CAME_IN_INK)} aria-hidden="true" />
          {k('cameIn')} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{data.currency.formatWhole(totals.cameIn)}</b>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className={cn('inline-block h-2.5 w-2.5 rounded-sm', BILLED_INK)} aria-hidden="true" />
          {k('billed')} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{data.currency.formatWhole(totals.billed)}</b>
        </span>
      </div>
    </section>
  )

  const ten = withoutCashInTen(data.methods)
  const cashFirst = data.methods[0]?.gateway === 'cash'
  const how = (
    <section className={CARD} aria-labelledby="rp-how">
      <h2 id="rp-how" className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{k('how')}</h2>
      {data.methods.length === 0 ? (
        <p className="m-0 mt-2 text-sm text-[rgb(var(--text-secondary))]">{totals.cameIn > 0 ? k('noSplit') : k('noMethods')}</p>
      ) : (
        <>
          {ten !== null && <p className="m-0 mb-2 mt-1 text-sm text-[rgb(var(--text-secondary))]">{cashFirst && ten > 0 ? k('cashLeads', { n: ten }) : k('withoutCash', { n: ten })}</p>}
          <ul className="m-0 list-none p-0">
            {data.methods.map((m) => (
              <li key={m.gateway} className="grid min-h-10 grid-cols-[1fr_auto_3.5rem] items-center gap-4 border-t border-[rgb(var(--separator))] text-sm tabular-nums first:border-t-0">
                <span className="text-[rgb(var(--text-primary))]">{methodName(m.gateway, t)}</span>
                <b className="text-right font-semibold text-[rgb(var(--text-primary))]">{data.currency.formatWhole(m.amount)}</b>
                <span className="text-right text-[rgb(var(--text-secondary))]">{pct(m.pct)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )

  return (
    <>
      {phone ? (
        <>
          {chart}
          {how}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {chart}
          {how}
        </div>
      )}
      {data.grades.length > 0 && <GradesBehind grades={data.grades} k={k} t={t} money={data.currency.formatWhole} />}
    </>
  )
}

function MonthBars({ months, kind, locale, k, short, whole }: { months: readonly ReportMonth[]; kind: CalendarKind; locale: 'en' | 'ne'; k: T; short: (n: number) => string; whole: (n: number) => string }) {
  const { num } = useLocalNumbers()
  const most = Math.max(1, ...months.map((m) => Math.max(m.billed, m.cameIn)))
  const label = months.map((m) => k('monthLine', { month: monthName(m.month, kind, locale), cameIn: whole(m.cameIn), billed: whole(m.billed) })).join('; ')
  return (
    <div role="img" aria-label={`${k('chartLabel')}. ${label}`} className="flex h-48 items-end gap-3.5">
      {months.map((m) => {
        const top = Math.max(m.billed, m.cameIn)
        const inPct = top > 0 ? Math.min(100, (m.cameIn / top) * 100) : 0
        return (
          <div key={m.startDate} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" aria-hidden="true">
            <span className="text-xs font-semibold tabular-nums text-[rgb(var(--text-primary))]">{m.billed > 0 ? `${num(Math.round((m.cameIn / m.billed) * 100))}%` : ''}</span>
            <div className="relative flex w-full max-w-14 flex-1 items-end" style={{ maxHeight: `${(top / most) * 100}%` }}>
              <span className={cn('absolute inset-x-0 bottom-0 h-full rounded-t-md rounded-b-sm', m.billed >= m.cameIn ? BILLED_INK : CAME_IN_INK)} />
              <span className={cn('relative w-full rounded-t-md rounded-b-sm', CAME_IN_INK)} style={{ height: `${inPct}%` }} />
            </div>
            <span className="text-xs text-[rgb(var(--text-secondary))]">{monthShort(m.month, kind, locale)}</span>
            <span className="min-h-3.5 max-w-full truncate text-xs leading-3.5 text-[rgb(var(--text-tertiary))]">{m.event ?? ''}</span>
            <span className="hidden whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-secondary))] sm:block">{short(m.cameIn)}</span>
          </div>
        )
      })}
    </div>
  )
}

function GradesBehind({ grades, k, t, money }: { grades: readonly ReportGrade[]; k: T; t: T; money: (n: number) => string }) {
  const navigate = useNavigate()
  const { num } = useLocalNumbers()
  const raw = {} as Record<string, unknown>
  const name = (g: ReportGrade) => gradeLabelOf(g.gradeLevel, t)
  const paid = (g: ReportGrade) => (
    <span className="inline-flex items-center gap-2 tabular-nums">
      <span className="inline-block h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--track))]" aria-hidden="true">
        <i className={cn('block h-full', CAME_IN_INK)} style={{ width: `${g.pct ?? 0}%` }} />
      </span>
      {num(g.pct ?? 0)}%
    </span>
  )
  const sheet: TableSheet<ReportGrade> = {
    id: 'finance.reports.grades',
    job: { brings: 'Which grades need a push this term', decides: 'Where to send reminders first', next: "Open the grade's student accounts" },
    label: k('gradesLabel'),
    noun: k('gradesNoun'),
    rowId: (g) => g.gradeLevel,
    lead: { id: 'grade', label: k('grade'), name, cell: (g) => <b className="font-medium">{name(g)}</b> },
    columns: [
      { id: 'billed', label: k('billed'), align: 'end', cell: (g) => <span className="tabular-nums">{money(g.billed)}</span> },
      { id: 'came-in', label: k('cameIn'), cell: paid },
      { id: 'owed', label: k('owed'), align: 'end', cell: (g) => <span className="tabular-nums">{money(g.owed)}</span> },
    ],
    phone: { title: name, sub: (g) => k('paid', { pct: `${num(g.pct ?? 0)}%` }), value: (g) => money(g.owed) },
    search: false,
    rowTap: 'record',
  }
  const url = useTableUrlState(raw, (_next: ListSearch) => undefined, sheet)
  return (
    <section aria-labelledby="rp-grades" className="flex flex-col gap-2">
      <h2 id="rp-grades" className="m-0 px-1 text-xl font-semibold text-[rgb(var(--text-primary))]">{k('grades')}</h2>
      <DataTable
        sheet={sheet}
        rows={grades}
        url={url}
        sortOnDevice={false}
        onOpen={(g) => g && void navigate({ to: '/accounts', search: { grade: g.gradeLevel } as never })}
        foot={k('gradesFoot')}
      />
    </section>
  )
}

function ReportSkeleton() {
  return (
    <div className={cn(CARD, 'flex flex-col gap-5')} aria-busy="true">
      <Skeleton className="h-5 w-3/5" />
      <div className="flex h-40 items-end gap-3.5">
        {[60, 70, 66, 40, 80, 35].map((h, i) => (
          <div key={i} className="flex-1" style={{ height: `${h}%` }}>
            <Skeleton className="h-full w-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** The report as shown, for a spreadsheet: months, methods, grades. */
function reportCsv(data: Report, k: T, t: T, locale: 'en' | 'ne'): string {
  const c = (key: string) => k(`csv.${key}`)
  const lines: string[] = []
  const row = (...cells: unknown[]) => lines.push(cells.map(csvCell).join(','))
  row(c('month'), c('billed'), c('cameIn'))
  for (const m of data.months) row(`${monthName(m.month, data.kind, locale)} ${m.month.year}`, m.billed, m.cameIn)
  lines.push('')
  row(c('method'), c('amount'), c('share'))
  for (const m of data.methods) row(methodName(m.gateway, t), m.amount, `${m.pct}%`)
  lines.push('')
  row(c('grade'), c('billed'), c('cameIn'), c('owed'))
  for (const g of data.grades) row(gradeLabelOf(g.gradeLevel, t), g.billed, g.cameIn, g.owed)
  return lines.join('\n')
}
