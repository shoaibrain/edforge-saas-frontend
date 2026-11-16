/**
 * Agreement page (FB-2.8, redesigned).
 *
 * Route: /finance/agreements/:agreementId (finance router basepath `/finance`).
 * Leads with the money (agreed, billed, collected, outstanding, not yet
 * billed: the agreement's share of each invoice), then one row per covered
 * student with links to their account, profile, invoice and Record payment,
 * the invoices the agreement priced, and one history list. A draft, cancelled,
 * expired or superseded agreement carries a banner saying what that means.
 *
 * Activation may 409 with CONFLICTING_OPEN_INVOICES — the dialog surfaces the
 * conflict and offers an "acknowledge & activate" retry that resends with
 * acknowledgeOpenInvoices: true. AGREEMENT_DATE_WARNING (a date more than 2
 * years from today) is confirmed the same way, with acknowledgeDateWarning:
 * true; acknowledgements accumulate across retries. AGREEMENT_OVERLAP is
 * unresolvable and surfaces as a terminal error, and a date refusal (e.g.
 * AGREEMENT_ALREADY_ENDED) is shown translated. Cancel lives in the actions
 * menu and its dialog states what cancelling does, in figures.
 */

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Button, Skeleton, Textarea } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { ArrowLeft, AlertTriangle, Loader2, X, Check, Ban, Copy, FileText } from 'lucide-react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { AgreementDetail } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import {
  useAgreement,
  useAgreementVersions,
  useActivateAgreement,
  useCancelAgreement,
} from '@edforge/finance-services'
import { useIsTenantAdmin } from '@edforge/abac'
import { buttonVariants, cn } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { formatDate, formatDateDual } from '../../../utils/format-date'
import { ActionsMenu, FinanceStatusChip, type ActionsMenuItem } from '../../../components/shared'
import { feeTypeLabel } from '../../../components/shared/fee-types'
import { extractApiMessage } from '../../../lib/api-validation-errors'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import {
  agreementDateRefusalFromError,
  agreementDateWarningsFromError,
  conflictKindFromError,
  openInvoiceConflictsFromError,
  type AgreementDateWarning,
  type ConflictKind,
  type OpenInvoiceConflict,
} from '../../../lib/agreement-errors'
import { AGREEMENT_MAX_TERM_DAYS } from '@aibrains/shared-types'
import {
  AgreementFiguresBand,
  AgreementHistoryCard,
  AgreementInvoicesCard,
  AgreementNotesCard,
  AgreementPayerCard,
  AgreementStatusBanner,
  AgreementStudentsCard,
  AgreementTermsCard,
} from '../../../components/billing/agreement-detail/AgreementDetailSections'
import {
  activationOf,
  agreementTotals,
  billedInvoices,
  termStanding,
} from '../../../components/billing/agreement-detail/agreement-figures'

/** A cancellation always says why; the history shows it. */
const MIN_CANCEL_REASON = 5

interface ActivateAcknowledgements {
  acknowledgeOpenInvoices?: boolean
  acknowledgeDateWarning?: boolean
}

function Dot() {
  return <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
}

