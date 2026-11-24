/**
 * BulkDeleteStaffModal
 *
 * Archives N staff records: one `DELETE /staff/:id` per row (no bulk
 * endpoint), then one aggregate toast. The server archives only an ended
 * employment; rows still employed are left alone unless the operator ticks
 * "end employment today", which sends `?terminate=true` for them.
 *
 * Invalidation uses the broad ['staff'] prefix: the directory's query key
 * is the ad-hoc ['staff', schoolId, search, filters] (usePaginatedQuery),
 * which narrower key factories would silently miss.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertTriangle, Archive, Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { Checkbox, StatusBadge } from '@edforge/ui'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { Modal, ModalFooter, Button } from '../ui'
import { staffService } from '../../services/staff.service'
import { ENDED_EMPLOYMENT } from '../../lib/staff-lifecycle'

export interface BulkDeleteStaffModalProps {
  open: boolean
  onClose: () => void
  staff: StaffResponseDto[]
  /** Called after at least one archive succeeded (page clears its selection). */
  onComplete: () => void
}

type Outcome = 'archived' | 'already' | 'employed' | 'self' | 'failed'

const OUTCOME_OF: Record<string, Outcome> = {
  STAFF_ALREADY_ARCHIVED: 'already',
  STAFF_EMPLOYMENT_NOT_ENDED: 'employed',
  SELF_LIFECYCLE_FORBIDDEN: 'self',
}

export function BulkDeleteStaffModal({
  open,
  onClose,
  staff,
  onComplete,
}: BulkDeleteStaffModalProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const [isApplying, setIsApplying] = useState(false)
  const [terminate, setTerminate] = useState(false)
  const stillEmployed = staff.filter((s) => !ENDED_EMPLOYMENT.has(s.employmentStatus))
  const targets = terminate ? staff : staff.filter((s) => ENDED_EMPLOYMENT.has(s.employmentStatus))

  const handleClose = () => {
    if (isApplying) return
    setTerminate(false)
    onClose()
  }

  const handleConfirm = async () => {
    if (targets.length === 0) return
    setIsApplying(true)
    try {
      const results = await Promise.allSettled(
        targets.map((s) => staffService.archiveStaff(s.staffId, { terminate: !ENDED_EMPLOYMENT.has(s.employmentStatus) })),
      )
      const counts: Record<Outcome, number> = { archived: 0, already: 0, employed: staff.length - targets.length, self: 0, failed: 0 }
      for (const r of results) {
        counts[r.status === 'fulfilled' ? 'archived' : (OUTCOME_OF[readApiError(r.reason).code ?? ''] ?? 'failed')] += 1
      }

      await queryClient.invalidateQueries({ queryKey: ['staff'] })

      const leftOver = (['already', 'employed', 'self', 'failed'] as const).filter((k) => counts[k] > 0)
      if (leftOver.length === 0) {
        toast.success(t('bulkDelete.toasts.success', { count: counts.archived }))
      } else {
        const parts = [
          ...(counts.archived > 0 ? [t('bulkDelete.toasts.archived', { count: counts.archived })] : []),
          ...leftOver.map((k) => t(`bulkDelete.toasts.${k}`, { count: counts[k] })),
        ]
        const tell = counts.archived > 0 || counts.failed === 0 ? toast.warning : toast.error
        tell(parts.join(' · '))
      }

      if (counts.archived > 0) onComplete()
      setTerminate(false)
      onClose()
    } finally {
      setIsApplying(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={t('bulkDelete.title', { count: staff.length })}
      description={t('bulkDelete.description')}
      size="md"
    >
      <div className="space-y-4">
        {/* Non-atomic fan-out warning */}
        <div className="flex items-start gap-2 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg)/0.35)] px-3 py-2 text-xs text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
          <span>{t('bulkDelete.fanOutNote')}</span>
        </div>

        {/* Targets */}
        <div className="max-h-40 overflow-y-auto rounded-lg border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-tertiary)/0.4)] p-2">
          <ul className="space-y-1">
            {staff.map((s) => (
              <li
                key={s.staffId}
                className="flex items-center justify-between gap-2 px-2 py-1 text-sm text-[rgb(var(--text-primary))]"
              >
                <span className="truncate">
                  {s.firstName} {s.lastSurname}
                </span>
                {!ENDED_EMPLOYMENT.has(s.employmentStatus) ? (
                  <StatusBadge tone="warning">{t('bulkDelete.stillEmployed')}</StatusBadge>
                ) : (
                  s.email && <span className="flex-shrink-0 text-xs text-[rgb(var(--text-tertiary))]">{s.email}</span>
                )}
              </li>
            ))}
          </ul>
        </div>

        {stillEmployed.length > 0 && (
          <Checkbox
            label={t('bulkDelete.terminate', { count: stillEmployed.length })}
            description={t('bulkDelete.terminateHelp')}
            checked={terminate}
            disabled={isApplying}
            onChange={(e) => setTerminate(e.target.checked)}
          />
        )}
      </div>

      <ModalFooter>
        <Button variant="outline" onClick={handleClose} disabled={isApplying}>
          {t('actions.cancel')}
        </Button>
        <Button variant="danger" onClick={handleConfirm} disabled={isApplying || targets.length === 0}>
          {isApplying ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {t('bulkDelete.deleting')}
            </>
          ) : (
            <>
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              {t('bulkDelete.confirm', { count: targets.length })}
            </>
          )}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
