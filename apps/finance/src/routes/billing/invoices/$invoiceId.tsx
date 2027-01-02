/**
 * Admin Invoice Detail Page
 *
 * Route: /finance/invoices/:invoiceId (finance router basepath `/finance`).
 * Redesigned per the Finance detail-page prototypes: state-aware header
 * actions, joined summary band, line items + totals stack, payment history,
 * sidebar (details / student / activity timeline), and the Record Payment
 * drawer.
 */

import { useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { ErrorState, MobilePageFrame, Skeleton, useOnlineStatus } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { AlertTriangle, ArrowLeft, WifiOff, FileText } from 'lucide-react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { Payment } from '@edforge/types'
import { useAppStore } from '../../../stores/app.store'
import {
  useInvoice,
  useIssueInvoice,
  useCancelInvoice,
  useFinanceSwitches,
  useAdjustInvoiceCharge,
  useApplyCreditNote,
  useInvoicePayments,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { VoidSheet } from '../../../components/billing/invoice-page/VoidSheet'
import { RemindSheet } from '../../../components/billing/invoice-page/RemindSheet'
import {
  AdjustChargeDialog,
  InvoiceDetailAside,
  InvoiceDetailHeader,
  InvoiceBroughtForwardCard,
  InvoiceLineItemsCard,
  InvoiceProvenanceCard,
  InvoicePaymentsCard,
  InvoiceStateBanner,
  InvoiceSummaryBand,
  RecordPaymentDrawer,
  paymentsHeldOn,
} from '../../../components/billing/invoice-detail'
import { InvoiceRecord } from '../../../components/billing/invoice-page/InvoiceRecord'
import { useVoidRequest } from '../../../components/billing/invoice-page/useVoidRequest'
import { IssueConfirm } from '../../../components/billing/invoice-detail/IssueConfirm'
import { isPayable } from '../../../components/billing/invoice-detail/invoice-detail-utils'
import { AuditTrailCard } from '../../../components/billing/audit/AuditTrailCard'
import type { ActionsMenuItem } from '../../../components/shared'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { GeneratedBanner } from '../../../components/billing/generate-invoice'
import { AgreementCoversDraftDialog } from '../../../components/billing/AgreementCoversDraftDialog'
import { parseAgreementCoversDraft, type AgreementCoversDraftError } from '../../../lib/agreement-errors'
import { isTransientError, readApiError } from '@edforge/api-client'
import { cancelRefusal, financeErrorMessage } from '../../../lib/finance-error-messages'
import type { CancelInvoiceDialogProps } from '../../../components/billing/invoice-detail/CancelInvoiceDialog'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { useChargeAdjustmentsEnabled } from '../../../lib/charge-adjustments'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import { ApplyCreditNoteDialog } from '../../../components/billing/credit-notes/ApplyCreditNoteDialog'
import { schoolDateOptions } from '../../../utils/format-date'
import { useSchoolToday } from '../../../hooks/useSchoolToday'

export default function InvoiceDetailPage() {
  const navigate = useNavigate()
  const { invoiceId } = useParams({ strict: false }) as { invoiceId: string }
  const { generated } = useSearch({ strict: false }) as { generated?: 'issued' | 'draft' }
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format, formatWhole } = useCurrency(settings)
  const { t, i18n } = useTranslation('payments')
  const today = useSchoolToday()
  const online = useOnlineStatus()

  const {
    data: invoice,
    isLoading,
    isPending,
    fetchStatus,
    error,
    refetch,
    dataUpdatedAt: readAt,
  } = useInvoice(schoolId ?? '', invoiceId)
  const { data: payments, isError: paymentsFailed, refetch: refetchPayments } = useInvoicePayments(schoolId ?? '', invoiceId)
  const issueMutation = useIssueInvoice(schoolId ?? '')
  const cancelMutation = useCancelInvoice(schoolId ?? '')
  const adjustMutation = useAdjustInvoiceCharge(schoolId ?? '')
  const adjustmentsOn = useChargeAdjustmentsEnabled()
  const approver = useIsConcessionApprover(schoolId)
  const canManage = usePermission('manage', 'billing', schoolId ?? undefined)
  const applyCredit = useApplyCreditNote(schoolId ?? '')

  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [voidFailed, setVoidFailed] = useState<CancelInvoiceDialogProps['failed']>(undefined)
  const [reminding, setReminding] = useState(false)
  const [confirmingIssue, setConfirmingIssue] = useState(false)
  const [coversDraft, setCoversDraft] = useState<AgreementCoversDraftError | null>(null)
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false)
  const can = useCanMoney(schoolId)
  const mayRemind = can('remind-from-accounts')
  const switches = useFinanceSwitches(mayRemind ? (schoolId ?? '') : '', { canRead: mayRemind })
  const reminderOn = mayRemind && !!switches.data?.finRemindSend
  const voidRequest = useVoidRequest(schoolId ?? undefined, invoiceId)
  const takePayment = can('take-payment') ? () => setRecordPaymentOpen(true) : undefined
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  // Not on the drawn record: opened from More.
  const [shown, setShown] = useState({ provenance: false, audit: false })
  // Per invoice on this page until a success, so a reopened dialog replays.
  const adjustKeyRef = useRef<{ signature: string; key: string } | null>(null)

  const handleIssue = async (overrideReason?: string) => {
    try {
      await issueMutation.mutateAsync(
        overrideReason ? { invoiceId, overrideAgreement: true, overrideReason } : invoiceId,
      )
      setCoversDraft(null)
      toast.success(t(overrideReason ? 'agreement.issueAnywaySuccess' : 'invoices.issueSuccess'))
    } catch (err) {
      const covers = !overrideReason ? parseAgreementCoversDraft(err) : null
      if (covers) {
        setCoversDraft(covers)
        return
      }
      showErrorToast(financeErrorMessage(err, t) ?? t('invoices.issueFailed'), err)
      if (extractApiErrorCode(err) === 'AGREEMENT_ALREADY_PRICED') setCoversDraft(null)
    }
  }

  const closeCancel = () => {
    setVoidFailed(undefined)
    setShowCancelDialog(false)
  }

  const handleConfirmCancel = async (reason: string) => {
    setVoidFailed(undefined)
    try {
      if (voidRequest.asks) await voidRequest.ask.mutateAsync({ kind: 'invoice_void', invoiceId, reason })
      else await cancelMutation.mutateAsync({ invoiceId, reason })
      toast.success(voidRequest.asks ? t('invoicePage.voidSent', { name: voidRequest.principal || t('receiptPage.thePrincipal') }) : t('invoices.cancelSuccess'))
      closeCancel()
    } catch (err) {
      // A payment landed while the sheet was open: close it and read the bill again.
      if (extractApiErrorCode(err) === 'INVOICE_HAS_PAYMENTS') {
        showErrorToast(financeErrorMessage(err, t) ?? t('invoices.cancelFailed'), err)
        closeCancel()
        void refetch()
        void refetchPayments()
        return
      }
      // No answer, or the server broke part way: it may have been saved, so read the bill and don't say it wasn't.
      if (isTransientError(err)) {
        void refetch()
        setVoidFailed({ unsure: true })
        return
      }
      const { status } = readApiError(err)
      setVoidFailed({ why: extractApiErrorCode(err) || [403, 404, 409].includes(status ?? 0) ? cancelRefusal(err, t) : '' })
    }
  }

  /* Offline, a first read waits rather than fails: say it could not load. */
  if (isLoading || (isPending && fetchStatus !== 'paused')) {
    return <InvoiceDetailSkeleton />
  }

  if (error || !invoice) {
    // Status-differentiated error (same house pattern as the receipt page):
    // 403 — caller lacks billing:view on this school; 404 — invoice id
    // unknown on this school; else — generic failure. Retry refetches in
    // place; the UuidBadge gives operators a support-ready entity id.
    const status = (error as { response?: { status?: number } } | undefined)?.response?.status
    const messageKey =
      status === 403
        ? 'invoiceDetail.error.forbidden'
        : status === 404
          ? 'invoiceDetail.error.notFound'
          : 'error.failedToLoad'
    return (
      <div className="py-16 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-[rgb(var(--state-danger-fg))]" />
        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">{t(messageKey)}</p>
        <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
          <UuidBadge value={invoiceId} />
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ to: '/invoices' })}
            className="rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-2 text-sm font-medium text-[rgb(var(--text-primary))] transition-colors hover:bg-[rgb(var(--background-tertiary))]"
          >
            {t('invoiceDetail.backToInvoices')}
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg bg-[rgb(var(--tint))] px-4 py-2 text-sm font-medium text-[rgb(var(--on-tint))] transition-colors hover:bg-[rgb(var(--tint-hover))]"
          >
            {t('actions.retry')}
          </button>
        </div>
      </div>
    )
  }

  const paymentsList: Payment[] = Array.isArray(payments)
    ? payments
    : ((payments as { items?: Payment[] } | undefined)?.items ?? [])

  const recorded = invoice.status !== 'draft' && invoice.status !== 'written_off'
  const payable = isPayable(invoice.status)
  // Reminds the family of everything this student owes; offered only where the school sends reminders.
  // The server reminds only about what is due or late.
  const remind = reminderOn && (invoice.amountDue ?? 0) > 0 && (invoice.dueDate?.slice(0, 10) ?? today) <= today ? () => setReminding(true) : undefined
  const jobs: ActionsMenuItem[] = []
  const offline = !online
  if (payable && adjustmentsOn && (invoice.amountDue ?? 0) > 0) {
    if (approver) jobs.push({ label: t('invoiceDetail.actions.adjustCharge'), disabled: offline, onClick: () => setAdjustOpen(true) })
    if (canManage) jobs.push({ label: t('invoiceDetail.actions.applyCreditNote'), disabled: offline, onClick: () => setApplyOpen(true) })
  }
  if (payable && (can('void-invoice') || voidRequest.principals) && !voidRequest.checking && !voidRequest.waiting)
    jobs.push({ label: voidRequest.asks ? t('invoicePage.askVoid') : t('invoices.cancelInvoice'), danger: true, voids: true, disabled: offline || voidRequest.unchecked, onClick: () => setShowCancelDialog(true) })

  // How the bill came to be is read by whoever acts on money; a voided bill has no menu.
  if (recorded && invoice.status !== 'cancelled' && (can('take-payment-from-family-record') || can('void-invoice') || voidRequest.principals)) {
    jobs.push(
      { label: t('invoicePage.provenance'), onClick: () => setShown((s) => ({ ...s, provenance: !s.provenance })) },
      { label: t('invoicePage.auditTrail'), onClick: () => setShown((s) => ({ ...s, audit: !s.audit })) },
    )
  }

  const page = (
    <>
        {/* No back link: the frame's back row on a phone, the shell's breadcrumb from 768 px (S7-07). */}
        {generated && (
          <GeneratedBanner
            generated={generated}
            onDismiss={() =>
              void navigate({ to: '/invoices/$invoiceId', params: { invoiceId }, search: {}, replace: true })
            }
          />
        )}

        {recorded ? (
          <InvoiceRecord
            schoolId={schoolId ?? ''}
            invoice={invoice}
            payments={paymentsList}
            readAt={readAt}
            voidRequest={voidRequest}
            onRetryPayments={paymentsFailed ? () => void refetchPayments() : undefined}
            settings={settings}
            onTake={can('take-payment-from-family-record') ? () => setRecordPaymentOpen(true) : undefined}
            onRemind={remind}
            jobs={jobs}
          >
            {voidRequest.unchecked && <ErrorState size="inline" title={t('loadFailed.voidRequests')} onRetry={voidRequest.recheck} />}
            <InvoiceBroughtForwardCard invoice={invoice} settings={settings} format={format} />
            {shown.provenance && <InvoiceProvenanceCard schoolId={schoolId ?? ''} invoice={invoice} format={format} />}
            {shown.audit && schoolId && (
              <AuditTrailCard
                schoolId={schoolId}
                entityType="INVOICE"
                entityId={invoice.id}
                settings={settings}
                format={format}
                knownStudents={invoice.studentId && invoice.studentName ? { [invoice.studentId]: invoice.studentName } : undefined}
              />
            )}
            {invoice.notes && <p className="m-0 text-sm text-text-secondary">{invoice.notes}</p>}
          </InvoiceRecord>
        ) : (
          <>
        {/* The shell draws no trail on an invoice, so this page carries its own way back on a computer. */}
        <button type="button" onClick={() => void navigate({ to: '/invoices' })} className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--tint))] phone:hidden">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {t('invoiceDetail.backToInvoices')}
        </button>

        <InvoiceStateBanner invoice={invoice} settings={settings} />

        {offline && (
          <p role="status" className="flex items-start gap-2 text-sm text-text-secondary">
            <WifiOff aria-hidden="true" className="mt-0.5 h-4 w-4 flex-none" />
            <span>
              <b>{t('invoicePage.offline')}</b> {t('invoicePage.offlineDetail')}
            </span>
          </p>
        )}

        <InvoiceDetailHeader
          invoice={invoice}
          schoolId={schoolId ?? ''}
          onIssue={can('bill-students') ? () => setConfirmingIssue(true) : undefined}
          issuePending={issueMutation.isPending}
          offline={offline}
          onCancel={can(invoice.status === 'draft' ? 'bill-students' : 'void-invoice') ? () => setShowCancelDialog(true) : undefined}
          onAdjustCharge={
            adjustmentsOn && approver && (invoice.amountDue ?? 0) > 0 ? () => setAdjustOpen(true) : undefined
          }
          onApplyCreditNote={
            adjustmentsOn && canManage && (invoice.amountDue ?? 0) > 0 ? () => setApplyOpen(true) : undefined
          }
          onRecordPayment={takePayment}
        />

        <InvoiceSummaryBand
          invoice={invoice}
          payments={paymentsList}
          settings={settings}
          format={format}
        />

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            <InvoiceLineItemsCard invoice={invoice} format={format} />
            <InvoiceBroughtForwardCard invoice={invoice} settings={settings} format={format} />
            <InvoiceProvenanceCard schoolId={schoolId ?? ''} invoice={invoice} format={format} />
            {paymentsFailed && payments === undefined ? (
              <ErrorState size="inline" title={t('loadFailed.payments')} onRetry={() => void refetchPayments()} />
            ) : (
              <InvoicePaymentsCard
                invoice={invoice}
                payments={paymentsList}
                onRecordPayment={offline ? undefined : takePayment}
                settings={settings}
                format={format}
              />
            )}
            {voidRequest.unchecked && <ErrorState size="inline" title={t('loadFailed.voidRequests')} onRetry={voidRequest.recheck} />}
            {invoice.notes && (
              <section className="flex items-start gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">
                <FileText className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />
                <span>{invoice.notes}</span>
              </section>
            )}
          </div>
          <InvoiceDetailAside
            schoolId={schoolId ?? undefined}
            invoice={invoice}
            payments={paymentsList}
            settings={settings}
            format={format}
          />
        </div>
          </>
        )}

        {/* Cancel Invoice Dialog */}
        <AnimatePresence>
          {showCancelDialog && (
            <VoidSheet
              schoolId={schoolId ?? ''}
              studentId={invoice.studentId}
              // eslint-disable-next-line edforge/no-id-slice-in-jsx -- dialog prop needs a plain string label; rare no-number fallback, not a rendered UUID
              invoiceNumber={invoice.invoiceNumber || `Invoice ${invoice.id.slice(0, 8)}`}
              invoiceId={invoice.id}
              amountPaid={invoice.amountPaid ?? 0}
              heldPayments={paymentsHeldOn(paymentsList, invoice.id)}
              heldPaymentsLoading={payments === undefined}
              format={format}
              draft={invoice.status === 'draft'}
              student={invoice.studentName}
              amount={Number.isInteger(invoice.amountDue ?? 0) ? formatWhole(invoice.amountDue ?? 0) : format(invoice.amountDue ?? 0)}
              failed={voidFailed}
              isPending={cancelMutation.isPending || voidRequest.ask.isPending}
              asks={voidRequest.asks ? { approver: voidRequest.principal || t('receiptPage.thePrincipal') } : undefined}
              approverOnly={!voidRequest.asks && invoice.status === 'overdue' && !approver}
              onConfirm={handleConfirmCancel}
              onClose={closeCancel}
            />
          )}
        </AnimatePresence>

        {reminding && (
          <RemindSheet schoolId={schoolId ?? ''} studentId={invoice.studentId} student={invoice.studentName} online={online} onClose={() => setReminding(false)} />
        )}

        <IssueConfirm
          invoice={confirmingIssue ? invoice : null}
          format={format}
          busy={issueMutation.isPending}
          onConfirm={() => void handleIssue().finally(() => setConfirmingIssue(false))}
          onCancel={() => setConfirmingIssue(false)}
        />

        <AnimatePresence>
          {coversDraft && schoolId && (
            <AgreementCoversDraftDialog
              schoolId={schoolId}
              agreementId={coversDraft.agreementId}
              onIssueAnyway={(reason) => handleIssue(reason)}
              isIssuing={issueMutation.isPending}
              onClose={() => setCoversDraft(null)}
            />
          )}
        </AnimatePresence>

        {/* Adjust charge (FIN-5.9) */}
        <AnimatePresence>
          {adjustOpen && (
            <AdjustChargeDialog
              invoice={invoice}
              format={format}
              isPending={adjustMutation.isPending}
              keyRef={adjustKeyRef}
              onConfirm={async (data) => {
                await adjustMutation.mutateAsync({ invoiceId: invoice.id, data })
                adjustKeyRef.current = null
                toast.success(t('adjustCharge.success', { amount: format(data.amount) }))
                setAdjustOpen(false)
              }}
              onClose={() => setAdjustOpen(false)}
            />
          )}
        </AnimatePresence>

        {applyOpen && schoolId && (
          <ApplyCreditNoteDialog
            schoolId={schoolId}
            target={{ from: 'invoice', invoice }}
            today={today}
            dates={schoolDateOptions(settings, i18n.language)}
            money={format}
            isPending={applyCredit.isPending}
            onConfirm={async (request) => {
              await applyCredit.mutateAsync(request)
              toast.success(t('creditNotes.apply.success', { amount: format(request.amount), invoice: invoice.invoiceNumber }))
              setApplyOpen(false)
            }}
            onClose={() => setApplyOpen(false)}
          />
        )}

        {/* Record Payment drawer */}
        {schoolId && (
          <RecordPaymentDrawer
            open={recordPaymentOpen && !!takePayment}
            onClose={() => setRecordPaymentOpen(false)}
            invoice={invoice}
            schoolId={schoolId}
          />
        )}

        {/* Print-friendly styles */}
        <style>{`
          @media print {
            nav, header, aside,
            [data-sidebar], [data-topbar], [data-shell-header] {
              display: none !important;
            }
            .print\\:hidden {
              display: none !important;
            }
            body {
              background: white !important;
              color: black !important;
              font-size: 12pt;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            * {
              box-shadow: none !important;
            }
            main, [data-content], .p-6 {
              padding: 0 !important;
              margin: 0 !important;
              max-width: 100% !important;
            }
            table {
              border-collapse: collapse;
            }
            th, td {
              border: 1px solid #d1d5db !important;
              padding: 6px 10px !important;
            }
            h1, h2, h3, p, span, td, th {
              color: black !important;
            }
            .rounded-full {
              border: 1px solid #9ca3af !important;
            }
            @page {
              margin: 1.5cm;
            }
          }
        `}</style>
    </>
  )
  // The record page stands on the frame's own margins; the draft and written-off page keeps its own.
  if (recorded) return page
  return (
    <MobilePageFrame
      title={invoice.invoiceNumber || t('invoiceDetail.backToInvoices')}
      titleDisplay="hidden"
      back={{ label: t('invoices.title'), onPress: () => void navigate({ to: '/invoices' }) }}
    >
      <div className="mx-auto max-w-7xl space-y-4 p-6 phone:p-4">{page}</div>
    </MobilePageFrame>
  )
}

function InvoiceDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-4 w-28" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-10 w-72" />
      </div>
      <Skeleton className="h-28 w-full" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    </div>
  )
}
