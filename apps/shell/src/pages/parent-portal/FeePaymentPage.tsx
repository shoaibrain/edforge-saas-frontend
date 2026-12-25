/**
 * FeePaymentPage (v2)
 *
 * Parent-facing page for viewing a child's invoices.
 *
 *   view === 'list'   → stat strip, year progress, invoice ledger with
 *                       filter tabs, payment history, category breakdown
 *   view === 'detail' → InvoiceDetail
 *
 * There is no online Pay action: online payments are off in V1 (FIN-9.8),
 * and the Parent role holds `billing:view` only (FIN-1.9). InvoiceDetail
 * tells the family to pay at the school office.
 *
 * ABAC: the route is gated by `parent-portal:fees` view; the invoice reads
 * need the backend's `billing:view`, which the Parent role holds.
 */

import { useRef, useState } from 'react'
import type { Invoice } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useTranslation } from '@edforge/i18n'
import { CreditCard, ShieldX } from 'lucide-react'
import { WidgetErrorBoundaryV2, ContentSection, ErrorState } from '@edforge/ui'
import { useSettings } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'
import { useParentPortal } from './ParentPortalLayout'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { SiblingBills } from './SiblingBills'

import { InvoiceDetail } from '../../components/payments/InvoiceDetail'

// New v2 section components
import { FeeStatStrip } from './sections/FeeStatStrip'
import { YearProgressTrack } from './sections/YearProgressTrack'
import { InvoiceLedger, type TabKey } from './sections/InvoiceLedger'
import { PaymentHistory, type PaymentHistoryEntry } from './sections/PaymentHistory'
import { CategoryBreakdown } from './sections/CategoryBreakdown'

type PageView = 'list' | 'detail'

const focusOnce = (el: HTMLDivElement | null) => el?.focus()

// ============================================================================
// COMPONENT
// ============================================================================

export default function FeePaymentPage() {
  const { t } = useTranslation('payments')
  const settings = useSettings()
  const { format } = useCurrency(settings, { bareWhenUnknown: true })
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { activeChild, children = [] } = useParentPortal()

  const [view, setView] = useState<PageView>('list')
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null)

  const [ledgerTab, setLedgerTab] = useState<TabKey>('all')
  const openedId = useRef<string | undefined>(undefined)

  // ---- Data hooks ----
  // Single query for all invoices — drains all pages before totals are shown
  const {
    data: allInvoiceData,
    isLoading: allInvoicesLoading,
    error: invoicesError,
    refetch: refetchInvoices,
  } = useAllStudentInvoices(schoolId ?? '', activeChild?.studentId)

  const allInvoices: Invoice[] = Array.isArray(allInvoiceData)
    ? allInvoiceData
    : (allInvoiceData?.items ?? [])

  const handleSelectInvoice = (invoice: Invoice) => {
    openedId.current = invoice.id
    setSelectedInvoice(invoice)
    setView('detail')
  }

  const handleBackToList = () => {
    setSelectedInvoice(null)
    setView('list')
  }

  // ---- Payment history entries from ledger data ----
  // TODO: derive payment history via useStudentAccounts → useStudentLedger
  // lookup when billing account resolution is available. The ledger endpoint
  // expects a billing accountId (not studentId), so we need to first resolve
  // the student's billing account before fetching the transaction ledger.
  const paymentEntries: PaymentHistoryEntry[] = []

  // ---- Guard: no school ----
  if (!schoolId) {
    return (
      <div className="text-center py-16">
        <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-40 text-[rgb(var(--text-tertiary))]" />
        <p className="text-sm text-[rgb(var(--text-tertiary))]">
          Select a school to view fee payments.
        </p>
      </div>
    )
  }

  // ---- Guard: no active child ----
  if (!activeChild) return <NoActiveChild />

  // ---- Guard: 403 Forbidden ----
  if (invoicesError && (invoicesError as any)?.response?.status === 403) {
    return (
      <div className="text-center py-16">
        <ShieldX className="w-10 h-10 mx-auto mb-3 text-[rgb(var(--state-warning-fg))]" />
        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
          You don't have permission to view billing information.
        </p>
        <p className="text-xs mt-1 text-[rgb(var(--text-tertiary))]">
          Please contact your school administrator if you believe this is an error.
        </p>
      </div>
    )
  }

  // ---- Guard: the bills never arrived (failed, or offline) ----
  // Totals over nothing would tell a family that owes money it owes none. Bills already read stay on screen.
  if (invoicesError && allInvoices.length === 0) return <ErrorState onRetry={() => void refetchInvoices()} />

  if (view === 'detail' && selectedInvoice) {
    // The row that was pressed is gone; without this the keyboard starts again at the top of the app.
    return (
      <div ref={focusOnce} tabIndex={-1} className="max-w-2xl mx-auto px-4 py-6 outline-none">
        <InvoiceDetail invoice={selectedInvoice} onBack={handleBackToList} />
      </div>
    )
  }

  return (
    <div className="px-7 py-8 space-y-10 max-w-5xl mx-auto">
      <SiblingBills schoolId={schoolId} studentIds={children.map((c) => c.studentId).filter((id) => id !== activeChild.studentId)} />

      <ContentSection
        heading={t('title')}
        subheading={`${activeChild.firstName} — ${t('description')}`}
        staggerIndex={0}
      />

      {/* Stat strip */}
      <WidgetErrorBoundaryV2>
        <FeeStatStrip
          invoices={allInvoices}
          loading={allInvoicesLoading}
          formatCurrency={format}
        />
      </WidgetErrorBoundaryV2>

      {/* Year progress track */}
      <WidgetErrorBoundaryV2>
        <YearProgressTrack
          invoices={allInvoices}
          loading={allInvoicesLoading}
          formatCurrency={format}
          staggerIndex={2}
        />
      </WidgetErrorBoundaryV2>

      {/* Invoice ledger with filter tabs */}
      <WidgetErrorBoundaryV2>
        <InvoiceLedger
          invoices={allInvoices}
          loading={allInvoicesLoading}
          formatCurrency={format}
          onSelectInvoice={handleSelectInvoice}
          initialTab={ledgerTab}
          onTabChange={setLedgerTab}
          focusInvoiceId={openedId.current}
          staggerIndex={3}
        />
      </WidgetErrorBoundaryV2>

      {/* Payment history + Category breakdown split */}
      <div className={`grid grid-cols-1 gap-8 ${paymentEntries.length > 0 ? 'lg:grid-cols-2' : ''}`}>
        {/* Hidden until it reads the ledger (TODO above): an always-empty
            history told parents "no payments" even after they had paid. */}
        {paymentEntries.length > 0 && (
          <WidgetErrorBoundaryV2>
            <PaymentHistory
              payments={paymentEntries}
              loading={false}
              formatCurrency={format}
              staggerIndex={4}
            />
          </WidgetErrorBoundaryV2>
        )}

        <WidgetErrorBoundaryV2>
          <CategoryBreakdown
            invoices={allInvoices}
            loading={allInvoicesLoading}
            formatCurrency={format}
            staggerIndex={5}
          />
        </WidgetErrorBoundaryV2>
      </div>
    </div>
  )
}
