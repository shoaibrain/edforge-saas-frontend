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
 * AGREEMENT_ALREADY_ENDED) is shown translated. An active agreement ends
 * through End agreement (settle first, then end); a draft is cancelled.
 */

import { carryName } from '@edforge/config/carried-name'
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { showErrorToast } from '../../../lib/requestIdToast'
import { Avatar, Button, NoAccess, Skeleton, Textarea } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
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
  useEndAgreement,
  useAcademicYears,
  useFeeStructures,
  usePaymentsOfStudents,
} from '@edforge/finance-services'
import { calendarKind, dayLabel, standingOf, termOnYear } from '../../../lib/finance'
import { backendPending } from '../../../lib/backend-pending'
import { formatDateDual } from '../../../utils/format-date'
import { gradeLabelOf } from '../../../components/billing/generate-invoice/labels'
import { PILL, standingLabel } from '../../../components/billing/agreements-list/standing-label'
import { AgreementBand } from '../../../components/billing/agreement-page/AgreementBand'
import { AgreementChildren } from '../../../components/billing/agreement-page/AgreementChildren'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { AgreementReplaces } from '../../../components/billing/agreement-page/AgreementReplaces'
import { AgreementNext, AgreementPayments } from '../../../components/billing/agreement-page/AgreementSideCards'
import { nextSteps, pageStandard, paymentSearchesOf, paymentsOn } from '../../../components/billing/agreement-page/page-model'
import { EndAgreementDialog, type EndAgreementRequest } from '../../../components/billing/agreement-page/EndAgreementDialog'
import { endContractBody } from '../../../components/billing/agreement-page/end-model'
import { useFinanceFlag, useIsTenantAdmin, usePermission } from '@edforge/abac'
import { buttonVariants, cn } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { ActionsMenu, type ActionsMenuItem } from '../../../components/shared'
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
  AgreementHistoryCard,
  AgreementInvoicesCard,
  AgreementNotesCard,
  AgreementPayerCard,
  AgreementStatusBanner,
  AgreementTermsCard,
} from '../../../components/billing/agreement-detail/AgreementDetailSections'
import { usePayerReach } from '../../../hooks/usePayerReach'
import {
  activationOf,
  agreementTotals,
  billedInvoices,
  lateSummary,
} from '../../../components/billing/agreement-detail/agreement-figures'
import { ReadFailed, readFailed } from '../../../components/shared/ReadFailed'

/** A cancellation always says why; the history shows it. */
const MIN_CANCEL_REASON = 5

interface ActivateAcknowledgements {
  acknowledgeOpenInvoices?: boolean
  acknowledgeDateWarning?: boolean
}

export default function AgreementDetailPage() {
  const canManage = usePermission('manage', 'billing', useAppStore((s) => s.activeSchoolId) ?? undefined)
  if (!canManage) return <NoAccess />
  return <AgreementDetailScreen />
}

