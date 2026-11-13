/**
 * Audit trail card (FIN-4.9): the server's ledger audit rows for one
 * invoice or payment, oldest first. Finance staff only — a 403 hides the
 * card. Multi-student voids and refunds are one row with per-student shares.
 */

import { ShieldCheck } from 'lucide-react'
import { Button } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import {
  auditShares,
  useLedgerAudit,
  useUserDisplayNames,
  type LedgerAuditEntry,
  type LedgerAuditSubjectType,
} from '@edforge/finance-services'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { formatDateTime } from '../../../utils/format-date'

export interface AuditTrailCardProps {
  schoolId: string
  entityType: Extract<LedgerAuditSubjectType, 'INVOICE' | 'PAYMENT'>
  entityId: string
  settings: ResolvedSettings
  format: (amount: number) => string
}

/** i18n key for an audit action; unknown actions fall back to the raw action. */
export function auditActionKey(action: string): string {
  return `auditTrail.actions.${action.replace(/\./g, '_')}`
}

export function AuditTrailCard({ schoolId, entityType, entityId, settings, format }: AuditTrailCardProps) {
  const { t } = useTranslation('payments')
  const audit = useLedgerAudit(schoolId, entityType, entityId)
  const names = useUserDisplayNames(audit.items.map((e) => e.actorId))

  if (audit.errorStatus === 403) return null

  const invalidCursor = extractApiErrorCode(audit.error) === 'INVALID_CURSOR'

  const actionLabel = (e: LedgerAuditEntry) => {
    const key = auditActionKey(e.action)
    const label = t(key)
    return label === key ? e.action : label
  }

  return (
    <section
      className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]"
      aria-labelledby={`audit-trail-${entityId}`}
    >
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
        <h2 id={`audit-trail-${entityId}`} className="text-sm font-semibold text-[rgb(var(--text-primary))]">
          {t('auditTrail.title')}
        </h2>
      </div>

      {audit.isLoading ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{t('auditTrail.loading')}</p>
      ) : audit.error && audit.items.length === 0 ? (
        <div className="space-y-2 px-4 py-3">
          <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
            {invalidCursor ? t('auditTrail.invalidCursor') : t('auditTrail.loadError')}
          </p>
          <Button size="sm" variant="outline" onClick={() => void audit.refetch()}>
            {t('auditTrail.retry')}
          </Button>
        </div>
      ) : audit.items.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{t('auditTrail.empty')}</p>
      ) : (
        <ol className="divide-y divide-[rgb(var(--border-secondary))]">
          {audit.items.map((e) => {
            const shares = auditShares(e)
            const actor = names[e.actorId] ?? t('auditTrail.unknownUser')
            const role = e.actorSchoolRole ?? e.actorRole
            return (
              <li key={e.id} className="px-4 py-2.5" data-testid="audit-row">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                    {actionLabel(e)}
                    {typeof e.amount === 'number' && (
                      <span className="ml-1 font-normal text-[rgb(var(--text-secondary))]">
                        · {format(e.amount)}
                      </span>
                    )}
                  </p>
                  <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">
                    {formatDateTime(e.occurredAt, settings)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">
                  {role ? t('auditTrail.byWithRole', { name: actor, role }) : t('auditTrail.by', { name: actor })}
                </p>
                {e.reason && (
                  <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]">
                    {t('auditTrail.reason', { reason: e.reason })}
                  </p>
                )}
                {shares.length > 1 && (
                  <ul className="mt-1 space-y-0.5" aria-label={t('auditTrail.sharesLabel')}>
                    {shares.map((s) => (
                      <li
                        key={s.studentId}
                        className="flex items-center gap-1.5 text-xs text-[rgb(var(--text-tertiary))]"
                        data-testid="audit-share"
                      >
                        <UuidBadge value={s.studentId} />
                        <span>{t('auditTrail.share', { amount: format(s.amount) })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {audit.hasMore && (
        <div className="border-t border-[rgb(var(--border-primary))] px-4 py-2">
          <Button size="sm" variant="ghost" onClick={audit.loadMore} disabled={audit.isFetchingNextPage}>
            {audit.isFetchingNextPage ? t('auditTrail.loading') : t('auditTrail.loadMore')}
          </Button>
        </div>
      )}
    </section>
  )
}
