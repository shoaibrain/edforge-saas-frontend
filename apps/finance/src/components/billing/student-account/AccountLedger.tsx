/**
 * The Ledger tab: the statement for a period, on screen and newest first.
 *
 * What it lists is exactly what its Download puts in the PDF:
 * the balance brought forward, the period's charges and payments (reversals
 * netted in, as the PDF totals them), then each entry with its signed effect
 * and the balance after it. Bounded by the period, not by the account's history.
 */

import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Button, DateInput, PdfAction, NativeSelect, Skeleton } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { STATEMENT_PDF_MAX_LINES, useAccountStatement, useDownloadStatementPdf } from '@edforge/finance-services'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { formatDateMedium, schoolDateOptions } from '../../../utils/format-date'
import {
  ledgerFigures,
  ledgerRows,
  statementBreakdown,
  type LedgerGroup,
  type LedgerRow,
  type StatementBreakdown,
} from './ledger-rows'
import type { PeriodKey, StatementPeriod } from './statement-periods'
import { periodName } from './period-label'
import { StatementTooLong, statementTooLong } from './StatementTooLong'

const STEP = 25
type Filter = 'all' | LedgerGroup

function signed(amount: number, format: (n: number) => string): string {
  return `${amount < 0 ? '−' : '+'}${format(Math.abs(amount))}`
}

function signedOrZero(amount: number, format: (n: number) => string): string {
  return amount === 0 ? format(0) : signed(amount, format)
}

export interface AccountLedgerProps {
  schoolId: string
  accountId: string
  studentName: string
  periods: StatementPeriod[]
  periodKey: PeriodKey
  period: { from: string; to: string }
  onPeriodKeyChange: (key: PeriodKey) => void
  onCustomChange: (range: { from: string; to: string }) => void
  today: string
  settings: ResolvedSettings
  format: (amount: number) => string
  /** What each bill is for, by invoice id: a line names the bill, not only that one was issued. */
  titles?: ReadonlyMap<string, string>
}

