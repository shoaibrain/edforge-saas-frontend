/**
 * AgreementActiveDialog (FB-3.10)
 *
 * Shown when the single-generate path returns 409 `AGREEMENT_ACTIVE`: an active
 * agreement already covers the student for the requested fee types. Surfaces
 * the agreement id, a link to the existing agreement-priced invoice, and the
 * covered fee types. When the term is not yet priced, operators with
 * `billing:manage` may override and bill from the fee catalog anyway; others
 * see a permission note. When the 409 names an existing invoice the term is
 * already priced, and an override would bill the covered fees twice (FIN-AG.0),
 * so only "View existing invoice" and "Keep agreement" are offered, with a
 * pointer to bill uncovered fees on a separate invoice.
 *
 * Mirrors the CancelInvoiceDialog / BulkIssueConfirmModal idiom in
 * routes/billing/invoices/index.tsx (fixed overlay + framer-motion card + Esc
 * to close). The 409 attaches to Generate invoices' One student ONLY — a batch
 * reports agreement-blocked students as skipped in its result.
 */

import { useCallback, useEffect, useId, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { FeeTypeChip } from '../shared'

export const OVERRIDE_REASON_MIN_LENGTH = 10
export const OVERRIDE_REASON_MAX_LENGTH = 500

export interface AgreementActiveDialogProps {
  schoolId: string
  agreementId: string
  /**
   * Present on the read-time 409 (the term is already priced); absent on the
   * lock-backstop (concurrent-generate) 409. Present: no override is offered.
   */
  existingInvoiceId?: string
  coveredFeeTypes: string[]
  /**
   * Retry with `overrideAgreement: true` and the typed reason (only wired when
   * the operator can manage). FIN-AG.6: the server refuses a reason under
   * OVERRIDE_REASON_MIN_LENGTH characters.
   */
  onOverride: (reason: string) => void
  isOverriding: boolean
  onClose: () => void
}

export function AgreementActiveDialog({
  schoolId,
  agreementId,
  existingInvoiceId,
  coveredFeeTypes,
  onOverride,
  isOverriding,
  onClose,
}: AgreementActiveDialogProps) {
  const { t } = useTranslation('payments')
  const canManage = usePermission('manage', 'billing', schoolId)
  const alreadyPriced = !!existingInvoiceId
  const [reason, setReason] = useState('')
  const [reasonTouched, setReasonTouched] = useState(false)
  const reasonId = useId()
  const reasonOk = reason.trim().length >= OVERRIDE_REASON_MIN_LENGTH
  const offerOverride = canManage && !alreadyPriced

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isOverriding) onClose()
    },
    [isOverriding, onClose],
  )

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgb(var(--background-overlay)/0.40)]">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-xl bg-[rgb(var(--background-primary))] p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="agreement-active-title"
      >
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-full bg-[rgb(var(--state-warning-bg)/0.18)] p-2">
            <ShieldCheck className="h-5 w-5 text-[rgb(var(--state-warning-fg))]" />
          </div>
          <div className="min-w-0">
            <h3
              id="agreement-active-title"
              className="text-base font-semibold text-[rgb(var(--text-primary))]"
            >
              {t(alreadyPriced ? 'agreement.alreadyPricedTitle' : 'agreement.overrideTitle')}
            </h3>
            <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
              {t(alreadyPriced ? 'agreement.alreadyPricedDescription' : 'agreement.overrideDescription')}
            </p>
          </div>
        </div>

        <div className="mb-4 space-y-3 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
              {t('agreement.title')}
            </span>
            <UuidBadge value={agreementId} />
          </div>

          {coveredFeeTypes.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                {t('agreement.coveredFeeTypes')}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {coveredFeeTypes.map((feeType) => (
                  <FeeTypeChip key={feeType} type={feeType} />
                ))}
              </div>
            </div>
          )}

          {existingInvoiceId && (
            <Link
              to="/invoices/$invoiceId"
              params={{ invoiceId: existingInvoiceId }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--action-primary-bg))] hover:underline underline-offset-4"
              onClick={onClose}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t('agreement.viewExistingInvoice')}
            </Link>
          )}
        </div>

        {alreadyPriced && (
          <p className="mb-4 text-xs text-[rgb(var(--text-secondary))]">
            {t('agreement.alreadyPricedGuidance')}
          </p>
        )}

        {!canManage && !alreadyPriced && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3 text-xs text-[rgb(var(--text-secondary))]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none text-[rgb(var(--text-tertiary))]" />
            <span>{t('agreement.overrideRequiresManage')}</span>
          </div>
        )}

        {offerOverride && (
          <OverrideReasonField
            id={reasonId}
            value={reason}
            onChange={setReason}
            onBlur={() => setReasonTouched(true)}
            showError={reasonTouched && !reasonOk}
            disabled={isOverriding}
          />
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isOverriding}>
            {t('agreement.keepAgreement')}
          </Button>
          {offerOverride && (
            <Button
              onClick={() => {
                setReasonTouched(true)
                if (reasonOk) onOverride(reason.trim())
              }}
              disabled={isOverriding || !reasonOk}
              className="bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-primary-fg))] hover:brightness-95"
            >
              {isOverriding ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : null}
              {isOverriding ? t('agreement.overrideGenerating') : t('agreement.overrideGenerate')}
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  )
}

/** The required override reason (FIN-AG.6), shared by the generate and issue overrides. */
export function OverrideReasonField({
  id,
  value,
  onChange,
  onBlur,
  showError,
  disabled,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  showError: boolean
  disabled?: boolean
}) {
  const { t } = useTranslation('payments')
  return (
    <div className="mb-4 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[rgb(var(--text-primary))]">
        {t('agreement.overrideReasonLabel')}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        maxLength={OVERRIDE_REASON_MAX_LENGTH}
        rows={3}
        placeholder={t('agreement.overrideReasonPlaceholder')}
        aria-invalid={showError || undefined}
        aria-describedby={`${id}-hint`}
        className="w-full rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 py-2 text-sm text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--action-primary-bg)/0.4)]"
      />
      <p
        id={`${id}-hint`}
        className={showError ? 'text-xs text-[rgb(var(--state-error-fg))]' : 'text-xs text-[rgb(var(--text-tertiary))]'}
      >
        {showError ? t('agreement.overrideReasonTooShort') : t('agreement.overrideReasonHint')}
      </p>
    </div>
  )
}
