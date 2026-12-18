/**
 * LeaveManagement Component
 *
 * Leave requests table with create/approve/reject/cancel actions.
 * Consumes existing backend endpoints (no new backend work). Per-row
 * actions only — no bulk affordances yet (a bulk approve/reject
 * backend doesn't exist).
 */

import { useState, useMemo } from 'react'
import type { ListSearch } from '@edforge/ui'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useConfirm } from '../people-ui/confirm'
import {
  CalendarDays,
  Plus,
  Check,
  X,
  Ban,
  Loader2,
  CalendarCheck2,
  CalendarX2,
  Hourglass,
  Download,
} from 'lucide-react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import {
  DataTable,
  StatusWord,
  listStateOf,
  useTableUrlState,
  type StatusWordTone,
  type TableSheet,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { useStaffLeaveRequests, useApproveLeave, useRejectLeave, useCancelLeave } from '../../hooks'
import { CreateLeaveModal } from './CreateLeaveModal'
import { formatDate } from '../../lib/utils'

// ============================================================================
// CONSTANTS
// ============================================================================

function leaveStatusTone(status: string): StatusWordTone {
  switch (status) {
    case 'approved':
    case 'completed':
      return 'success'
    case 'rejected':
      return 'danger'
    case 'pending':
      return 'warning'
    case 'in_progress':
      return 'info'
    case 'cancelled':
    default:
      return 'neutral'
  }
}

const STATUS_ORDER = ['pending', 'approved', 'in_progress', 'completed', 'rejected', 'cancelled']
function statusRank(status: string): number {
  const i = STATUS_ORDER.indexOf(status)
  return i === -1 ? STATUS_ORDER.length : i
}