export function AccountLedger({
  schoolId,
  accountId,
  studentName,
  periods,
  periodKey,
  period,
  onPeriodKeyChange,
  onCustomChange,
  today,
  settings,
  format,
  titles,
}: AccountLedgerProps) {
  const { t, i18n } = useTranslation('payments')
  const [filter, setFilter] = useState<Filter>('all')
  const [shown, setShown] = useState(STEP)
  const download = useDownloadStatementPdf()

  const valid = !!period.from && !!period.to && period.from <= period.to
  const statementQuery = useAccountStatement(schoolId, accountId, period, { enabled: valid })
  const statement = valid ? statementQuery.data : undefined
  const tooLong = valid ? statementTooLong(period, download, statement?.lines.length, STATEMENT_PDF_MAX_LINES) : null

  const allRows = statement ? ledgerRows(statement.lines) : []
  const rows = filter === 'all' ? allRows : allRows.filter((row) => row.group === filter)
  const figures = statement ? ledgerFigures(statement.lines) : null
  const breakdown = statement ? statementBreakdown(statement) : null
  const chosen = periods.find((p) => p.key === periodKey)
  const name = chosen ? periodName(chosen, i18n.language) : null

  const periodTabs = [...periods.map((p) => p.key), 'custom' as const].map((key) => ({
    id: key,
    label: t(`studentAccount.ledger.periods.${key}`),
  }))
  const filterOptions = (['all', 'charges', 'payments', 'refunds', 'adjustments'] as const).map((key) => ({
    value: key,
    label: t(`studentAccount.ledger.filters.${key}`),
  }))

  const resetPaging = () => setShown(STEP)
  // Within three months the year goes without saying.
  const short = periodKey === 'last3Months' && settings.calendarSystem !== 'bikram_sambat' && !i18n.language?.startsWith('ne')

  return (
    <section aria-labelledby="account-statement">
      <div className="mb-2 flex flex-wrap items-center gap-2.5">
        <h2 id="account-statement" className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{t('studentAccount.ledger.title')}</h2>
        <NativeSelect
          size="sm"
          value={periodKey}
          onChange={(key) => {
            resetPaging()
            onPeriodKeyChange(((key as PeriodKey | null) ?? 'last3Months'))
          }}
          options={periodTabs.map((p) => ({ value: p.id, label: p.label }))}
          aria-label={t('studentAccount.ledger.period')}
          selectClassName="min-w-40"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      {tooLong && (
        <div className="border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <StatementTooLong
            {...tooLong}
            presets={periods.map((p) => p.key).filter((k) => k !== periodKey && k !== 'all')}
            onChoose={(key) => {
              resetPaging()
              onPeriodKeyChange(key)
            }}
          />
        </div>
      )}

      {periodKey === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <DateInput
            value={period.from}
            onChange={(from) => onCustomChange({ from, to: period.to })}
            label={t('studentAccount.statement.from')}
            calendarSystem={settings.calendarSystem}
            today={today}
          />
          <DateInput
            value={period.to}
            onChange={(to) => onCustomChange({ from: period.from, to })}
            label={t('studentAccount.statement.to')}
            calendarSystem={settings.calendarSystem}
            today={today}
          />
          {period.from && period.to && period.from > period.to && (
            <p role="alert" className="pb-2 text-xs text-[rgb(var(--state-danger-fg))]">
              {t('studentAccount.statement.invalidPeriod')}
            </p>
          )}
        </div>
      )}

      {!valid ? null : statementQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4" aria-busy="true">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-5/6" />
        </div>
      ) : statementQuery.isError || !statement || !figures ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm text-[rgb(var(--state-danger-fg))]">
          <span className="flex-1">{t('studentAccount.ledger.loadFailed')}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void statementQuery.refetch()}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : (
        <>
          {statement.truncated && (
            <p role="status" className="border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--state-warning-bg))] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
              {t('studentAccount.ledger.truncated')}
            </p>
          )}

          {rows.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                {filter === 'all' ? t('studentAccount.ledger.empty') : t('studentAccount.ledger.emptyFilter')}
              </p>
              {filter === 'all' && periodKey !== 'all' && (
                <>
                  <p className="mt-1 text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.ledger.emptyHint')}</p>
                  <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onPeriodKeyChange('all')}>
                    {t('studentAccount.ledger.showAll')}
                  </Button>
                </>
              )}
            </div>
          ) : (
            <>
              <table className="w-full border-collapse text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-[rgb(var(--border-primary))] text-left text-xs font-semibold text-[rgb(var(--text-secondary))]">
                    <th scope="col" className="px-4 py-2.5 font-semibold">{t('studentAccount.ledger.dateColumn')}</th>
                    <th scope="col" className="px-2 py-2.5 font-semibold">{t('studentAccount.ledger.entryColumn')}</th>
                    <th scope="col" className="px-2 py-2.5 text-right font-semibold">{t('studentAccount.ledger.charged')}</th>
                    <th scope="col" className="px-2 py-2.5 text-right font-semibold">{t('studentAccount.ledger.paidColumn')}</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">{t('studentAccount.ledger.balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {periodKey !== 'all' && filter === 'all' && rows.length <= shown && (
                    <tr className="border-b border-[rgb(var(--border-primary))] align-top">
                      <DayCell iso={statement.periodFrom} date={formatDateMedium(statement.periodFrom, settings)} short={short} />
                      <td className="px-2 py-2.5 text-[rgb(var(--text-primary))]">{t('studentAccount.ledger.broughtForward')}</td>
                      <td />
                      <td />
                      <td data-clarity-mask="true" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-[rgb(var(--text-primary))]">{format(statement.previousBalance)}</td>
                    </tr>
                  )}
                  {/* Oldest first, so it ends on the balance; "show more" adds older lines above. */}
                  {rows.slice(0, shown).reverse().map((row) => (
                    <LedgerLine key={row.key} row={row} today={today} format={format} date={formatDateMedium(row.date, settings)} short={short} titles={titles} formatDay={(d) => formatDateMedium(d, settings).primary} />
                  ))}
                </tbody>
              </table>
              {rows.length > shown && (
                <div className="border-t border-[rgb(var(--border-primary))] px-4 py-3">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShown(shown + STEP)}>
                    {t('studentAccount.ledger.showMore', { count: Math.min(STEP, rows.length - shown) })}
                  </Button>
                </div>
              )}
            </>
          )}
          <div
            aria-label={t('studentAccount.ledger.figures')}
            role="group"
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]"
          >
            {(periodKey !== 'all' || statement.previousBalance !== 0) && (
              <>
                <Figure label={t('studentAccount.ledger.broughtForward')} value={format(statement.previousBalance)} />
                <Op>+</Op>
              </>
            )}
            <Figure
              label={t('studentAccount.ledger.charges')}
              value={format(breakdown ? breakdown.charges : figures.charges)}
              detail={!breakdown && figures.takenOff > 0 ? t('studentAccount.ledger.afterTakenOff', { amount: format(figures.takenOff) }) : undefined}
            />
            <Op>−</Op>
            <Figure
              label={t('studentAccount.ledger.payments')}
              value={format(breakdown ? breakdown.payments : figures.payments)}
              detail={!breakdown && figures.returned > 0 ? t('studentAccount.ledger.afterReturned', { amount: format(figures.returned) }) : undefined}
            />
            <Op>=</Op>
            <Figure label={t('studentAccount.ledger.balance')} value={format(statement.closingBalance)} />
            <span className="flex-1" />
            <span className="text-xs text-[rgb(var(--text-tertiary))]">
              {periodKey === 'all'
                ? t('studentAccount.ledger.periods.allSub')
                : formatSchoolDateRange(statement.periodFrom, statement.periodTo, 'medium', schoolDateOptions(settings, i18n.language))}
              {periodKey !== 'custom' && periodKey !== 'all' && name ? ` · ${name}` : ''}
            </span>
          </div>

          {breakdown && <BreakdownLines breakdown={breakdown} format={format} />}

        </>
      )}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-[rgb(var(--border-primary))] px-4 py-3 print:hidden">
        <NativeSelect
          size="sm"
          value={filter}
          onChange={(value) => {
            resetPaging()
            setFilter((value as Filter | null) ?? 'all')
          }}
          options={filterOptions}
          aria-label={t('studentAccount.ledger.show')}
          selectClassName="min-w-44"
        />
        <span className="flex-1" />
        <PdfAction
          size="inline"
          label={t('studentAccount.ledger.download')}
          pendingLabel={t('pdf.preparing')}
          doneLabel={t('pdf.downloaded')}
          pending={download.isPending}
          failed={download.isError}
          disabled={!valid || !!tooLong}
          onClick={() => download.mutate({ schoolId, accountId, from: period.from, to: period.to, studentName })}
        />
      </div>
      </div>
    </section>
  )
}

