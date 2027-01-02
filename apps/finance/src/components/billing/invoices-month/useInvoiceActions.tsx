/**
 * The things a person can do to invoices from the list: issue a draft
 * (with the agreement-covers-draft check), cancel with a reason, issue many
 * drafts, and export many PDFs. The quick look and the selection bar share
 * these, and `dialogs` renders whichever is open.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal } from '@edforge/ui'
import { useIsConcessionApprover } from '@edforge/abac'
import { useBulkIssueInvoices, useCancelInvoice, useIssueInvoice } from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { parseAgreementCoversDraft, type AgreementCoversDraftError } from '../../../lib/agreement-errors'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { AgreementCoversDraftDialog } from '../AgreementCoversDraftDialog'
import { IssueConfirm } from '../invoice-detail/IssueConfirm'
import { CancelInvoiceDialog } from '../invoice-detail'
import { BulkPdfExportDrawer } from '../BulkPdfExportDrawer'

export function useInvoiceActions(schoolId: string, format: (amount: number) => string) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const issueMutation = useIssueInvoice(schoolId)
  const cancelMutation = useCancelInvoice(schoolId)
  const bulkIssueMutation = useBulkIssueInvoices(schoolId)
  const approver = useIsConcessionApprover(schoolId)

  const [coversDraft, setCoversDraft] = useState<(AgreementCoversDraftError & { invoiceId: string }) | null>(null)
  const [issueTarget, setIssueTarget] = useState<Invoice | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Invoice | null>(null)
  const [bulkIssueIds, setBulkIssueIds] = useState<string[] | null>(null)
  const [pdfTarget, setPdfTarget] = useState<Invoice[] | null>(null)
  const [afterBulk, setAfterBulk] = useState<(() => void) | null>(null)

  const issue = async (invoiceId: string, overrideReason?: string) => {
    try {
      await issueMutation.mutateAsync(overrideReason ? { invoiceId, overrideAgreement: true, overrideReason } : invoiceId)
      setCoversDraft(null)
      toast.success(t(overrideReason ? 'agreement.issueAnywaySuccess' : 'invoices.issueSuccess'))
    } catch (err) {
      const covers = !overrideReason ? parseAgreementCoversDraft(err) : null
      if (covers) {
        setCoversDraft({ ...covers, invoiceId })
        return
      }
      toast.error(financeErrorMessage(err, t) ?? t('invoices.issueFailed'))
      if (extractApiErrorCode(err) === 'AGREEMENT_ALREADY_PRICED') setCoversDraft(null)
    }
  }

  const confirmCancel = async (reason: string) => {
    if (!cancelTarget) return
    const invoiceId = cancelTarget.id
    try {
      await cancelMutation.mutateAsync({ invoiceId, reason })
      toast.success(t('invoices.cancelSuccess'))
      setCancelTarget(null)
    } catch (err) {
      const holdsPayments = extractApiErrorCode(err) === 'INVOICE_HAS_PAYMENTS'
      toast.error(financeErrorMessage(err, t) ?? t('invoices.cancelFailed'), {
        action: holdsPayments
          ? { label: t('financeErrors.viewPayments'), onClick: () => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId } }) }
          : undefined,
      })
      if (holdsPayments) setCancelTarget(null)
    }
  }

  const confirmBulkIssue = async () => {
    const ids = bulkIssueIds ?? []
    try {
      const result = await bulkIssueMutation.mutateAsync({ invoiceIds: ids })
      const issued = result.issued ?? ids.length
      const skipped = result.failed ?? 0
      if (issued === 0 && skipped > 0) {
        toast.error(t('invoices.bulkIssueFailed'))
        setBulkIssueIds(null)
        return
      }
      toast.success(skipped > 0 ? t('invoices.bulkIssueSuccessWithSkipped', { count: issued, skipped }) : t('invoices.bulkIssueSuccess', { count: issued }))
      afterBulk?.()
    } catch {
      toast.error(t('invoices.bulkIssueFailed'))
    }
    setBulkIssueIds(null)
  }

  const dialogs = (
    <>
      <IssueConfirm invoice={issueTarget} format={format} busy={issueMutation.isPending} onConfirm={() => void issue(issueTarget!.id).finally(() => setIssueTarget(null))} onCancel={() => setIssueTarget(null)} />
      {coversDraft && (
        <AgreementCoversDraftDialog
          schoolId={schoolId}
          agreementId={coversDraft.agreementId}
          onIssueAnyway={(reason) => void issue(coversDraft.invoiceId, reason)}
          isIssuing={issueMutation.isPending}
          onClose={() => setCoversDraft(null)}
        />
      )}
      {cancelTarget && (
        <CancelInvoiceDialog
          invoiceNumber={cancelTarget.invoiceNumber}
          invoiceId={cancelTarget.id}
          amountPaid={cancelTarget.amountPaid ?? 0}
          format={format}
          draft={cancelTarget.status === 'draft'}
          student={cancelTarget.studentName}
          amount={format(cancelTarget.amountDue ?? 0)}
          isPending={cancelMutation.isPending}
          approverOnly={cancelTarget.status === 'overdue' && !approver}
          onConfirm={confirmCancel}
          onClose={() => setCancelTarget(null)}
        />
      )}
      <Modal presentation="auto"
        open={!!bulkIssueIds}
        onClose={() => !bulkIssueMutation.isPending && setBulkIssueIds(null)}
        title={t('invoices.bulkIssueTitle', { count: bulkIssueIds?.length ?? 0 })}
        description={t('invoices.bulkIssueDescription')}
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setBulkIssueIds(null)} disabled={bulkIssueMutation.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={() => void confirmBulkIssue()} disabled={bulkIssueMutation.isPending}>
            {t('invoices.issueCountInvoices', { count: bulkIssueIds?.length ?? 0 })}
          </Button>
        </div>
      </Modal>
      <BulkPdfExportDrawer open={!!pdfTarget} onClose={() => setPdfTarget(null)} onComplete={() => afterBulk?.()} schoolId={schoolId} invoices={pdfTarget ?? []} />
    </>
  )

  return {
    dialogs,
    issue: (inv: Invoice) => setIssueTarget(inv),
    issuing: issueMutation.isPending,
    cancel: (inv: Invoice) => setCancelTarget(inv),
    issueMany: (ids: string[], done?: () => void) => {
      setAfterBulk(() => done ?? null)
      setBulkIssueIds(ids)
    },
    exportPdfs: (rows: Invoice[], done?: () => void) => {
      setAfterBulk(() => done ?? null)
      setPdfTarget(rows)
    },
  }
}