function AgreementDetailScreen() {
  const navigate = useNavigate()
  const { agreementId } = useParams({ strict: false }) as { agreementId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const can = useCanMoney(schoolId)
  const settings = useFinanceSettings()
  const { t, i18n } = useTranslation('payments')
  const { format, formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const today = useSchoolToday()
  const feeQuery = useFeeStructures(schoolId ?? '')
  const feeStructures = Array.isArray(feeQuery.data) ? feeQuery.data : []
  const yearStart = (useAcademicYears(schoolId ?? '').data ?? []).find((y) => y.isCurrent)?.startDate?.slice(0, 10)
  const gradeLabel = (code: string | undefined) => (code ? gradeLabelOf(code, t) : '')
  const pg = (key: string, o?: Record<string, unknown>) => t(`agreementPage.${key}`, o)

  const {
    data: agreement,
    isLoading,
    isPending,
    error,
    refetch,
  } = useAgreement(schoolId ?? '', agreementId)
  const searches = paymentSearchesOf(agreement)
  const paymentsRead = usePaymentsOfStudents(schoolId ?? '', searches.terms)
  const payerReach = usePayerReach(schoolId ?? '', agreement?.studentIds ?? [], agreement?.familyId)
  const versionsRead = useAgreementVersions(schoolId ?? '', agreementId)
  const versionsData = versionsRead.data
  const versions = Array.isArray(versionsData) ? versionsData : []

  const activateMutation = useActivateAgreement(schoolId ?? '')
  const isTenantAdmin = useIsTenantAdmin()
  const cancelMutation = useCancelAgreement(schoolId ?? '')
  const endMutation = useEndAgreement(schoolId ?? '')
  const endContract = useFinanceFlag('finS6Contracts')

  const [showActivate, setShowActivate] = useState(false)
  const [showCancel, setShowCancel] = useState(false)
  const [showEnd, setShowEnd] = useState(false)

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
      showErrorToast(
        refusal
          ? t(refusal.key, { max: AGREEMENT_MAX_TERM_DAYS })
          : (financeErrorMessage(err, t) ?? extractApiMessage(err) ?? t('agreement.activateDialog.failed')),
        err,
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
      showErrorToast(extractApiMessage(err) ?? t('agreement.cancelDialog.failed'), err)
    }
  }

  const handleEnd = async (req: EndAgreementRequest) => {
    if (!agreement) return
    if (endContract) {
      try {
        const result = await endMutation.mutateAsync({
          agreementId,
          data: endContractBody(agreement.version, req),
        })
        toast.success(t(result.scheduled ? 'agreementEnd.scheduled' : 'agreementEnd.success'))
        setShowEnd(false)
      } catch (err) {
        showErrorToast(financeErrorMessage(err, t) ?? extractApiMessage(err) ?? t('agreementEnd.failed'), err)
      }
      return
    }
    if (req.plan.action === 'pending') {
      backendPending(t('agreementEnd.pending'), ['POST /finance/schools/:s/agreements/:id/end · end on a date, paid-ahead refund or keep (edforge#1493)'], { everyClick: true })
      return
    }
    try {
      await cancelMutation.mutateAsync({ agreementId, data: { version: agreement.version, reason: req.reason } })
      toast.success(t('agreementEnd.success'))
      setShowEnd(false)
    } catch (err) {
      showErrorToast(extractApiMessage(err) ?? t('agreementEnd.failed'), err)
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
            className="rounded-lg bg-[rgb(var(--tint))] px-4 py-2 text-sm font-medium text-[rgb(var(--on-tint))] transition-colors hover:bg-[rgb(var(--tint-hover))]"
          >
            {t('actions.retry')}
          </button>
        </div>
      </div>
    )
  }

  const detail = agreement as AgreementDetail
  const isDraft = detail.status === 'draft'
  const canActivate = isDraft && can('bill-students')
  const totals = agreementTotals(detail)
  const everInForce =
    detail.status === 'active' || detail.status === 'expired' || detail.status === 'superseded'
    || !!activationOf(detail) || billedInvoices(detail.relatedInvoices ?? []).length > 0
  const showMoney = !isDraft && everInForce && totals !== null
  const ended = detail.status === 'cancelled' || detail.status === 'expired' || detail.status === 'superseded'
  const calendar = calendarKind(settings.calendarSystem)
  const standard = pageStandard(detail, feeStructures, calendar)
  const standingNow = standingOf({ ...detail, figures: undefined }, today)
  const pill = standingLabel(
    { standing: { ...standingNow, behind: (totals?.outstanding ?? 0) > 0 && lateSummary(detail.relatedInvoices ?? []).count > 0, notBilledYet: standingNow.standing === 'in_force' && (totals?.billed ?? 0) === 0 } } as never,
    (key, o) => t(`agreementsList.${key}`, o),
  )
  const termYear = termOnYear(detail.effectiveFrom, detail.effectiveTo, yearStart ?? detail.effectiveFrom, calendar, today)
  const payments = paymentsOn(detail, paymentsRead.data ?? [])
  const steps = nextSteps(detail, standard, today)
  const owing = standard.children.find((c) => c.owed > 0)
  const owedTotal = standard.children.reduce((n, c) => n + c.owed, 0)
  const money = (n: number) => formatWhole(n)
  const takePayment = (studentId?: string, studentName?: string) =>
    void navigate({ to: '/payments/record', search: studentId ? { studentId } : {}, state: carryName(studentName) })

  const menu: ActionsMenuItem[] = [
    { label: t('agreement.page.menu.copyId'), icon: <Copy className="h-4 w-4" />, onClick: copyId },
    ...(detail.status === 'active' && can('bill-students')
      ? [{ label: pg('actions.end'), icon: <Ban className="h-4 w-4" />, danger: true, onClick: () => setShowEnd(true) }]
      : []),
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <nav aria-label={t('agreementPage.back')} className="hidden text-sm phone:block text-[rgb(var(--text-secondary))] print:hidden">
        <Link to="/agreements" className="inline-flex items-center gap-1.5 font-medium hover:text-[rgb(var(--text-primary))]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('agreementPage.back')}
        </Link>
      </nav>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[1_1_520px] items-center gap-3.5">
          <span className="flex flex-none -space-x-3">
            {standard.children.slice(0, 3).map((c) => (
              <Avatar key={c.studentId} name={c.name || '?'} src={personPicture('student', c.studentId)} size="lg" className="ring-2 ring-[rgb(var(--background-primary))]" />
            ))}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={cn('text-2xl font-bold tracking-tight', ended ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>{detail.title}</h1>
              <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', PILL[pill.tone])}>{pill.text}</span>
              {detail.termsVersion !== undefined && (
                <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--area-academics-soft))] px-2.5 text-xs font-bold text-[rgb(var(--area-academics-ink))]">{t('agreementPage.version', { version: detail.termsVersion })}</span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[rgb(var(--text-secondary))]">
              <span>{[t('agreementPage.paidBy', { name: detail.payer.name }), payerReach(detail.payer) ? detail.payer.phone : undefined].filter(Boolean).join(' · ')}</span>
              <span>{t(`agreement.type.${detail.agreementType}`)} · {pg('children', { count: detail.studentIds.length })}</span>
              <span>{t('agreementPage.replaces', { fees: detail.coveredFeeTypes.map((ft) => feeTypeLabel(t, ft)).join(', ') })}</span>
              {detail.approvedBy && detail.approvedAt && (
                <span>{t('agreementPage.approvedBy', { name: detail.actorNames?.[detail.approvedBy] ?? detail.approvedBy, date: dayLabel(detail.approvedAt, calendar, lang) })}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {/* One filled action: a draft is activated, an agreement in force is paid. */}
          {(canActivate || (!ended && owedTotal > 0 && can('take-payment'))) && (
            <Button
              onClick={() => (canActivate ? setShowActivate(true) : takePayment(owing?.studentId, owing?.name))}
              disabled={canActivate && !isTenantAdmin}
              title={canActivate && !isTenantAdmin ? t('agreement.tenantAdminOnly') : undefined}
              aria-describedby={canActivate && !isTenantAdmin ? 'activate-tenant-admin-only' : undefined}
            >
              {canActivate ? t('agreementPage.actions.activate') : t('agreementPage.actions.pay')}
            </Button>
          )}
          {detail.agreementChainId && billedInvoices(detail.relatedInvoices ?? []).length > 0 && (
            <Link to="/invoices" search={{ agreementChainId: detail.agreementChainId, agreementTitle: detail.title }} className={cn(buttonVariants({ variant: 'outline', size: 'md' }))}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              {t('agreementPage.actions.invoices')}
            </Link>
          )}
          {(detail.status === 'active' || isDraft) && can('bill-students') && (
            <Link to="/agreements/$agreementId/change" params={{ agreementId: detail.id }} className={cn(buttonVariants({ variant: 'outline', size: 'md' }))}>
              {pg('actions.change')}
            </Link>
          )}
          <Button variant="outline" onClick={() => backendPending(t('agreementPage.actions.letterPending'), ['GET /finance/schools/:s/agreements/:id/letter/pdf · agreement letter (edforge#1491)'])}>
            {t('agreementPage.actions.letter')}
          </Button>
          {isDraft && can('bill-students') && (
            <Button variant="outline" onClick={() => setShowCancel(true)}>
              {t('agreement.page.menu.cancelDraft')}
            </Button>
          )}
          {canActivate && !isTenantAdmin && (
            <span id="activate-tenant-admin-only" className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('agreement.tenantAdminOnly')}
            </span>
          )}
          <ActionsMenu items={menu} label={t('agreementPage.actions.more')} />
        </div>
      </div>

      <AgreementStatusBanner detail={detail} versions={versions} totals={totals} settings={settings} format={format} />

      <AgreementBand detail={detail} term={termYear} standing={standingNow.standing} ending={standingNow.ending} totals={showMoney ? totals : null} standard={standard} calendar={calendar} lang={lang} today={today} money={money} standardUnknown={readFailed(feeQuery)} />
      <ReadFailed reads={[feeQuery]} title={t('loadFailed.fees')} />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <AgreementChildren standard={standard} students={detail.students} money={money} showProgress={showMoney} onTake={can('take-payment') ? takePayment : undefined} />
          {detail.coveredFeeTypes.length > 0 && !readFailed(feeQuery) && <AgreementReplaces standard={standard} money={money} gradeLabel={gradeLabel} />}
          {detail.relatedInvoices && (everInForce || detail.relatedInvoices.length > 0) && (
            <AgreementInvoicesCard detail={detail} settings={settings} format={format} />
          )}
          <AgreementHistoryCard detail={detail} settings={settings} />
        </div>
        <div className="flex max-w-full flex-[1_1_320px] flex-col gap-4">
          <AgreementNext steps={steps} money={money} calendar={calendar} lang={lang} />
          {everInForce && (
            <AgreementPayments
              payments={payments}
              read={{ loading: paymentsRead.isLoading, failed: paymentsRead.isError, onRetry: () => void paymentsRead.refetch(), missing: searches.missing }}
              money={money}
              calendar={calendar}
              lang={lang}
            />
          )}
          <AgreementPayerCard schoolId={schoolId ?? ''} detail={detail} />
          <AgreementTermsCard detail={detail} versions={versions} settings={settings} />
          <ReadFailed reads={[versionsRead]} title={t('loadFailed.versions')} />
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
        {showCancel && isDraft && (
          <CancelAgreementDialog
            detail={detail}
            isPending={cancelMutation.isPending}
            onConfirm={handleCancel}
            onClose={() => setShowCancel(false)}
          />
        )}
      </AnimatePresence>

      {showEnd && (
        <EndAgreementDialog
          detail={detail}
          today={today}
          calendar={calendar}
          calendarSystem={settings.calendarSystem}
          lang={lang}
          money={money}
          isPending={cancelMutation.isPending || endMutation.isPending}
          onEnd={(req) => void handleEnd(req)}
          onClose={() => setShowEnd(false)}
        />
      )}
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
                      <span className="ml-2 rounded bg-[rgb(var(--background-tertiary))] px-1.5 py-0.5 text-xs font-medium text-[rgb(var(--text-secondary))]">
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
// CANCEL DRAFT DIALOG — a draft priced nothing, so cancelling it only asks why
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
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)
  const reasonOk = reason.trim().length >= MIN_CANCEL_REASON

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
          {t('agreement.page.cancelDialog.titleDraft', { title: detail.title })}
        </h3>
      </div>

      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-[rgb(var(--text-secondary))]">
        <li>{t('agreement.page.cancelDialog.draftNothing')}</li>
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
          aria-describedby="cancel-agreement-reason-error"
          autoFocus
        />
        {!reasonOk && (
          <p id="cancel-agreement-reason-error" className={cn('mt-1 text-xs', tried ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>
            {t('agreement.page.cancelDialog.reasonRequired', { min: MIN_CANCEL_REASON })}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t('agreement.page.cancelDialog.keepDraft')}
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={() => {
            setTried(true)
            if (reasonOk) onConfirm(reason.trim())
          }}
          disabled={isPending || !reasonOk}
        >
          {isPending ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <X className="mr-1.5 h-4 w-4" />
          )}
          {t('agreement.page.menu.cancelDraft')}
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