/** The server's split of the period's charges and payments (FIN-8.1). */
function BreakdownLines({ breakdown, format }: { breakdown: StatementBreakdown; format: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const b = breakdown
  return (
    <div
      role="group"
      aria-label={t('studentAccount.ledger.breakdown.title')}
      data-testid="ledger-breakdown"
      className="flex flex-col gap-1 border-b border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-secondary))]"
    >
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{t('studentAccount.ledger.charges')}</span>
        <Figure label={t('studentAccount.ledger.breakdown.grossCharges')} value={format(b.grossCharges)} />
        <Figure label={t('studentAccount.ledger.breakdown.adjustments')} value={signedOrZero(b.adjustments, format)} />
        <Figure label={t('studentAccount.ledger.breakdown.writeOffs')} value={signedOrZero(b.writeOffs, format)} />
      </p>
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{t('studentAccount.ledger.payments')}</span>
        <Figure label={t('studentAccount.ledger.breakdown.grossReceipts')} value={format(b.grossReceipts)} />
        <Figure label={t('studentAccount.ledger.breakdown.voids')} value={signedOrZero(b.voids, format)} />
        <Figure label={t('studentAccount.ledger.breakdown.refunds')} value={signedOrZero(b.refunds, format)} />
      </p>
      {b.creditAdjustments !== 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1" data-testid="ledger-credit-adjustments">
          <Figure
            label={t('studentAccount.ledger.breakdown.creditAdjustments')}
            value={format(b.creditAdjustments)}
            detail={t('studentAccount.ledger.breakdown.creditAdjustmentsNote')}
          />
        </p>
      )}
    </div>
  )
}

function Op({ children }: { children: ReactNode }) {
  return <span>{children}</span>
}

