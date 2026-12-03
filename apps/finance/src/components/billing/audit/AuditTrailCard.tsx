/**
 * Audit trail card (FIN-4.9): the server's ledger audit rows for one invoice
 * or payment, oldest first. Finance staff only — a 403 hides the card.
 * Multi-student voids and refunds are one row with per-student shares; on a
 * payment, each row names its student.
 */

import { ShieldCheck } from 'lucide-react'
import { Button } from '@edforge/ui'
import { UuidBadge } from '@edforge/archetype'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import {
  auditShares,
  useLedgerAudit,
  useStudentNames,
  useUserDisplayNamesState,
  type LedgerAuditEntry,
  type LedgerAuditSubjectType,
} from '@edforge/finance-services'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { formatDateTime } from '../../../utils/format-date'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { auditActionKey, auditStatusChange } from './audit-labels'

export interface AuditTrailCardProps {
  schoolId: string
  entityType: Extract<LedgerAuditSubjectType, 'INVOICE' | 'PAYMENT'>
  entityId: string
  settings: ResolvedSettings
  format: (amount: number) => string
  /** Student names the page already holds, by id. */
  knownStudents?: Record<string, string>
}

function NameSkeleton() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 w-20 animate-pulse rounded bg-[rgb(var(--background-tertiary))] align-middle"
    />
  )
}

export function AuditTrailCard({ schoolId, entityType, entityId, settings, format, knownStudents }: AuditTrailCardProps) {
  const { t } = useTranslation('payments')
  const audit = useLedgerAudit(schoolId, entityType, entityId)
  const actors = useUserDisplayNamesState(audit.items.map((e) => e.actorId))
  const students = useStudentNames(
    schoolId,
    audit.items.flatMap((e) => [e.studentId, ...auditShares(e).map((s) => s.studentId)]),
    knownStudents,
  )

  if (audit.errorStatus === 403) return null

  const errorMessage =
    extractApiErrorCode(audit.error) === 'INVALID_CURSOR' ? t('auditTrail.invalidCursor') : t('auditTrail.loadError')

  const actionLabel = (e: LedgerAuditEntry) => {
    const key = auditActionKey(e.action)
    const label = t(key)
    return label === key ? e.action : label
  }
  const roleLabel = (role: string) => t(`auditTrail.roles.${role}`, { defaultValue: role.replace(/([a-z])([A-Z])/g, '$1 $2') })
  const statusLabel = (s: string) => t(`status.${s}`, { defaultValue: s.replace(/_/g, ' ') })
  const studentLabel = (id: string) =>
    students.names[id] ?? (students.loading ? <NameSkeleton /> : <UuidBadge value={id} />)

  const actorLine = (e: LedgerAuditEntry) => {
    const name = actors.names[e.actorId]
    if (!name && actors.loading) return <NameSkeleton />
    const shown = name ?? t('auditTrail.unknownUser')
    const role = e.actorSchoolRole ?? e.actorRole
    return role ? t('auditTrail.byWithRole', { name: shown, role: roleLabel(role) }) : t('auditTrail.by', { name: shown })
  }

  const retry = () => (audit.loadMoreFailed ? audit.loadMore() : void audit.refetch())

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
      ) : audit.items.length === 0 && !audit.error ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{t('auditTrail.empty')}</p>
      ) : (
        <ol className="divide-y divide-[rgb(var(--border-secondary))]">
          {audit.items.map((e) => {
            const shares = auditShares(e)
            const change = auditStatusChange(e)
            const bs = bsSubOf(e.occurredAt, settings)
            return (
              <li key={e.id} className="px-4 py-2.5" data-testid="audit-row">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                    {actionLabel(e)}
                    {typeof e.amount === 'number' && (
                      <span className="ml-1 font-normal text-[rgb(var(--text-secondary))]">· {format(e.amount)}</span>
                    )}
                  </p>
                  <span className="whitespace-nowrap text-right text-xs text-[rgb(var(--text-tertiary))]">
                    {formatDateTime(e.occurredAt, settings)}
                    {bs && <span className="block font-mono text-2xs text-[rgb(var(--text-tertiary))]">BS {bs}</span>}
                  </span>
                </div>
                {entityType === 'PAYMENT' && e.studentId && (
                  <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]" data-testid="audit-student">
                    {t('auditTrail.student')} {studentLabel(e.studentId)}
                  </p>
                )}
                {change && (
                  <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]">
                    {t('auditTrail.statusChange', { from: statusLabel(change.from), to: statusLabel(change.to) })}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{actorLine(e)}</p>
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
                        <span className="text-[rgb(var(--text-secondary))]">{studentLabel(s.studentId)}</span>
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

      {audit.error && !audit.isLoading && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2">
          <p role="alert" className="flex-1 text-sm text-[rgb(var(--state-danger-fg))]">
            {errorMessage}
          </p>
          <Button size="sm" variant="outline" onClick={retry}>
            {t('auditTrail.retry')}
          </Button>
        </div>
      )}

      {audit.hasMore && !audit.error && (
        <div className="border-t border-[rgb(var(--border-primary))] px-4 py-2">
          <Button size="sm" variant="ghost" onClick={audit.loadMore} disabled={audit.isFetchingNextPage}>
            {audit.isFetchingNextPage ? t('auditTrail.loading') : t('auditTrail.loadMore')}
          </Button>
        </div>
      )}
    </section>
  )
}
