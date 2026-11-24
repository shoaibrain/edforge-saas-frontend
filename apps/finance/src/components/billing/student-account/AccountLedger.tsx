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
import {
  ArrowUpRight,
  Ban,
  Eraser,
  FileText,
  History,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react'
import { Button, DateInput, PdfAction, SegmentedControl, Select, Skeleton, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { STATEMENT_PDF_MAX_LINES, useAccountStatement, useDownloadStatementPdf } from '@edforge/finance-services'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatSchoolDate, formatSchoolDateRange } from '@edforge/date-utils'
import { formatDate, schoolDateOptions } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import {
  ledgerFigures,
  ledgerRows,
  rowsByDay,
  statementBreakdown,
  type LedgerGroup,
  type LedgerKind,
  type LedgerRow,
  type StatementBreakdown,
} from './ledger-rows'
import type { PeriodKey, StatementPeriod } from './statement-periods'
import { periodName } from './period-label'
import { StatementTooLong, statementTooLong } from './StatementTooLong'

const STEP = 25
type Filter = 'all' | LedgerGroup

const KIND_ICON: Record<LedgerKind, { icon: ReactNode; tone: string }> = {
  invoice: { icon: <FileText className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
  previous: { icon: <History className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
  payment: { icon: <Wallet className="h-4 w-4" />, tone: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' },
  refund: { icon: <RotateCcw className="h-4 w-4" />, tone: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' },
  void: { icon: <Ban className="h-4 w-4" />, tone: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' },
  writeOff: { icon: <Eraser className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
  cancelled: { icon: <Eraser className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
  previousChanged: { icon: <History className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
  adjustment: { icon: <SlidersHorizontal className="h-4 w-4" />, tone: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' },
}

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

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <SegmentedControl
          tabs={periodTabs}
          value={periodKey}
          onChange={(key) => {
            resetPaging()
            onPeriodKeyChange(key as PeriodKey)
          }}
          aria-label={t('studentAccount.ledger.period')}
        />
        <Select
          size="sm"
          value={filter}
          onChange={(value) => {
            resetPaging()
            setFilter((value as Filter | null) ?? 'all')
          }}
          options={filterOptions}
          aria-label={t('studentAccount.ledger.show')}
          buttonClassName="min-w-44"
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
              <div
                aria-hidden="true"
                className="flex gap-3 px-4 py-2 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]"
              >
                <span className="w-8" />
                <span className="flex-1">{t('studentAccount.ledger.entryColumn')}</span>
                <span className="w-28 text-right">{t('studentAccount.ledger.amount')}</span>
                <span className="hidden w-28 text-right sm:block">{t('studentAccount.ledger.balance')}</span>
              </div>
              {rowsByDay(rows.slice(0, shown)).map((day) => {
                const bs = bsSubOf(day.date, settings)
                return (
                  <section key={day.date} aria-label={formatDate(day.date, settings)}>
                    <h3 className="flex items-baseline gap-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-2 text-xs font-semibold text-[rgb(var(--text-primary))]">
                      {formatDate(day.date, settings)}
                      <span className="font-normal text-[rgb(var(--text-tertiary))]">
                        {[bs ? `BS ${bs}` : null, day.date === today ? t('studentAccount.ledger.today') : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </h3>
                    <ul>
                      {day.rows.map((row) => (
                        <LedgerLine key={row.key} row={row} format={format} formatDay={(d) => formatDate(d, settings)} />
                      ))}
                    </ul>
                  </section>
                )
              })}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[rgb(var(--border-primary))] px-4 py-3">
                {rows.length > shown && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setShown(shown + STEP)}>
                    {t('studentAccount.ledger.showMore', { count: Math.min(STEP, rows.length - shown) })}
                  </Button>
                )}
                <span className="flex-1" />
                {periodKey !== 'all' && (
                  <>
                    <span className="text-sm text-[rgb(var(--text-secondary))]">
                      {t('studentAccount.ledger.broughtForwardBefore', { date: formatSchoolDate(statement.periodFrom, 'medium', schoolDateOptions(settings, i18n.language)) })}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                      {format(statement.previousBalance)}
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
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

const LINK =
  'inline-flex items-center gap-0.5 text-xs font-semibold text-[rgb(var(--state-success-fg))] hover:underline'

function LedgerLine({
  row,
  format,
  formatDay,
}: {
  row: LedgerRow
  format: (amount: number) => string
  formatDay: (isoDay: string) => string
}) {
  const { t } = useTranslation('payments')
  const look = KIND_ICON[row.kind]
  const many = row.descriptions.length > 1

  return (
    <li className="flex items-start gap-3 border-t border-[rgb(var(--border-primary))] px-4 py-3">
      <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', look.tone)} aria-hidden="true">
        {look.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
          {many
            ? t('studentAccount.ledger.kindAcross', {
                kind: t(`studentAccount.ledger.kinds.${row.kind}`),
                count: row.descriptions.length,
              })
            : t(`studentAccount.ledger.kinds.${row.kind}`)}
          {row.link?.to === 'invoice' && (
            <Link to="/invoices/$invoiceId" params={{ invoiceId: row.link.id }} className={LINK}>
              {t('studentAccount.ledger.viewInvoice')}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
          {row.link?.to === 'payment' && (
            <Link to="/payments/$paymentId/receipt" params={{ paymentId: row.link.id }} className={LINK}>
              {row.kind === 'void' ? t('studentAccount.ledger.viewPayment') : t('studentAccount.ledger.viewReceipt')}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </p>
        {row.effectiveDate && (
          <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]" data-testid="ledger-previous-as-of">
            {t('studentAccount.ledger.previousAsOf', { date: formatDay(row.effectiveDate) })}
          </p>
        )}
        {row.descriptions.map((description, index) => (
          <p key={index} className="mt-0.5 break-words text-sm text-[rgb(var(--text-tertiary))]">
            {description}
          </p>
        ))}
        <p className="mt-0.5 text-xs tabular-nums text-[rgb(var(--text-tertiary))] sm:hidden">
          {t('studentAccount.ledger.balanceAfter', { amount: format(row.balance) })}
        </p>
      </div>
      <span
        className={cn(
          'w-28 shrink-0 text-right text-sm font-semibold tabular-nums',
          row.amount < 0 ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-primary))]',
        )}
      >
        <span className="sr-only">{t('studentAccount.ledger.amount')} </span>
        {signed(row.amount, format)}
      </span>
      <span className="hidden w-28 shrink-0 text-right text-sm tabular-nums text-[rgb(var(--text-tertiary))] sm:block">
        <span className="sr-only">{t('studentAccount.ledger.balance')} </span>
        {format(row.balance)}
      </span>
    </li>
  )
}
