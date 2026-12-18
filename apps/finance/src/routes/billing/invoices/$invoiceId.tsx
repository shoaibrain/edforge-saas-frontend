/**
 * Invoice page (review screen "An invoice").
 *
 * Route: /finance/invoices/:invoiceId (finance router basepath `/finance`;
 * shell `/finance/$` loads the finance module, whose `invoiceDetailRoute`
 * renders this page).
 *
 * What is left to pay at hero size, the student and the guardian who pays,
 * everything that happened to the bill, and the invoice as the guardian
 * received it at A4 proportions beside them. On a phone the paper sits below,
 * the bottom pill carries Remind and Take, and More is the bar's circle.
 * Void (Cancel invoice), Adjust charge and Apply a credit note keep their
 * roles and dialogs; Take opens the Record Payment drawer.
 */

import { useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { BarActionButtons, Button, GroupedList, ListRow, MobilePageFrame, Sheet, Skeleton, StickySaveBar, useIsPhone, useOnlineStatus, usePageActions } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { AlertTriangle, MoreHorizontal, Send, Wallet } from 'lucide-react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { Payment } from '@edforge/types'
import { useAppStore } from '../../../stores/app.store'
import {
  useInvoice,
  useIssueInvoice,
  useCancelInvoice,
  useAdjustInvoiceCharge,
  useApplyCreditNote,
  useDownloadInvoicePdf,
  useInvoicePayments,
  useStudentAccounts,
} from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { backendPending } from '../../../lib/backend-pending'
import {
  CancelInvoiceDialog,
  AdjustChargeDialog,
  InvoiceDetailHeader,
  InvoiceHappened,
  InvoicePeople,
  InvoiceStateBanner,
  RecordPaymentDrawer,
  invoiceMenuItems,
  paymentsHeldOn,
} from '../../../components/billing/invoice-detail'
import { isPayable } from '../../../components/billing/invoice-detail/invoice-detail-utils'
import { InvoiceHero, InvoicePaper } from '../../../components/billing/records/InvoiceRecord'
import { RecordHeading } from '../../../components/billing/records'
import { GeneratedBanner } from '../../../components/billing/generate-invoice'
import { AgreementCoversDraftDialog } from '../../../components/billing/AgreementCoversDraftDialog'
import { parseAgreementCoversDraft, type AgreementCoversDraftError } from '../../../lib/agreement-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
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

  const {
    data: invoice,
    isLoading,
    isPending,
    error,
    refetch,
  } = useInvoice(schoolId ?? '', invoiceId)
  const { data: payments, error: paymentsError } = useInvoicePayments(schoolId ?? '', invoiceId)
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const downloadInvoice = useDownloadInvoicePdf()
  // The student's account: grade, what the account owes, the guardian who pays.
  const accounts = useStudentAccounts(invoice ? schoolId ?? '' : '', { studentId: invoice?.studentId })
  const issueMutation = useIssueInvoice(schoolId ?? '')
  const cancelMutation = useCancelInvoice(schoolId ?? '')
  const adjustMutation = useAdjustInvoiceCharge(schoolId ?? '')
  const adjustmentsOn = useChargeAdjustmentsEnabled()
  const approver = useIsConcessionApprover(schoolId)
  const canManage = usePermission('manage', 'billing', schoolId ?? undefined)
  const applyCredit = useApplyCreditNote(schoolId ?? '')

  const [showCancelDialog, setShowCancelDialog] = useState(false)
  const [coversDraft, setCoversDraft] = useState<AgreementCoversDraftError | null>(null)
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false)
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [applyOpen, setApplyOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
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

  const handleConfirmCancel = async (reason: string) => {
    try {
      await cancelMutation.mutateAsync({ invoiceId, reason })
      toast.success(t('invoices.cancelSuccess'))
      setShowCancelDialog(false)
    } catch (err) {
      // The payments card on this page lists what the invoice holds.
      showErrorToast(financeErrorMessage(err, t) ?? t('invoices.cancelFailed'), err)
      if (extractApiErrorCode(err) === 'INVOICE_HAS_PAYMENTS') setShowCancelDialog(false)
    }
  }

  const left = invoice && invoice.status !== 'cancelled' ? Math.max(0, invoice.amountDue ?? 0) : 0
  const payable = !!invoice && isPayable(invoice.status) && left > 0
  const takeLabel = t('invoiceDetail.actions.take', { amount: formatWhole(left) })
  const sendReminder = () =>
    backendPending(t('invoices.sendReminder'), ['POST send to guardians · invoice, receipt, statement (B10)'], { everyClick: true })
  const print = () =>
    invoice && schoolId && downloadInvoice.mutate({ schoolId, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber })
  // A phone's pushed bar is the frame's own: More rides in its trailing slot, not the shell's bar.
  const inBar = usePageActions(
    !invoice || isPhone
      ? null
      : payable
          ? [
              { label: t('invoiceDetail.actions.sendReminder'), icon: Send, onPress: sendReminder },
              { label: takeLabel, icon: Wallet, kind: 'filled', onPress: () => setRecordPaymentOpen(true) },
            ]
          : null,
  )

  if (isLoading || isPending) {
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
  const account = accounts.data?.find((a) => a.studentId === invoice.studentId) ?? null
  const facts = account
    ? { gradeLevel: account.gradeLevel, balance: account.balance, payer: account.payerContact ?? null }
    : null
  const menuItems = invoiceMenuItems(
    invoice,
    {
      onCancel: () => setShowCancelDialog(true),
      onAdjustCharge: adjustmentsOn && approver && (invoice.amountDue ?? 0) > 0 ? () => setAdjustOpen(true) : undefined,
      onApplyCreditNote: adjustmentsOn && canManage && (invoice.amountDue ?? 0) > 0 ? () => setApplyOpen(true) : undefined,
    },
    t,
  )
  const notice = (tone: 'neutral' | 'danger', lead: string, body: string) => (
    <p
      role="status"
      className={
        tone === 'danger'
          ? 'm-0 mt-3 rounded-xl bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]'
          : 'm-0 mt-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]'
      }
    >
      <b className={tone === 'danger' ? undefined : 'text-[rgb(var(--text-primary))]'}>{lead}</b> {body}
    </p>
  )

  const main = (
    <div className="flex min-w-0 flex-col">
      {generated && (
        <GeneratedBanner
          generated={generated}
          onDismiss={() =>
            void navigate({ to: '/invoices/$invoiceId', params: { invoiceId }, search: {}, replace: true })
          }
        />
      )}
      {invoice.status === 'draft' && <InvoiceStateBanner invoice={invoice} settings={settings} />}
      <InvoiceHero invoice={invoice} money={formatWhole} code={isPhone ? invoice.invoiceNumber : undefined} />
      {paymentsError && notice('danger', t('invoiceDetail.notice.paymentsFailedLead'), t('invoiceDetail.notice.paymentsFailed'))}
      {!online && notice('neutral', t('invoiceDetail.notice.offlineLead'), t('invoiceDetail.notice.offline'))}
      <InvoicePeople invoice={invoice} account={facts} money={formatWhole} />
      <RecordHeading>{t('invoiceDetail.happened.title')}</RecordHeading>
      <InvoiceHappened invoice={invoice} payments={paymentsList} money={formatWhole} />
      {isPhone && menuItems.length > 0 && (
        <GroupedList className="mt-4">
          {menuItems.map((item) => (
            <ListRow key={item.label} title={item.label} destructive={item.danger} onPress={item.onClick} accessory="none" />
          ))}
        </GroupedList>
      )}
      {invoice.notes && <p className="m-0 mt-4 text-sm leading-relaxed text-[rgb(var(--text-secondary))]">{invoice.notes}</p>}
    </div>
  )
  const paper = (
    <InvoicePaper
      invoice={invoice}
      payments={paymentsList}
      money={formatWhole}
      billedTo={{ payer: facts?.payer?.name, grade: facts?.gradeLevel }}
      caption={!isPhone}
    />
  )

  const page = isPhone ? (
    <MobilePageFrame
      title={invoice.invoiceNumber || t('invoiceDetail.invoice')}
      titleDisplay="content"
      back={{ label: t('invoices.title'), onPress: () => void navigate({ to: '/invoices' }) }}
      trailing={
        <BarActionButtons
          variant="phone"
          actions={[{ label: t('invoiceDetail.actions.moreActions'), icon: MoreHorizontal, kind: 'circle', onPress: () => setMoreOpen(true) }]}
        />
      }
      bottomBar={
        invoice.status === 'draft' ? (
          <StickySaveBar primary={{ label: t('invoiceDetail.actions.issueInvoice'), busy: issueMutation.isPending, disabled: issueMutation.isPending, onPress: () => void handleIssue() }} />
        ) : payable ? (
          <StickySaveBar
            leading={
              <Button variant="ghost" size="lg" onClick={sendReminder} className="flex-none px-3 text-[rgb(var(--text-primary))]">
                <Send className="h-5 w-5" aria-hidden="true" />
                {t('invoiceDetail.actions.remind')}
              </Button>
            }
            primary={{ label: takeLabel, onPress: () => setRecordPaymentOpen(true) }}
          />
        ) : (
          // No Share: sending an invoice to the guardian is B10 (not in the API yet).
          <StickySaveBar primary={{ label: t('invoiceDetail.actions.print'), tone: 'secondary', busy: downloadInvoice.isPending, onPress: print }} />
        )
      }
    >
      {main}
      <RecordHeading>{t('invoiceDetail.record.theInvoice')}</RecordHeading>
      {paper}
    </MobilePageFrame>
  ) : (
    <div className="mx-auto max-w-6xl px-6 pb-10 pt-4">
      {/* No back link: the shell's breadcrumb carries it from 768 px (S7-07). */}
      <InvoiceDetailHeader
        invoice={invoice}
        schoolId={schoolId ?? ''}
        onIssue={() => handleIssue()}
        issuePending={issueMutation.isPending}
        onCancel={() => setShowCancelDialog(true)}
        onAdjustCharge={adjustmentsOn && approver && (invoice.amountDue ?? 0) > 0 ? () => setAdjustOpen(true) : undefined}
        onApplyCreditNote={adjustmentsOn && canManage && (invoice.amountDue ?? 0) > 0 ? () => setApplyOpen(true) : undefined}
        onRecordPayment={() => setRecordPaymentOpen(true)}
        onSendReminder={sendReminder}
        takeLabel={takeLabel}
        inBar={inBar}
      />
      <div className="grid items-start gap-7 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        {main}
        <div className="md:sticky md:top-16">{paper}</div>
      </div>
    </div>
  )

  return (
    <>
      {page}
      <div>
        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={invoice.invoiceNumber || t('invoiceDetail.invoice')}>
          <GroupedList>
            <ListRow
              title={t('invoiceDetail.actions.print')}
              onPress={() => {
                setMoreOpen(false)
                print()
              }}
              accessory="none"
            />
            {menuItems.map((item) => (
              <ListRow
                key={item.label}
                title={item.label}
                destructive={item.danger}
                onPress={() => {
                  setMoreOpen(false)
                  item.onClick()
                }}
                accessory="none"
              />
            ))}
          </GroupedList>
        </Sheet>

        {/* Cancel Invoice Dialog */}
        <AnimatePresence>
          {showCancelDialog && (
            <CancelInvoiceDialog
              // eslint-disable-next-line edforge/no-id-slice-in-jsx -- dialog prop needs a plain string label; rare no-number fallback, not a rendered UUID
              invoiceNumber={invoice.invoiceNumber || `Invoice ${invoice.id.slice(0, 8)}`}
              invoiceId={invoice.id}
              amountPaid={invoice.amountPaid ?? 0}
              heldPayments={paymentsHeldOn(paymentsList, invoice.id)}
              heldPaymentsLoading={payments === undefined}
              format={format}
              isPending={cancelMutation.isPending}
              approverOnly={invoice.status === 'overdue' && !approver}
              onConfirm={handleConfirmCancel}
              onClose={() => setShowCancelDialog(false)}
            />
          )}
        </AnimatePresence>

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
            open={recordPaymentOpen}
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
      </div>
    </>
  )
}

function InvoiceDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-6 pb-10 pt-4 phone:px-4" aria-busy="true">
      <div className="hidden h-15 md:block" />
      <div className="mt-2 space-y-2.5">
        <Skeleton className="h-3.5 w-[30%]" />
        <Skeleton className="h-11 w-[55%] rounded-lg" />
        <div className="h-4" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    </div>
  )
}
