/**
 * Admin Student Accounts Page
 *
 * View student billing accounts with balances.
 * Expanded rows show tabbed detail: Ledger | Invoices | Payments.
 * Route: /finance/billing/accounts
 */

import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Loader2,
  Users,
  Wallet,
  Mail,
  Pencil,
  FileText,
} from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  TanstackDataTable,
  createExpandColumn,
  createSelectColumn,
  FilterTabs,
  IdentityCell,
  SelectionContextBar,
  type SelectionAction,
  type ColumnDef,
  StatBand,
  type StatMetric,
  DateInput,
} from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useAppStore } from '../../../stores/app.store'
import {
  useStudentAccounts,
  useStudentAccountSummary,
  useStudentLedger,
  useInvoices,
  useAccountStatement,
  useDownloadStatementPdf,
  buildServerPaginationProps,
} from '@edforge/finance-services'
import type { StudentAccount, StudentLedgerEntry, Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { FinanceStatusChip } from '../../../components/shared'
import { formatDate, formatDateDual } from '../../../utils/format-date'
import { notifyComingSoon } from '../../../components/shared'
import { BulkSendStatementsDrawer } from '../../../components/billing/BulkSendStatementsDrawer'
import { BulkAdjustBalanceDrawer } from '../../../components/billing/BulkAdjustBalanceDrawer'
import type { RowSelectionState } from '@tanstack/react-table'

type AccountTab = 'ledger' | 'invoices' | 'payments'
type Translate = (key: string, options?: Record<string, unknown>) => string

const ACCOUNT_TABS = [
  { key: 'ledger', labelKey: 'studentAccount.tabs.ledger' },
  { key: 'invoices', labelKey: 'studentAccount.tabs.invoices' },
  { key: 'payments', labelKey: 'studentAccount.tabs.payments' },
] satisfies { key: AccountTab; labelKey: string }[]

// ============================================================================
// LEDGER TAB
// ============================================================================

function LedgerTab({ schoolId, accountId }: { schoolId: string; accountId: string }) {
  const { t } = useTranslation('payments')
  const ledgerSettings = useFinanceSettings()
  const { format } = useCurrency(ledgerSettings)
  const { data: ledger, isLoading, isError, error, refetch } = useStudentLedger(schoolId, accountId)
  // getStudentLedger now always returns an array; the Array.isArray fallback
  // remains as a defense against a future regression but should never fire.
  const entries: StudentLedgerEntry[] = Array.isArray(ledger) ? ledger : []

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="text-center py-6">
        <p className="text-xs text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]">
          {t('studentAccount.error.ledgerLoadFailed')}
        </p>
        <p className="text-xs text-[rgb(var(--text-tertiary))] mt-1">
          {(error as Error)?.message ?? t('studentAccount.error.unknown')}
        </p>
        <button
          type="button"
          onClick={() => { void refetch() }}
          className="mt-2 text-xs px-2 py-1 rounded border border-[rgb(var(--border-primary))] hover:bg-[rgb(var(--background-secondary))]"
        >
          {t('actions.retry')}
        </button>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-6">
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.empty.noLedger')}</p>
      </div>
    )
  }

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b border-[rgb(var(--border-primary))]">
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.date')}</th>
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.type')}</th>
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.description')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.debit')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.credit')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.balance')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[rgb(var(--border-primary))]">
        {entries.map((entry) => (
          <tr key={entry.id}>
            <td className="px-2 py-1.5 text-xs text-[rgb(var(--text-secondary))]">
              {formatDate(entry.date, ledgerSettings)}
            </td>
            <td className="px-2 py-1.5">
              <FinanceStatusChip status={entry.entryType} size="xs" />
            </td>
            <td className="px-2 py-1.5 text-xs text-[rgb(var(--text-primary))]">
              {entry.description}
            </td>
            <td className="px-2 py-1.5 text-xs text-right text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]">
              {entry.debit > 0 ? format(entry.debit) : ''}
            </td>
            <td className="px-2 py-1.5 text-xs text-right text-[rgb(var(--state-success-fg))] ">
              {entry.credit > 0 ? format(entry.credit) : ''}
            </td>
            <td className="px-2 py-1.5 text-xs text-right font-medium text-[rgb(var(--text-primary))]">
              {format(entry.balance)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ============================================================================
// INVOICES TAB
// ============================================================================

function InvoicesTab({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const invSettings = useFinanceSettings()
  const { format } = useCurrency(invSettings)
  const { data, isLoading } = useInvoices(schoolId, { studentId })
  const invoices: Invoice[] = Array.isArray(data) ? data : (data?.items ?? [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
      </div>
    )
  }

  if (invoices.length === 0) {
    return (
      <div className="text-center py-6">
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.empty.noInvoices')}</p>
      </div>
    )
  }

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b border-[rgb(var(--border-primary))]">
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.invoiceNumber')}</th>
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.status')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.total')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.due')}</th>
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.dueDate')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[rgb(var(--border-primary))]">
        {invoices.map((invoice) => (
          <tr
            key={invoice.id}
            className="hover:bg-[rgb(var(--background-primary))] cursor-pointer transition-colors"
            onClick={() => navigate({ to: '/invoices/$invoiceId', params: { invoiceId: invoice.id } })}
          >
            <td className="px-2 py-1.5 text-xs font-medium text-[rgb(var(--action-secondary-fg))] ">
              {invoice.invoiceNumber}
            </td>
            <td className="px-2 py-1.5"><FinanceStatusChip status={invoice.status} size="xs" /></td>
            <td className="px-2 py-1.5 text-xs text-right text-[rgb(var(--text-primary))]">
              {format(invoice.grandTotal)}
            </td>
            <td className="px-2 py-1.5 text-xs text-right font-medium">
              <span className={invoice.amountDue > 0 ? 'text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-success-fg))] '}>
                {format(invoice.amountDue)}
              </span>
            </td>
            <td className="px-2 py-1.5 text-xs text-[rgb(var(--text-secondary))]">
              {formatDateDual(invoice.dueDate, invSettings)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ============================================================================
// PAYMENTS TAB
// ============================================================================

// Sprint 5, Ticket 5.3 will replace this with actual per-student payment records
// using useSchoolPayments filtered by studentAccountId.
function PaymentsTab({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  return <PaymentsFromLedger schoolId={schoolId} studentId={studentId} />
}

function PaymentsFromLedger({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t } = useTranslation('payments')
  const paySettings = useFinanceSettings()
  const { format } = useCurrency(paySettings)
  const { data, isLoading } = useInvoices(schoolId, { studentId })
  const invoices: Invoice[] = Array.isArray(data) ? data : (data?.items ?? [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
      </div>
    )
  }

  const paidInvoices = invoices.filter((inv) => inv.amountPaid > 0)

  if (paidInvoices.length === 0) {
    return (
      <div className="text-center py-6">
        <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.empty.noPayments')}</p>
      </div>
    )
  }

  return (
    <table className="w-full">
      <thead>
        <tr className="border-b border-[rgb(var(--border-primary))]">
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.invoiceNumber')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.amountPaid')}</th>
          <th className="text-right px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.grandTotal')}</th>
          <th className="text-left px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))] uppercase">{t('studentAccount.columns.status')}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[rgb(var(--border-primary))]">
        {paidInvoices.map((inv) => (
          <tr key={inv.id}>
            <td className="px-2 py-1.5 text-xs font-medium text-[rgb(var(--text-primary))]">
              {inv.invoiceNumber}
            </td>
            <td className="px-2 py-1.5 text-xs text-right text-[rgb(var(--state-success-fg))] ">
              {format(inv.amountPaid)}
            </td>
            <td className="px-2 py-1.5 text-xs text-right text-[rgb(var(--text-secondary))]">
              {format(inv.grandTotal)}
            </td>
            <td className="px-2 py-1.5"><FinanceStatusChip status={inv.status} size="xs" /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ============================================================================
// ACCOUNT DETAIL (expanded row content)
// ============================================================================

// ============================================================================
// PD.3.5 — OPENING BALANCE SUMMARY CARD
// ============================================================================

function OpeningBalanceCard({
  account,
  format,
  settings,
}: {
  account: StudentAccount
  format: (amount: number) => string
  settings: ReturnType<typeof useFinanceSettings>
}) {
  const { t } = useTranslation('payments')
  const [expanded, setExpanded] = useState(false)
  const amount = account.openingBalance ?? 0
  const remaining = account.openingBalanceRemaining ?? amount
  const settled = Math.max(0, amount - remaining)
  const note = account.openingBalanceNote
  const noteIsLong = (note?.length ?? 0) > 80

  return (
    <div className="rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-3">
      <div className="flex items-center gap-2 mb-2">
        <Wallet className="w-4 h-4 text-[rgb(var(--text-secondary))]" />
        <p className="text-xs uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
          {t('studentAccount.openingBalance.title')}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.openingBalance.amount')}</p>
          <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">
            {format(amount)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.openingBalance.asOf')}</p>
          <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">
            {account.openingBalanceAsOf
              ? formatDate(account.openingBalanceAsOf, settings)
              : '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.openingBalance.remaining')}</p>
          <p className={`text-sm font-semibold ${
            remaining > 0
              ? 'text-[rgb(var(--state-warning-fg))]'
              : 'text-[rgb(var(--state-success-fg))]'
          }`}>
            {format(remaining)}
            {settled > 0 && (
              <span className="ml-2 text-xs font-normal text-[rgb(var(--text-tertiary))]">
                ({t('studentAccount.openingBalance.settled', { amount: format(settled) })})
              </span>
            )}
          </p>
        </div>
      </div>
      {note && (
        <div className="mt-2 pt-2 border-t border-[rgb(var(--border-primary))]">
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('studentAccount.openingBalance.note')}</p>
          <p
            className={`text-sm text-[rgb(var(--text-secondary))] ${
              expanded ? '' : 'line-clamp-1'
            }`}
            title={note}
          >
            {note}
          </p>
          {noteIsLong && (
            <button
              type="button"
              className="text-xs text-[rgb(var(--text-link))] hover:underline mt-0.5"
              onClick={() => setExpanded(prev => !prev)}
            >
              {expanded ? t('studentAccount.openingBalance.showLess') : t('studentAccount.openingBalance.showMore')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Statement of account for a chosen period: the running figures, and a PDF.
 *
 * The period defaults to the current month as a starting point and is then
 * adjusted by the operator. `DateInput` shows it in the tenant's own calendar
 * — Bikram Sambat for this pilot — so an operator billing Kartik picks Kartik's
 * boundaries rather than November's, while the wire stays Gregorian ISO.
 *
 * Dates are built from local calendar parts, not `toISOString()`. Nepal is
 * UTC+05:45, so a UTC-derived "today" is still yesterday until 05:45 local —
 * which would silently shift the default period, and on the 1st of a month
 * would default to the whole of the *previous* month.
 *
 * This is the only place arrears are restated. The invoices themselves stay
 * open-item and unchanged — see the backend's StatementsService for why
 * charging arrears onto a new invoice would bill the same money twice.
 */
function localIsoDate(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function StatementPanel({
  account,
  schoolId,
}: {
  account: StudentAccount
  schoolId: string
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const today = localIsoDate()
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const download = useDownloadStatementPdf()

  const invalidPeriod = from > to

  // The figures the PDF will carry, shown before the operator commits to a
  // download — they are the answer to "what does this family owe?", and an
  // operator at a counter should not have to open a file to read them.
  const { data: statement, isLoading: statementLoading } = useAccountStatement(
    schoolId,
    account.id,
    { from, to },
    { enabled: !invalidPeriod },
  )

  const hintId = `statement-hint-${account.id}`

  return (
    <div className="bg-[rgb(var(--background-primary))] rounded-lg p-3 border border-[rgb(var(--border-primary))]">
      <div className="flex flex-wrap items-end gap-3">
        <DateInput
          value={from}
          onChange={setFrom}
          label={t('studentAccount.statement.from')}
          calendarSystem={settings.calendarSystem}
        />
        <DateInput
          value={to}
          onChange={setTo}
          label={t('studentAccount.statement.to')}
          calendarSystem={settings.calendarSystem}
        />
        <button
          type="button"
          disabled={invalidPeriod || download.isPending}
          aria-describedby={hintId}
          onClick={() => {
            download.mutate({
              schoolId,
              accountId: account.id,
              from,
              to,
              studentName: account.studentFullName ?? account.studentName,
            })
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border border-[rgb(var(--border-primary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {download.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileText className="w-4 h-4" />
          )}
          {t('studentAccount.statement.download')}
        </button>
      </div>

      {!invalidPeriod && statement && !statementLoading && (
        <div className="mt-3 flex flex-wrap gap-6">
          <div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statement.previousBalance')}
            </p>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {format(statement.previousBalance)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statement.periodCharges')}
            </p>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {format(statement.periodCharges)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statement.periodPayments')}
            </p>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {format(statement.periodPayments)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('studentAccount.statement.totalDue')}
            </p>
            <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">
              {format(statement.closingBalance)}
            </p>
          </div>
        </div>
      )}

      <p
        id={hintId}
        className="mt-2 text-xs text-[rgb(var(--text-tertiary))]"
        {...(invalidPeriod ? { role: 'alert' as const } : {})}
      >
        {invalidPeriod
          ? t('studentAccount.statement.invalidPeriod')
          : t('studentAccount.statement.hint')}
      </p>
    </div>
  )
}

function AccountDetail({
  account,
  schoolId,
}: {
  account: StudentAccount
  schoolId: string
}) {
  const { t } = useTranslation('payments')
  const detailSettings = useFinanceSettings()
  const { format } = useCurrency(detailSettings)
  const [activeTab, setActiveTab] = useState<AccountTab>('ledger')
  const tabs = ACCOUNT_TABS.map((tab) => ({ key: tab.key, label: t(tab.labelKey) }))

  return (
    <div className="px-4 pb-4 space-y-3">
      {/* Pilot Onboarding Hardening PD.3.5 — Opening Balance summary card.
          Rendered only when the operator has set previous-dues on this
          account. The 3-col grid below covers the always-on state. */}
      {account.openingBalance !== undefined && account.openingBalance !== null && (
        <OpeningBalanceCard
          account={account}
          format={format}
          settings={detailSettings}
        />
      )}

      <StatementPanel account={account} schoolId={schoolId} />

      {/* Summary Header */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-[rgb(var(--background-primary))] rounded-lg p-3 border border-[rgb(var(--border-primary))]">
          <p className="text-xs uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{t('studentAccount.balance')}</p>
          <p className={`text-sm font-semibold mt-0.5 ${
            account.balance > 0 ? 'text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-success-fg))] '
          }`}>
            {format(account.balance)}
          </p>
        </div>
        <div className="bg-[rgb(var(--background-primary))] rounded-lg p-3 border border-[rgb(var(--border-primary))]">
          <p className="text-xs uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{t('studentAccount.totalPaid')}</p>
          <p className="text-sm font-semibold mt-0.5 text-[rgb(var(--text-primary))]">
            {format(account.totalPaid)}
          </p>
        </div>
        <div className="bg-[rgb(var(--background-primary))] rounded-lg p-3 border border-[rgb(var(--border-primary))]">
          <p className="text-xs uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{t('studentAccount.lastPayment')}</p>
          <p className="text-sm font-semibold mt-0.5 text-[rgb(var(--text-primary))]">
            {account.lastPaymentDate ? formatDate(account.lastPaymentDate, detailSettings) : t('studentAccount.never')}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <FilterTabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(key) => setActiveTab(key as AccountTab)}
        className="rounded-lg bg-[rgb(var(--background-tertiary))] p-1"
      />

      {/* Tab Content */}
      <div className="border border-[rgb(var(--border-primary))] rounded-lg overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          >
            {activeTab === 'ledger' && (
              <LedgerTab schoolId={schoolId} accountId={account.id} />
            )}
            {activeTab === 'invoices' && (
              <InvoicesTab schoolId={schoolId} studentId={account.studentId} />
            )}
            {activeTab === 'payments' && (
              <PaymentsTab schoolId={schoolId} studentId={account.studentId} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

// ============================================================================
// AVATAR HELPER
// ============================================================================

function getAvatarUrl(seed: string): string {
  return `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(seed)}&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`
}

// ============================================================================
// COLUMN DEFINITIONS
// ============================================================================

// Bucket a numeric balance into the facet keys we expose in the dropdown.
function balanceBucket(balance: number): 'zero' | 'low' | 'mid' | 'high' {
  if (balance <= 0) return 'zero'
  if (balance < 500) return 'low'
  if (balance < 2000) return 'mid'
  return 'high'
}

const BALANCE_OPTIONS: Array<{ value: string; label?: string; labelKey?: string }> = [
  { value: 'zero', labelKey: 'studentAccount.balanceBuckets.noBalance' },
  { value: 'low', label: '< 500' },
  { value: 'mid', label: '500-2,000' },
  { value: 'high', label: '2,000+' },
]

function buildColumns(
  format: (amount: number) => string,
  settings: ReturnType<typeof useFinanceSettings>,
  t: Translate,
): ColumnDef<StudentAccount, unknown>[] {
  return [
  createSelectColumn<StudentAccount>(),
  createExpandColumn<StudentAccount>(),
  {
    accessorKey: 'studentName',
    header: t('studentAccount.columns.studentName'),
    size: 280,
    cell: ({ row }) => {
      const account = row.original
      return (
        <IdentityCell
          // `studentFullName` is the academics-resolved name (includes the
          // middle name); `studentName` is the account's own snapshot and
          // the only thing available when academics is unreachable.
          name={account.studentFullName ?? account.studentName ?? ''}
          avatarSrc={getAvatarUrl(account.studentId)}
          fallback={<UuidBadge value={account.studentId ?? ''} />}
        />
      )
    },
  },
  {
    accessorKey: 'gradeLevel',
    header: t('studentAccount.columns.grade'),
    size: 90,
    enableSorting: false,
    cell: ({ row }) => {
      // School's local grade code verbatim (PG / UKG / 9), matching the
      // Academics roster chip. Sparse by design — an em-dash when academics
      // enrichment is unavailable, rather than implying "no grade".
      const grade = row.original.gradeLevel
      if (!grade) {
        return <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
      }
      return (
        <span className="inline-grid h-6 min-w-8 place-items-center rounded-[7px] bg-[rgb(var(--accent-academics)/0.12)] px-2 text-xs font-semibold tabular-nums text-[rgb(var(--accent-academics-text))]">
          {grade}
        </span>
      )
    },
  },
  {
    accessorKey: 'balance',
    header: t('studentAccount.columns.balance'),
    meta: { align: 'right' as const },
    cell: ({ row }) => {
      const account = row.original
      return (
        <span className={account.balance > 0 ? 'text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-success-fg))] '}>
          {format(account.balance)}
        </span>
      )
    },
  },
  // Hidden column that the Balance facet filters against — derives a stable
  // bucket key from the numeric balance so the dropdown options stay finite.
  {
    id: 'balanceBucket',
    accessorFn: (row) => balanceBucket(row.balance),
    header: t('studentAccount.columns.balanceBucket'),
    enableHiding: true,
    enableSorting: false,
    filterFn: 'arrIncludesSome',
    cell: () => null,
    meta: {
      hideable: true,
    },
  },
  {
    accessorKey: 'totalPaid',
    header: t('studentAccount.totalPaid'),
    meta: { align: 'right' as const },
    cell: ({ row }) => (
      <span className="text-[rgb(var(--text-secondary))]">
        {format(row.original.totalPaid)}
      </span>
    ),
  },
  {
    accessorKey: 'lastPaymentDate',
    header: t('studentAccount.lastPayment'),
    cell: ({ row }) => (
      <span className="text-[rgb(var(--text-secondary))]">
        {row.original.lastPaymentDate ? formatDate(row.original.lastPaymentDate, settings) : t('studentAccount.never')}
      </span>
    ),
  },
]
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function StudentAccountsPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format, formatCompact } = useCurrency(settings)
  const columns = useMemo(() => buildColumns(format, settings, t), [format, settings, t])

  const {
    data: accounts,
    isLoading,
    hasMore,
    loadMore,
    isFetchingNextPage,
  } = useStudentAccounts(schoolId ?? '')

  // Issue #357 — the hook has always been cursor-paginated; the page just
  // never passed the controls on, so the table stopped at the first server
  // page and stated that page's size as the total.
  const { serverPagination, isFetching } = buildServerPaginationProps({
    hasMore,
    loadMore,
    isFetchingNextPage,
  })


  const accountList: StudentAccount[] = useMemo(() => accounts ?? [], [accounts])

  // School-wide totals come from the summary endpoint, NOT the loaded rows:
  // the list is cursor-paginated, so row-derived figures describe only the
  // pages fetched so far and climb as the operator pages ("50+" → "607").
  // The row-derived values stay as the fallback for the window before the
  // summary resolves, and if it fails outright — a partial number beats an
  // empty header, and `isPartial` marks it as such.
  const { data: summary } = useStudentAccountSummary(schoolId ?? '')

  const kpi = useMemo(() => {
    if (summary) {
      return {
        totalStudents: summary.totalAccounts,
        totalOutstanding: summary.totalOutstanding,
        fullyPaidCount: summary.accountsFullyPaid,
        overdueCount: summary.accountsWithBalance,
        isPartial: summary.truncated,
      }
    }
    return {
      totalStudents: accountList.length,
      totalOutstanding: accountList.reduce(
        (sum, a) => sum + (a.balance > 0 ? a.balance : 0),
        0,
      ),
      fullyPaidCount: accountList.filter((a) => a.balance <= 0 && a.totalPaid > 0)
        .length,
      overdueCount: accountList.filter((a) => a.balance > 0).length,
      isPartial: true,
    }
  }, [summary, accountList])

  // The tiles read school-wide totals, so the lower-bound marker must track
  // the SUMMARY's completeness, not the list's `hasMore`. Keying it off the
  // list would append "+" to an exact figure — "607+" — which is a worse lie
  // than the "50+" it replaced. `isPartial` is true only while the summary
  // is still loading (tiles fall back to loaded rows) or when the server
  // flagged its scan as truncated.
  const countSuffix = kpi.isPartial ? '+' : ''

  // Both bulk actions drive real drawers backed by the D1–D4 finance
  // async-job framework (PR #339): D3 send-statement (#231) and D4
  // adjust-balance (#232).
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [bulkStatementsTarget, setBulkStatementsTarget] = useState<StudentAccount[] | null>(null)
  const [bulkAdjustTarget, setBulkAdjustTarget] = useState<StudentAccount[] | null>(null)

  // ── ⑨ Selection Context Bar — retires the legacy floating pill. Accounts
  // have no disqualifying state today, so both actions apply to the full
  // selection; handlers still receive `applicableIds` and map them back to
  // rows for the existing D3/D4 drawers.
  const selectedAccounts = useMemo(() => {
    const ids = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]))
    return accountList.filter((a) => ids.has(a.id))
  }, [rowSelection, accountList])

  const selectionActions = useMemo<SelectionAction[]>(() => {
    // No `rowsFor` helper while both actions are gated behind
    // notifyComingSoon — restore it with the drawer wiring (D3/D4).
    const allIds = selectedAccounts.map((a) => a.id)
    return [
      {
        id: 'send-statement',
        label: t('studentAccount.actions.sendStatement'),
        icon: <Mail className="h-3.5 w-3.5" />,
        applicableIds: allIds,
        // D3 backend not built — see notifyComingSoon. Restore the
        // `setBulkStatementsTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('studentAccount.actions.sendStatement'),
            }),
          ),
      },
      {
        id: 'adjust-balance',
        label: t('studentAccount.actions.adjustBalance'),
        icon: <Pencil className="h-3.5 w-3.5" />,
        applicableIds: allIds,
        // D4 backend not built — see notifyComingSoon. Restore the
        // `setBulkAdjustTarget(<selected rows>)` call when it ships.
        onAction: () =>
          notifyComingSoon(
            t('asyncJobs.comingSoon.title'),
            t('asyncJobs.comingSoon.body', {
              feature: t('studentAccount.actions.adjustBalance'),
            }),
          ),
      },
    ]
  }, [selectedAccounts, t])

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('studentAccount.selectSchool')}
      </div>
    )
  }


  // ── StatBand metrics (calm; the numbers carry the signal) ────────────────
  const metrics: StatMetric[] = [
    {
      label: t('studentAccount.summary.totalStudents'),
      value: `${kpi.totalStudents}${countSuffix}`,
      iconSignature: 'students',
      state: 'normal',
      primary: true,
      sub: t('studentAccount.summary.accounts', { count: kpi.totalStudents }),
    },
    {
      label: t('studentAccount.summary.outstanding'),
      value: `${formatCompact(kpi.totalOutstanding)}${countSuffix}`,
      iconSignature: 'finance_receipt',
      state: 'normal',
      sub: t('studentAccount.summary.withBalanceCount', { count: kpi.overdueCount }),
    },
    {
      label: t('studentAccount.summary.fullyPaid'),
      value: `${kpi.fullyPaidCount}${countSuffix}`,
      iconSignature: 'finance',
      state: 'normal',
      sub: t('studentAccount.summary.noBalance'),
    },
    {
      label: t('studentAccount.summary.withBalance'),
      value: `${kpi.overdueCount}${countSuffix}`,
      iconSignature: 'atrisk',
      state: 'normal',
      sub: t('studentAccount.summary.withBalanceCount', { count: kpi.overdueCount }),
    },
  ]

  const singleAccount = selectedAccounts.length === 1 ? selectedAccounts[0] : null
  const selectionBar = (
    <SelectionContextBar
      selectedCount={selectedAccounts.length}
      totalCount={accountList.length}
      onClear={() => setRowSelection({})}
      onSelectAll={() =>
        setRowSelection(Object.fromEntries(accountList.map((a) => [a.id, true])))
      }
      actions={selectionActions}
      aria-label={t('headerZone.selection.aria')}
      labels={{
        selected: (count) => t('headerZone.selection.selected', { count }),
        selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
        clear: t('headerZone.selection.clear'),
      }}
      peek={
        singleAccount ? (
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
              {singleAccount.studentName ?? singleAccount.studentId}
            </div>
            <div
              className={`truncate text-2xs ${
                singleAccount.balance > 0
                  ? 'text-[rgb(var(--state-danger-fg))]'
                  : 'text-[rgb(var(--state-success-fg))]'
              }`}
            >
              {format(singleAccount.balance)}
            </div>
          </div>
        ) : undefined
      }
    />
  )

  return (
    <div className="p-6 space-y-5">
      {/* Screen-reader page heading (breadcrumb names the page visually) */}
      <h1 className="sr-only">{t('studentAccount.pageTitle')}</h1>

      {/* ---- StatBand — KPI summary ---- */}
      <StatBand metrics={metrics} ariaLabel={t('studentAccount.kpi.region')} />

      {/* Data Table */}
      <TanstackDataTable<StudentAccount>
        columns={columns}
        data={accountList}
        getRowId={(row) => row.id}
        isLoading={isLoading}
        isFetching={isFetching}
        serverPagination={serverPagination}
        tableId="finance.accounts"
        searchPlaceholder={t('studentAccount.searchPlaceholder')}
        enableSorting={true}
        enableRowSelection
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        enableExpanding={true}
        enableColumnVisibility
        pagination={{ pageSize: 20 }}
        pageSizes={[10, 20, 50]}
        defaultSort={[{ id: 'balance', desc: true }]}
        facets={[
          {
            columnId: 'balanceBucket',
            title: t('studentAccount.columns.balance'),
            options: BALANCE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.labelKey ? t(option.labelKey) : option.label ?? option.value,
            })),
          },
        ]}
        initialColumnVisibility={{ balanceBucket: false }}
        selectionBar={selectionBar}
        exportOptions={{ filename: 'student-accounts', formats: ['csv'] }}
        renderSubComponent={({ row }) => (
          <AccountDetail account={row.original} schoolId={schoolId} />
        )}
        emptyState={{
          icon: <Users className="w-10 h-10" />,
          title: t('studentAccount.empty.noAccounts'),
          description: t('studentAccount.empty.noAccountsDescription'),
        }}
        maxHeight="calc(100vh - 22rem)"
        className="min-h-96"
      />

      {/* Bulk Send Statements Drawer (#231 — D3) */}
      <BulkSendStatementsDrawer
        open={!!bulkStatementsTarget}
        accounts={bulkStatementsTarget ?? []}
        schoolId={schoolId ?? ''}
        onClose={() => setBulkStatementsTarget(null)}
        onComplete={() => setRowSelection({})}
      />

      {/* Bulk Adjust Balance Drawer (#232 — D4) */}
      <BulkAdjustBalanceDrawer
        open={!!bulkAdjustTarget}
        accounts={bulkAdjustTarget ?? []}
        schoolId={schoolId ?? ''}
        onClose={() => setBulkAdjustTarget(null)}
        onComplete={() => setRowSelection({})}
      />
    </div>
  )
}