const LEAVE_TYPE_LABELS: Record<string, string> = {
  annual: 'Annual',
  sick: 'Sick',
  personal: 'Personal',
  bereavement: 'Bereavement',
  maternity: 'Maternity',
  paternity: 'Paternity',
  family_medical: 'FMLA',
  jury_duty: 'Jury Duty',
  military: 'Military',
  professional_development: 'Prof. Dev.',
  sabbatical: 'Sabbatical',
  unpaid: 'Unpaid',
  other: 'Other',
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

// ============================================================================
// HELPERS
// ============================================================================

function formatDuration(request: LeaveRequestResponseDto, t: ReturnType<typeof useTranslation>['t']): string {
  if (request.totalDays) return t('leave.duration.days', { count: request.totalDays })
  if (request.totalHours) return t('leave.duration.hours', { count: request.totalHours })
  return '—'
}

function formatStatusLabel(status: string): string {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

// ============================================================================
// COMPONENT
// ============================================================================

export function LeaveManagement({
  staffId,
  staffName,
  canDecide = false,
}: {
  staffId: string
  staffName: string
  /**
   * Approve, turn down, cancel, request and export. The same rule as the
   * leave board's deciding (manage:staff: the Principal or a TenantAdmin); everyone else reads only.
   */
  canDecide?: boolean
}) {
  const { t } = useTranslation('people')
  const { askReason, sheet: reasonSheet } = useConfirm()
  const { data: requests, isLoading, isError, refetch } = useStaffLeaveRequests(staffId)
  const approveLeave = useApproveLeave()
  const rejectLeave = useRejectLeave()
  const cancelLeave = useCancelLeave()
  const [modalOpen, setModalOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const rows = useMemo<LeaveRequestResponseDto[]>(() => requests ?? [], [requests])

  // Leave balance summary
  const leaveSummary = useMemo(() => {
    if (rows.length === 0) return null
    const approved = rows.filter((r) => r.status === 'approved' || r.status === 'completed' || r.status === 'in_progress')
    const pending = rows.filter((r) => r.status === 'pending')
    const totalUsed = approved.reduce((sum, r) => sum + (r.totalDays || 0), 0)
    const totalPending = pending.reduce((sum, r) => sum + (r.totalDays || 0), 0)
    return { totalUsed, totalPending, pendingCount: pending.length, totalRequests: rows.length }
  }, [rows])

  const handleApprove = async (leaveId: string) => {
    setActionLoading(leaveId)
    try {
      await approveLeave.mutateAsync({ staffId, leaveId, data: {} })
      toast.success(t('leave.toasts.approved'))
    } catch {
      toast.error(t('leave.toasts.approveFailed'))
    } finally {
      setActionLoading(null)
    }
  }

  const handleReject = async (leaveId: string) => {
    const reason = await askReason({ title: t('common.phone.turnDownTitle', { name: staffName }), body: t('common.phone.turnDownBody'), reasonLabel: t('leaveBoard.look.reason'), confirmLabel: t('leaveBoard.do.turnDown'), tone: 'danger' })
    if (!reason) return

    setActionLoading(leaveId)
    try {
      await rejectLeave.mutateAsync({ staffId, leaveId, data: { rejectionReason: reason } })
      toast.success(t('leave.toasts.rejected'))
    } catch {
      toast.error(t('leave.toasts.rejectFailed'))
    } finally {
      setActionLoading(null)
    }
  }

  const handleCancel = async (leaveId: string) => {
    const reason = await askReason({ title: t('leaveBoard.do.cancelConfirm'), body: t('common.phone.cancelBody', { name: staffName }), reasonLabel: t('leaveBoard.look.cancelReason'), confirmLabel: t('leaveBoard.do.cancel'), cancelLabel: t('leaveBoard.do.back'), tone: 'danger' })
    if (!reason) return

    setActionLoading(leaveId)
    try {
      await cancelLeave.mutateAsync({ staffId, leaveId, data: { cancellationReason: reason } })
      toast.success(t('leave.toasts.cancelled'))
    } catch {
      toast.error(t('leave.toasts.cancelFailed'))
    } finally {
      setActionLoading(null)
    }
  }

  const typeLabel = (type: string) => t(`leave.types.${type}`, { defaultValue: LEAVE_TYPE_LABELS[type] ?? type })
  const statusLabel = (status: string) => t(`leave.status.${status}`, { defaultValue: formatStatusLabel(status) })
  const datesOf = (r: LeaveRequestResponseDto) => (r.startDate === r.endDate ? formatDate(r.startDate) : `${formatDate(r.startDate)} — ${formatDate(r.endDate)}`)
  const all = t('quickFilters.all')

  const statuses = useMemo(() => Array.from(new Set(rows.map((r) => r.status))).sort((a, b) => statusRank(a) - statusRank(b)), [rows])
  const types = useMemo(() => Array.from(new Set(rows.map((r) => r.leaveType))).sort(), [rows])

  const actions = (r: LeaveRequestResponseDto) => {
    if (actionLoading === r.leaveId) {
      return (
        <span className="inline-flex w-full justify-end">
          <Loader2 className="h-4 w-4 animate-spin text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
        </span>
      )
    }
    return (
      <span className="flex items-center justify-end gap-1">
        {r.status === 'pending' && (
          <>
            <button
              type="button"
              onClick={() => void handleApprove(r.leaveId)}
              className="rounded-md p-1.5 touch:p-3 text-[rgb(var(--text-tertiary))] transition-colors hover:bg-[rgb(var(--state-success-bg)/0.18)] hover:text-[rgb(var(--state-success-fg))]"
              title={t('leave.actions.approve')}
              aria-label={t('leave.actions.approve')}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleReject(r.leaveId)}
              className="rounded-md p-1.5 touch:p-3 text-[rgb(var(--text-tertiary))] transition-colors hover:bg-[rgb(var(--state-danger-bg)/0.18)] hover:text-[rgb(var(--state-danger-fg))]"
              title={t('leave.actions.reject')}
              aria-label={t('leave.actions.reject')}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}
        {(r.status === 'pending' || r.status === 'approved') && (
          <button
            type="button"
            onClick={() => void handleCancel(r.leaveId)}
            className="rounded-md p-1.5 touch:p-3 text-[rgb(var(--text-tertiary))] transition-colors hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]"
            title={t('actions.cancel')}
            aria-label={t('actions.cancel')}
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </span>
    )
  }

  const status = (r: LeaveRequestResponseDto) => <StatusWord tone={leaveStatusTone(r.status)} label={statusLabel(r.status)} />
  const sheet: TableSheet<LeaveRequestResponseDto> = {
    id: 'people.staff.leave',
    job: {
      brings: "One person's leave requests, newest first.",
      decides: 'Which waiting request to approve or turn down, which to cancel.',
      next: 'Answer from the row, or request leave for them.',
    },
    label: t('leave.list.label'),
    noun: t('leave.list.noun'),
    rowId: (r) => r.leaveId,
    lead: {
      id: 'dates',
      label: t('leave.table.dates'),
      name: datesOf,
      cell: (r) => <span className="tabular-nums text-[rgb(var(--text-primary))]">{datesOf(r)}</span>,
      sortKey: 'start',
      sortValue: (r) => r.startDate,
    },
    columns: [
      { id: 'type', label: t('drawer.type'), cell: (r) => typeLabel(r.leaveType) },
      { id: 'duration', label: t('leave.table.duration'), cell: (r) => <span className="tabular-nums">{formatDuration(r, t)}</span>, align: 'end', sortKey: 'days', sortValue: (r) => r.totalDays ?? r.totalHours ?? 0 },
      { id: 'status', label: t('tableHeaders.status'), cell: status },
      { id: 'reason', label: t('leave.table.reason'), cell: (r) => <span className="block max-w-[28ch] truncate">{r.reason || '—'}</span>, quiet: true, besideHidden: true },
    ],
    phone: { title: datesOf, sub: (r) => typeLabel(r.leaveType), value: status },
    search: { placeholder: t('leave.searchPlaceholder') },
    presets: statuses.length > 1 ? { key: 'status', all, choices: statuses.map((v) => ({ value: v, label: statusLabel(v) })) } : undefined,
    filters: types.length > 1 ? [{ key: 'type', label: t('drawer.type'), all, choices: types.map((v) => ({ value: v, label: typeLabel(v) })) }] : undefined,
    action: canDecide ? { id: 'answer', label: t('actions.actions'), cell: actions } : undefined,
    rowTap: 'none',
  }

  const [search, setSearch] = useState<ListSearch>({})
  const url = useTableUrlState(search, setSearch, sheet, { defaultSort: { key: 'start', dir: 'desc' } })
  const q = url.query.q?.trim().toLowerCase()
  const type = url.filter('type')
  const beforeStatus = rows.filter((r) => (!type || r.leaveType === type) && (!q || `${r.reason ?? ''} ${typeLabel(r.leaveType)}`.toLowerCase().includes(q)))
  const shown = url.preset ? beforeStatus.filter((r) => r.status === url.preset) : beforeStatus
  const counts = { '': beforeStatus.length, ...Object.fromEntries(statuses.map((v) => [v, beforeStatus.filter((r) => r.status === v).length])) }

  const exportCsv = () => {
    const head = [t('leave.table.dates'), t('drawer.type'), t('leave.table.duration'), t('tableHeaders.status'), t('leave.table.reason')]
    const body = shown.map((r) => [datesOf(r), typeLabel(r.leaveType), formatDuration(r, t), statusLabel(r.status), r.reason ?? ''])
    const csv = [head, ...body].map((line) => line.map(csvCell).join(',')).join('\n')
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = href
    link.download = `leave-${staffId}.csv`
    link.click()
    URL.revokeObjectURL(href)
  }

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
          <h3 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('leave.title')}</h3>
          <p className="text-sm text-[rgb(var(--text-tertiary))] mt-1">
            {t('leave.description')}
          </p>
        </div>
        {canDecide && (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] rounded-lg hover:bg-[rgb(var(--tint-pressed))] transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {t('leave.actions.request')}
        </button>
        )}
      </motion.div>

      {/* Leave Balance Summary */}
      {leaveSummary && (
        <motion.div variants={fadeInUp} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-secondary))] p-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[rgb(var(--state-info-bg)/0.18)]">
                <CalendarDays className="w-4 h-4 text-[rgb(var(--state-info-fg))]" />
              </div>
              <div>
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('leave.summary.totalRequests')}</p>
                <p className="text-lg font-bold text-[rgb(var(--text-primary))]">{leaveSummary.totalRequests}</p>
              </div>
            </div>
          </div>
          <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-secondary))] p-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[rgb(var(--state-success-bg)/0.18)]">
                <CalendarCheck2 className="w-4 h-4 text-[rgb(var(--state-success-fg))]" />
              </div>
              <div>
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('leave.summary.daysUsed')}</p>
                <p className="text-lg font-bold text-[rgb(var(--text-primary))]">{leaveSummary.totalUsed}</p>
              </div>
            </div>
          </div>
          <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-secondary))] p-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[rgb(var(--state-warning-bg)/0.18)]">
                <Hourglass className="w-4 h-4 text-[rgb(var(--state-warning-fg))]" />
              </div>
              <div>
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('leave.summary.pendingRequests')}</p>
                <p className="text-lg font-bold text-[rgb(var(--text-primary))]">{leaveSummary.pendingCount}</p>
              </div>
            </div>
          </div>
          <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-secondary))] p-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[rgb(var(--state-danger-bg)/0.18)]">
                <CalendarX2 className="w-4 h-4 text-[rgb(var(--state-danger-fg))]" />
              </div>
              <div>
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('leave.summary.daysPending')}</p>
                <p className="text-lg font-bold text-[rgb(var(--text-primary))]">{leaveSummary.totalPending}</p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Leave Requests Table */}
      <motion.div variants={fadeInUp}>
        <DataTable
          sheet={sheet}
          rows={shown}
          url={url}
          counts={sheet.presets ? counts : undefined}
          total={rows.length}
          state={listStateOf({ loading: isLoading, error: isError, count: shown.length, filtered: url.narrowed })}
          onRetry={() => void refetch()}
          more={canDecide ? [{ label: t('filters.exportCsv'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: exportCsv, disabled: shown.length === 0 }] : undefined}
        />
      </motion.div>

      {/* Create Leave Modal */}
      {canDecide && (
      <CreateLeaveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        staffId={staffId}
        staffName={staffName}
      />
      )}
      {reasonSheet}
    </motion.div>
  )
}
