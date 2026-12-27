/**
 * EmploymentHistory Component
 *
 * Vertical timeline of employment status changes with
 * "Update Status" modal. Uses existing backend endpoints.
 */

import { useContext, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { SectionLoadFailed } from './SectionLoadFailed'
import { useTranslation } from '@edforge/i18n'
import { ABACContext, useIsTenantAdmin } from '@edforge/abac'
import {
  History,
  Plus,
  ArrowRight,
  Calendar,
} from 'lucide-react'
import type { EmploymentHistoryResponseDto, StaffResponseDto } from '@aibrains/shared-types'
import { useStaffEmploymentHistory } from '../../hooks'
import { StaffStatusBadge } from './StaffStatusBadge'
import { EmploymentStatusDialog } from './EmploymentStatusDialog'
import { formatDate } from '../../lib/utils'

// ============================================================================
// CONSTANTS
// ============================================================================

const STATUS_TIMELINE_COLORS: Record<string, string> = {
  active: 'bg-[rgb(var(--state-success-fg))]',
  on_leave: 'bg-[rgb(var(--text-tertiary))]',
  suspended: 'bg-[rgb(var(--state-danger-border))]',
  terminated: 'bg-[rgb(var(--text-tertiary))]',
  retired: 'bg-[rgb(var(--state-info-fg))]',
  resigned: 'bg-[rgb(var(--state-warning-fg))]',
}

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
}

const staggerChildren = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

interface KnownPerson {
  email?: string
  name?: string
}

/**
 * The server records the recorder's email as `changedByName`. Only a name is
 * shown: the email is matched against the people this page already has.
 */
function recorderName(changedBy: string | undefined, known: readonly KnownPerson[]): string | undefined {
  if (!changedBy) return undefined
  if (!changedBy.includes('@')) return changedBy
  const email = changedBy.toLowerCase()
  const name = known.find((person) => person.email?.toLowerCase() === email)?.name?.trim()
  return name && !name.includes('@') ? name : undefined
}

// ============================================================================
// TIMELINE ENTRY
// ============================================================================

function TimelineEntry({ entry, isLast, recordedBy }: { entry: EmploymentHistoryResponseDto; isLast: boolean; recordedBy?: string }) {
  const { t } = useTranslation('people')
  const dotColor = STATUS_TIMELINE_COLORS[entry.newStatus] || 'bg-[rgb(var(--text-tertiary))]'

  return (
    <div className="relative flex gap-4">
      {/* Timeline Line + Dot */}
      <div className="flex flex-col items-center">
        <div className={`w-3 h-3 rounded-full ${dotColor} ring-4 ring-[rgb(var(--background-primary))] flex-shrink-0 mt-1.5`} />
        {!isLast && (
          <div className="w-0.5 flex-1 bg-[rgb(var(--border-secondary))] mt-1" />
        )}
      </div>

      {/* Content */}
      <div className="pb-8 min-w-0 flex-1">
        <div className="p-4 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))]">
          {/* Status Transition */}
          <div className="flex items-center gap-2 flex-wrap">
            <StaffStatusBadge status={entry.previousStatus} />
            <ArrowRight className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
            <StaffStatusBadge status={entry.newStatus} />
          </div>

          {/* Details */}
          <div className="mt-3 space-y-1.5">
            {entry.reason && (
              <p className="text-sm text-[rgb(var(--text-secondary))]">
                <span className="font-medium">{t('employmentHistory.fields.reasonLabel')}</span> {entry.reason}
              </p>
            )}
            {entry.notes && (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{entry.notes}</p>
            )}
          </div>

          {/* Metadata */}
          <div className="flex items-center gap-4 mt-3 text-xs text-[rgb(var(--text-tertiary))]">
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {t('employmentHistory.effective', { date: formatDate(entry.effectiveDate) })}
            </span>
            <span>
              {recordedBy
                ? t('employmentHistory.recordedBy', { date: formatDate(entry.createdAt), name: recordedBy })
                : t('employmentHistory.recorded', { date: formatDate(entry.createdAt) })}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function EmploymentHistory({ staff }: { staff: StaffResponseDto }) {
  const { t } = useTranslation('people')
  const { data: history, isLoading, isError, refetch } = useStaffEmploymentHistory(staff.staffId)
  const canChange = useIsTenantAdmin()
  const me = useContext(ABACContext)?.user
  const [modalOpen, setModalOpen] = useState(false)

  const newestFirst = useMemo(() => [...(history ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [history])
  const known: KnownPerson[] = [
    { email: me?.email, name: me?.name },
    { email: staff.email, name: `${staff.firstName} ${staff.lastSurname}` },
  ]

  return (
    <motion.div
      variants={staggerChildren}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Header */}
      <motion.div variants={fadeInUp} className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('tabs.employmentHistory')}</h3>
          <p className="text-sm text-[rgb(var(--text-tertiary))] mt-1">
            {t('employmentHistory.description')}
          </p>
        </div>
        {canChange && (
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] rounded-lg hover:bg-[rgb(var(--tint-pressed))] transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            {t('actions.updateStatus')}
          </button>
        )}
      </motion.div>

      {/* Timeline */}
      <motion.div variants={fadeInUp}>
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex gap-4">
                <div className="w-3 h-3 rounded-full bg-[rgb(var(--background-secondary))] mt-1.5" />
                <div className="flex-1 h-24 bg-[rgb(var(--background-secondary))] rounded-xl" />
              </div>
            ))}
          </div>
        ) : isError && !history ? (
          <SectionLoadFailed onRetry={() => void refetch()} />
        ) : newestFirst.length === 0 ? (
          <div className="text-center py-16 bg-[rgb(var(--background-secondary))] rounded-xl border-2 border-dashed border-[rgb(var(--border-secondary))]">
            <History className="w-12 h-12 mx-auto mb-4 text-[rgb(var(--text-tertiary))] opacity-40" />
            <h4 className="font-medium text-[rgb(var(--text-secondary))] mb-2">{t('employmentHistory.emptyTitle')}</h4>
            <p className="text-sm text-[rgb(var(--text-tertiary))] max-w-sm mx-auto">
              {t('employmentHistory.emptyDescription')}
            </p>
          </div>
        ) : (
          <div>
            {newestFirst.map((entry, index) => (
              <TimelineEntry
                key={entry.historyId}
                entry={entry}
                isLast={index === newestFirst.length - 1}
                recordedBy={recorderName(entry.changedByName, known)}
              />
            ))}
          </div>
        )}
      </motion.div>

      {modalOpen && <EmploymentStatusDialog staff={staff} onClose={() => setModalOpen(false)} />}
    </motion.div>
  )
}
