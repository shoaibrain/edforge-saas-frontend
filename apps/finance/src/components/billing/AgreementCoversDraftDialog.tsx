/**
 * AgreementCoversDraftDialog (FIN-AG.7)
 *
 * Shown when issuing a draft returns 409 `AGREEMENT_COVERS_DRAFT`: an active
 * family agreement now covers fees the draft bills at the catalog price.
 * Operators with `billing:manage` may issue anyway with a typed reason
 * (FIN-AG.6); others see the permission note only.
 */

import { useCallback, useEffect, useId, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { OVERRIDE_REASON_MIN_LENGTH, OverrideReasonField } from './AgreementActiveDialog'

export interface AgreementCoversDraftDialogProps {
  schoolId: string
  agreementId?: string
  onIssueAnyway: (reason: string) => void
  isIssuing: boolean
  onClose: () => void
}

export function AgreementCoversDraftDialog({
  schoolId,
  agreementId,
  onIssueAnyway,
  isIssuing,
  onClose,
}: AgreementCoversDraftDialogProps) {
  const { t } = useTranslation('payments')
  const canManage = usePermission('manage', 'billing', schoolId)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const reasonId = useId()
  const reasonOk = reason.trim().length >= OVERRIDE_REASON_MIN_LENGTH

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isIssuing) onClose()
    },
    [isIssuing, onClose],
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
        aria-labelledby="agreement-covers-draft-title"
      >
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-full bg-[rgb(var(--state-warning-bg)/0.18)] p-2">
            <ShieldCheck className="h-5 w-5 text-[rgb(var(--state-warning-fg))]" />
          </div>
          <div className="min-w-0">
            <h3 id="agreement-covers-draft-title" className="text-base font-semibold text-[rgb(var(--text-primary))]">
              {t('agreement.coversDraftTitle')}
            </h3>
            <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('agreement.coversDraftDescription')}</p>
          </div>
        </div>

        {agreementId && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3">
            <span className="text-xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
              {t('agreement.title')}
            </span>
            <UuidBadge value={agreementId} />
          </div>
        )}

        {canManage ? (
          <OverrideReasonField
            id={reasonId}
            value={reason}
            onChange={setReason}
            onBlur={() => setTouched(true)}
            showError={touched && !reasonOk}
            disabled={isIssuing}
          />
        ) : (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3 text-xs text-[rgb(var(--text-secondary))]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none text-[rgb(var(--text-tertiary))]" />
            <span>{t('agreement.overrideRequiresManage')}</span>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isIssuing}>
            {t('agreement.keepAgreement')}
          </Button>
          {canManage && (
            <Button
              onClick={() => {
                setTouched(true)
                if (reasonOk) onIssueAnyway(reason.trim())
              }}
              disabled={isIssuing || !reasonOk}
              className="bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-primary-fg))] hover:brightness-95"
            >
              {isIssuing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              {isIssuing ? t('agreement.issuingAnyway') : t('agreement.issueAnyway')}
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  )
}