function Figure({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <span>
      {label} <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{value}</b>
      {detail && <span className="text-xs text-[rgb(var(--text-tertiary))]"> ({detail})</span>}
    </span>
  )
}

const LINK = 'text-xs font-semibold tabular-nums text-[rgb(var(--tint-ink))] hover:underline'

/** The day, with its weekday (or the other calendar's date) under it. */
function DayCell({ iso, date, short, today }: { iso: string; date: { primary: string; secondary?: string | null }; short: boolean; today?: string | null }) {
  const { i18n } = useTranslation('payments')
  const day = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  const language = i18n.language?.startsWith('ne') ? 'ne-NP' : 'en-US'
  const known = !Number.isNaN(day.getTime())
  const under = [date.secondary ?? (known ? new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(day) : null), today].filter(Boolean).join(' · ')
  return (
    <td className="whitespace-nowrap px-4 py-2.5 text-[rgb(var(--text-primary))]">
      {short && known ? new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(day) : date.primary}
      {under && <span className="block text-xs text-[rgb(var(--text-secondary))]">{under}</span>}
    </td>
  )
}

function LedgerLine({
  row,
  today,
  format,
  date,
  short,
  titles,
  formatDay,
}: {
  row: LedgerRow
  today: string
  format: (amount: number) => string
  date: { primary: string; secondary?: string | null }
  short: boolean
  titles?: ReadonlyMap<string, string>
  formatDay: (isoDay: string) => string
}) {
  const { t } = useTranslation('payments')
  const many = row.descriptions.length > 1
  // The server's line says what a payment was made by and which paper it is: "Payment R-1 via Card · invoice …".
  const paid = !many && row.kind === 'payment' ? /^Payment (\S+) via (.+?)(?: [·→]|$)/.exec(row.descriptions[0] ?? '') : null
  const billed = !many && row.kind === 'invoice' ? /^Invoice (\S+)/.exec(row.descriptions[0] ?? '') : null
  const number = paid?.[1] ?? billed?.[1]
  const title = many
    ? t('studentAccount.ledger.kindAcross', { kind: t(`studentAccount.ledger.kinds.${row.kind}`), count: row.descriptions.length })
    : paid
      ? t('studentAccount.ledger.paidBy', { method: paid[2] })
      : (row.kind === 'invoice' && row.link && titles?.get(row.link.id)) || t(`studentAccount.ledger.kinds.${row.kind}`)

  return (
    <tr className="border-b border-[rgb(var(--border-primary))] align-top last:border-b-0">
      <DayCell iso={row.date} date={date} short={short} today={row.date === today ? t('studentAccount.ledger.today') : null} />
      <td className="px-2 py-2.5">
        <p className="m-0 text-[rgb(var(--text-primary))]">{title}</p>
        {row.link?.to === 'invoice' && (
          <Link to="/invoices/$invoiceId" params={{ invoiceId: row.link.id }} className={LINK}>
            {number ?? t('studentAccount.ledger.viewInvoice')}
          </Link>
        )}
        {row.link?.to === 'payment' && (
          <Link to="/payments/$paymentId/receipt" params={{ paymentId: row.link.id }} className={LINK}>
            {number ?? (row.kind === 'void' ? t('studentAccount.ledger.viewPayment') : t('studentAccount.ledger.viewReceipt'))}
          </Link>
        )}
        {row.effectiveDate && (
          <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]" data-testid="ledger-previous-as-of">
            {t('studentAccount.ledger.previousAsOf', { date: formatDay(row.effectiveDate) })}
          </p>
        )}
        {!number &&
          row.descriptions.map((description, index) => (
            <p key={index} className="mt-0.5 break-words text-xs text-[rgb(var(--text-secondary))]">
              {description}
            </p>
          ))}
      </td>
      <td data-clarity-mask="true" className="whitespace-nowrap px-2 py-2.5 text-right text-[rgb(var(--text-primary))]">{row.amount > 0 ? format(row.amount) : null}</td>
      <td data-clarity-mask="true" className="whitespace-nowrap px-2 py-2.5 text-right text-[rgb(var(--text-primary))]">{row.amount < 0 ? format(-row.amount) : null}</td>
      <td data-clarity-mask="true" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-[rgb(var(--text-primary))]">{format(row.balance)}</td>
    </tr>
  )
}