export default function AgreementDetailPage() {
  const navigate = useNavigate()
  const { agreementId } = useParams({ strict: false }) as { agreementId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const { t } = useTranslation('payments')
  const today = useSchoolToday()

  const {
    data: agreement,
    isLoading,
    isPending,
    error,
    refetch,
  } = useAgreement(schoolId ?? '', agreementId)
  const { data: versionsData } = useAgreementVersions(schoolId ?? '', agreementId)
  const versions = Array.isArray(versionsData) ? versionsData : []

  const activateMutation = useActivateAgreement(schoolId ?? '')
  const isTenantAdmin = useIsTenantAdmin()
  const cancelMutation = useCancelAgreement(schoolId ?? '')

  const [showActivate, setShowActivate] = useState(false)
  const [showCancel, setShowCancel] = useState(false)

  const handleActivate = async (acks: ActivateAcknowledgements) => {
    if (!agreement) return
    try {
      await activateMutation.mutateAsync({
        agreementId,
        data: { version: agreement.version, ...acks },
      })
      toast.success(t('agreement.activateDialog.success'))
      setShowActivate(false)
    } catch (err) {
      // Conflict branches keep the dialog open so the operator can acknowledge
      // (open invoices) or read the terminal reason (overlap). Non-conflict
      // errors toast + close.
      const kind = conflictKindFromError(err)
      if (kind) throw err
      const refusal = agreementDateRefusalFromError(err)
      toast.error(
        refusal
          ? t(refusal.key, { max: AGREEMENT_MAX_TERM_DAYS })
          : (financeErrorMessage(err, t) ?? extractApiMessage(err) ?? t('agreement.activateDialog.failed')),
      )
      setShowActivate(false)
    }
  }

  const handleCancel = async (reason: string) => {
    if (!agreement) return
    try {
      await cancelMutation.mutateAsync({
        agreementId,
        data: { version: agreement.version, reason: reason || undefined },
      })
      toast.success(t('agreement.cancelDialog.success'))
      setShowCancel(false)
    } catch (err) {
      toast.error(extractApiMessage(err) ?? t('agreement.cancelDialog.failed'))
    }
  }

  const copyId = () => {
    const copied = navigator.clipboard?.writeText(agreementId)
    if (!copied) {
      toast.error(t('agreement.page.menu.copyFailed'))
      return
    }
    copied.then(
      () => toast.success(t('agreement.page.menu.idCopied')),
      () => toast.error(t('agreement.page.menu.copyFailed')),
    )
  }

  if (isLoading || isPending) {
    return <AgreementDetailSkeleton />
  }

  if (error || !agreement) {
    const status = (error as { response?: { status?: number } } | undefined)
      ?.response?.status
    const messageKey =
      status === 403
        ? 'agreement.detail.error.forbidden'
        : status === 404
          ? 'agreement.detail.error.notFound'
          : 'error.failedToLoad'
    return (
      <div className="py-16 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-[rgb(var(--state-danger-fg))]" />
        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
          {t(messageKey)}
        </p>
        <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">
          <UuidBadge value={agreementId} />
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ to: '/agreements' })}
            className="rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-2 text-sm font-medium text-[rgb(var(--text-primary))] transition-colors hover:bg-[rgb(var(--background-tertiary))]"
          >
            {t('agreement.detail.back')}
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-lg bg-[rgb(var(--action-primary-bg))] px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] transition-colors hover:bg-[rgb(var(--action-primary-bg-hover))]"
          >
            {t('actions.retry')}
          </button>
        </div>
      </div>
    )
  }

  const detail = agreement as AgreementDetail
  const isDraft = detail.status === 'draft'
  const canActivate = isDraft
  const canCancel = isDraft || detail.status === 'active'
  const totals = agreementTotals(detail)
  const everInForce =
    detail.status === 'active' || detail.status === 'expired' || detail.status === 'superseded'
    || !!activationOf(detail) || billedInvoices(detail.relatedInvoices ?? []).length > 0
  const showMoney = !isDraft && everInForce && totals !== null
  const term = termStanding(detail.effectiveFrom, detail.effectiveTo, today)
  const ended = detail.status === 'cancelled' || detail.status === 'expired' || detail.status === 'superseded'

  const menu: ActionsMenuItem[] = [
    { label: t('agreement.page.menu.copyId'), icon: <Copy className="h-4 w-4" />, onClick: copyId },
    ...(canCancel && !isDraft
      ? [{ label: t('agreement.page.menu.cancel'), icon: <Ban className="h-4 w-4" />, danger: true, onClick: () => setShowCancel(true) }]
      : []),
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <Link
        to="/agreements"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:text-[rgb(var(--text-primary))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('agreement.detail.back')}
      </Link>

      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[1_1_420px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className={cn(
                'text-2xl font-semibold tracking-tight',
                ended ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]',
              )}
            >
              {detail.title}
            </h1>
            <FinanceStatusChip status={detail.status} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
            <span>{t(`agreement.type.${detail.agreementType}`)}</span>
            <Dot />
            <span>{t('agreement.page.paidBy', { name: detail.payer.name })}</span>
            <Dot />
            <span title={t('agreement.effectivePeriod', { from: formatDateDual(detail.effectiveFrom, settings), to: formatDateDual(detail.effectiveTo, settings) })}>
              {ended
                ? t('agreement.page.termWas', { from: formatDate(detail.effectiveFrom, settings), to: formatDate(detail.effectiveTo, settings) })
                : t('agreement.page.term', { from: formatDate(detail.effectiveFrom, settings), to: formatDate(detail.effectiveTo, settings) })}
              {!ended && term.state === 'running' && ` · ${t('agreement.page.daysLeft', { count: term.daysLeft })}`}
              {!ended && term.state === 'upcoming' && ` · ${t('agreement.page.startsIn', { count: term.startsIn })}`}
            </span>
            {detail.termsVersion !== undefined && (
              <>
                <Dot />
                <span>{t('agreement.termsVersion', { version: detail.termsVersion })}</span>
              </>
            )}
            <Dot />
            <span className="text-xs">{detail.coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ')}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {detail.agreementChainId && billedInvoices(detail.relatedInvoices ?? []).length > 0 && (
            <Link
              to="/invoices"
              search={{ agreementChainId: detail.agreementChainId, agreementTitle: detail.title }}
              className={cn(buttonVariants({ variant: 'outline', size: 'md' }))}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t('agreement.page.invoicesButton')}
            </Link>
          )}
          {isDraft && (
            <Button variant="outline" onClick={() => setShowCancel(true)}>
              {t('agreement.page.menu.cancelDraft')}
            </Button>
          )}
          {canActivate && (
            <Button
              onClick={() => setShowActivate(true)}
              disabled={!isTenantAdmin}
              title={isTenantAdmin ? undefined : t('agreement.tenantAdminOnly')}
              aria-describedby={isTenantAdmin ? undefined : 'activate-tenant-admin-only'}
            >
              {t('agreement.activate')}
            </Button>
          )}
          {canActivate && !isTenantAdmin && (
            <span id="activate-tenant-admin-only" className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('agreement.tenantAdminOnly')}
            </span>
          )}
          <ActionsMenu items={menu} label={t('agreement.page.menu.more')} />
        </div>
      </div>

      <AgreementStatusBanner detail={detail} versions={versions} totals={totals} settings={settings} format={format} />

      {showMoney && totals && <AgreementFiguresBand detail={detail} totals={totals} format={format} />}

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <AgreementStudentsCard detail={detail} format={format} showProgress={showMoney} />
          {detail.relatedInvoices && (everInForce || detail.relatedInvoices.length > 0) && (
            <AgreementInvoicesCard detail={detail} settings={settings} format={format} />
          )}
          <AgreementHistoryCard detail={detail} settings={settings} />
        </div>
        <div className="flex max-w-full flex-[1_1_300px] flex-col gap-4">
          <AgreementPayerCard detail={detail} />
          <AgreementTermsCard detail={detail} versions={versions} settings={settings} />
          {detail.notes && <AgreementNotesCard notes={detail.notes} />}
        </div>
      </div>

      <AnimatePresence>
        {showActivate && (
          <ActivateAgreementDialog
            isPending={activateMutation.isPending}
            onActivate={handleActivate}
            onClose={() => setShowActivate(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCancel && (
          <CancelAgreementDialog
            detail={detail}
            isPending={cancelMutation.isPending}
            onConfirm={handleCancel}
            onClose={() => setShowCancel(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ============================================================================
// ACTIVATE DIALOG (with 409 CONFLICTING_OPEN_INVOICES handling)
// ============================================================================

function ActivateAgreementDialog({
  isPending,
  onActivate,
  onClose,
}: {
  isPending: boolean
  onActivate: (acks: ActivateAcknowledgements) => Promise<void>
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const [conflict, setConflict] = useState<ConflictKind>(null)
  const [openInvoiceConflicts, setOpenInvoiceConflicts] = useState<
    OpenInvoiceConflict[]
  >([])
  const [dateWarnings, setDateWarnings] = useState<AgreementDateWarning[]>([])
  const [acks, setAcks] = useState<ActivateAcknowledgements>({})

  const run = async (next: ActivateAcknowledgements) => {
    setAcks(next)
    try {
      await onActivate(next)
    } catch (err) {
      const kind = conflictKindFromError(err)
      setConflict(kind)
      if (kind === 'openInvoices') {
        setOpenInvoiceConflicts(openInvoiceConflictsFromError(err))
      }
      if (kind === 'dateWarning') {
        setDateWarnings(agreementDateWarningsFromError(err))
      }
    }
  }

  return (
    <DialogShell titleId="activate-agreement-title">
      <div className="mb-4 flex items-start gap-3">
        <div className="rounded-full bg-[rgb(var(--state-success-bg)/0.18)] p-2">
          <Check className="h-5 w-5 text-[rgb(var(--state-success-fg))]" />
        </div>
        <div>
          <h3
            id="activate-agreement-title"
            className="text-base font-semibold text-[rgb(var(--text-primary))]"
          >
            {t('agreement.activateDialog.title')}
          </h3>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            {t('agreement.activateDialog.description')}
          </p>
        </div>
      </div>

      {conflict === 'openInvoices' && (
        <div className="mb-4 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.14)] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
          {t('agreement.conflict.openInvoices', {
            count: openInvoiceConflicts.length,
          })}
          {openInvoiceConflicts.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-[rgb(var(--state-warning-border)/0.4)] pt-2">
              {openInvoiceConflicts.map((c, i) => (
                <li
                  key={c.invoiceId || i}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-medium text-[rgb(var(--text-primary))]">
                      {c.invoiceNumber}
                    </span>
                    {c.isDraft && (
                      <span className="ml-2 rounded bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs font-medium uppercase tracking-wider text-[rgb(var(--text-secondary))]">
                        {t('agreement.conflict.draft')}
                      </span>
                    )}
                    {c.matchedFeeTypes.length > 0 && (
                      <span className="ml-2 text-[rgb(var(--text-tertiary))]">
                        {c.matchedFeeTypes
                          .map((ft) => feeTypeLabel(t, ft))
                          .join(', ')}
                      </span>
                    )}
                  </span>
                  <span className="flex-none font-medium text-[rgb(var(--text-primary))]">
                    {format(c.grandTotal, { decimals: 0 })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {conflict === 'dateWarning' && (
        <div className="mb-4 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.14)] px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">
          {t('agreement.wizard.terms.dateWarning')}
          {dateWarnings.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-[rgb(var(--state-warning-border)/0.4)] pt-2 text-xs">
              {dateWarnings.map((w) => (
                <li key={w.field}>
                  <span className="font-medium text-[rgb(var(--text-primary))]">
                    {t(`agreement.wizard.terms.${w.field}`)}
                  </span>{' '}
                  {formatDateDual(w.date, settings)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {conflict === 'overlap' && (
        <div className="mb-4 rounded-lg border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.14)] px-3 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('agreement.conflict.overlap')}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t('actions.cancel')}
        </Button>
        {conflict === 'overlap' ? null : conflict === 'openInvoices' ? (
          <Button onClick={() => void run({ ...acks, acknowledgeOpenInvoices: true })} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t('agreement.conflict.acknowledge')}
          </Button>
        ) : conflict === 'dateWarning' ? (
          <Button onClick={() => void run({ ...acks, acknowledgeDateWarning: true })} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t('agreement.activateDialog.confirmDates')}
          </Button>
        ) : (
          <Button onClick={() => void run({ acknowledgeOpenInvoices: false })} disabled={isPending}>
            {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {t('agreement.activateDialog.confirm')}
          </Button>
        )}
      </div>
    </DialogShell>
  )
}


// ============================================================================
// CANCEL DIALOG — what cancelling does, in figures, before confirming
// ============================================================================

function CancelAgreementDialog({
  detail,
  isPending,
  onConfirm,
  onClose,
}: {
  detail: AgreementDetail
  isPending: boolean
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const reasonOk = reason.trim().length >= MIN_CANCEL_REASON
  const isDraft = detail.status === 'draft'
  const priced = billedInvoices(detail.relatedInvoices ?? []).length
  const owed = agreementTotals(detail)?.outstanding ?? 0
  const names = (detail.students ?? [])
    .filter((st) => st.resolved && st.name)
    .map((st) => st.name!.split(' ')[0])

  return (
    <DialogShell titleId="cancel-agreement-title">
      <div className="mb-3 flex items-start gap-3">
        <div className="rounded-full bg-[rgb(var(--state-danger-bg)/0.18)] p-2">
          <AlertTriangle className="h-5 w-5 text-[rgb(var(--state-danger-fg))]" />
        </div>
        <h3
          id="cancel-agreement-title"
          className="self-center text-base font-semibold text-[rgb(var(--text-primary))]"
        >
          {t(isDraft ? 'agreement.page.cancelDialog.titleDraft' : 'agreement.page.cancelDialog.title', { title: detail.title })}
        </h3>
      </div>

      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-[rgb(var(--text-secondary))]">
        {isDraft ? (
          <li>{t('agreement.page.cancelDialog.draftNothing')}</li>
        ) : (
          <>
            <li>
              {priced > 0
                ? t('agreement.page.cancelDialog.keptInvoices', { count: priced })
                : t('agreement.page.cancelDialog.noInvoices')}
              {owed > 0 && ` ${t('agreement.page.cancelDialog.owedStays', { amount: format(owed) })}`}
            </li>
            <li>
              {names.length > 0
                ? t('agreement.page.cancelDialog.standardFor', { names: names.join(', ') })
                : t('agreement.page.cancelDialog.standard')}
            </li>
          </>
        )}
        <li>{t('agreement.page.cancelDialog.noUndo')}</li>
      </ul>

      <div className="mb-4">
        <label htmlFor="cancel-agreement-reason" className="mb-1 block text-sm font-medium text-[rgb(var(--text-secondary))]">
          {t('agreement.page.cancelDialog.reasonLabel')}
          <span className="text-[rgb(var(--state-danger-fg))]" aria-hidden="true"> *</span>
          <span className="ml-1 font-normal text-[rgb(var(--text-tertiary))]">{t('agreement.page.cancelDialog.reasonHint')}</span>
        </label>
        <Textarea
          id="cancel-agreement-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('agreement.cancelDialog.reasonPlaceholder')}
          maxLength={500}
          rows={3}
          required
          aria-required="true"
          aria-invalid={tried && !reasonOk}
          aria-describedby={tried && !reasonOk ? 'cancel-agreement-reason-error' : undefined}
          autoFocus
        />
        {tried && !reasonOk && (
          <p id="cancel-agreement-reason-error" className="mt-1 text-xs text-[rgb(var(--state-danger-fg))]">
            {t('agreement.page.cancelDialog.reasonRequired', { min: MIN_CANCEL_REASON })}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t(isDraft ? 'agreement.page.cancelDialog.keepDraft' : 'agreement.cancelDialog.keep')}
        </Button>
        <Button
          onClick={() => {
            setTried(true)
            if (reasonOk) onConfirm(reason.trim())
          }}
          disabled={isPending}
          className="bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-primary-fg))] hover:brightness-95"
        >
          {isPending ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <X className="mr-1.5 h-4 w-4" />
          )}
          {t(isDraft ? 'agreement.page.menu.cancelDraft' : 'agreement.cancelDialog.confirm')}
        </Button>
      </div>
    </DialogShell>
  )
}

function DialogShell({
  titleId,
  children,
}: {
  titleId: string
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)]">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        {children}
      </motion.div>
    </div>
  )
}

function AgreementDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-4 w-32" />
      <div className="space-y-2">
        <Skeleton className="h-7 w-80" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Skeleton className="h-24 w-full" />
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
        <div className="flex flex-[1_1_300px] flex-col gap-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    </div>
  )
}
