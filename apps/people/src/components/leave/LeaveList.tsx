/**
 * Leave rows (desktop and tablet): who, the type, the dates and working days,
 * the state, and for a waiting request an inline Approve (or Review, when
 * someone is already away on those days) and Turn down. A row opens the
 * request in the quick look. Phones use PhoneLeave.
 */
import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Avatar, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { isHalfDay, leaveTypeKey, type LeaveRow } from '../../lib/people'
import { Chip } from '../people-ui/parts'
import { daysAgo } from '../staff-list/quick-action'
import { tonal } from '../people-ui/tones'

const TH = 'h-auto px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'
const OUTLINE = 'inline-flex h-8 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-50'

export function LeaveList({ rows, selectedId, onOpen, onApprove, onReview, onTurnDown, busyId, canDecide, emptyText, onClear, classesOf, today, footer }: {
  rows: readonly LeaveRow[]
  /** Classrooms the person teaches; null when they don't teach. */
  classesOf: (staffId: string) => number | null
  today: string
  footer: ReactNode
  selectedId?: string
  onOpen: (row: LeaveRow) => void
  onApprove: (row: LeaveRow) => void
  onReview: (row: LeaveRow) => void
  onTurnDown: (row: LeaveRow) => void
  busyId?: string
  canDecide: boolean
  emptyText: string
  onClear?: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const { formatRange, format, calendar } = useSchoolDate()
  const bs = calendar === 'bikram_sambat'
  const range = (a: string, b: string, o?: { calendar: 'gregorian' }) => (a === b ? format(a, 'monthDay', o) : formatRange(a, b, 'monthDay', o))
  const archetype = useTenantContext().archetype ?? null
  const onKey = (e: KeyboardEvent<HTMLElement>, r: LeaveRow) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onOpen(r)
    }
  }
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p className="font-semibold text-[rgb(var(--text-primary))]">{emptyText}</p>
        {onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={onClear}>{t('staffList.empty.clear')}</button>}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <Table className="min-w-max xl:min-w-0">
          <caption className="sr-only">{t('leaveBoard.table.caption')}</caption>
          <TableHeader className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              <TableHead className={TH}>{t('leaveBoard.table.person')}</TableHead>
              <TableHead className={TH}>{t('leaveBoard.table.when')}</TableHead>
              <TableHead className={TH}>{t('leaveBoard.table.type')}</TableHead>
              <TableHead className={TH}>{t('leaveBoard.table.classes')}</TableHead>
              <TableHead className={cn(TH, 'text-right')}>{t('leaveBoard.table.answer')}</TableHead>
            </tr>
          </TableHeader>
          <TableBody className="divide-y divide-[rgb(var(--border-secondary))]">
            {rows.map((r) => {
              const l = r.leave
              const on = selectedId === l.leaveId
              const half = isHalfDay(l.durationType)
              const rooms = classesOf(l.staffId)
              const days = t('leaveBoard.table.days', { count: r.days, n: localDigits(r.days, i18n.language) })
              return (
                <TableRow
                  key={l.leaveId}
                  data-row-id={l.leaveId}
                  aria-selected={on}
                  onClick={() => onOpen(r)}
                  onKeyDown={(e) => onKey(e, r)}
                  className={cn(
                    'border-0 hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                    on && 'bg-[rgb(var(--tint-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--tint))]',
                  )}
                >
                  <TableCell className={cn(TD, 'max-w-64')}>
                    <span className="flex items-center gap-3">
                      <Avatar name={l.staffName || '?'} src={avatarUrl('staff', l.staffId)} size="sm" />
                      <span className="min-w-0">
                        <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{l.staffName}</b>
                        {l.reason && <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">“{l.reason}”</span>}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className={TD}>
                    <span className="block text-[rgb(var(--text-primary))]">{range(l.startDate, l.endDate)}</span>
                    <span className="block text-xs text-[rgb(var(--text-tertiary))]">{bs ? `${range(l.startDate, l.endDate, { calendar: 'gregorian' })} · ${days}` : days}</span>
                  </TableCell>
                  <TableCell className={TD}>
                    <Chip tone="neutral">{half ? t('today.halfDay', { what: t(leaveTypeKey(l.leaveType, archetype)) }) : t(leaveTypeKey(l.leaveType, archetype))}</Chip>
                  </TableCell>
                  <TableCell className={cn(TD, 'text-xs text-[rgb(var(--text-secondary))]')}>
                    {rooms === null ? t('leaveBoard.table.notTeacher') : rooms === 0 ? t('staffList.row.noClassroom') : t('leaveBoard.table.rooms', { count: rooms, n: localDigits(rooms, i18n.language) })}
                  </TableCell>
                  <TableCell className={cn(TD, 'text-right')} onClick={(e) => e.stopPropagation()}>
                    <span className="inline-flex flex-col items-end gap-1">
                      {r.state === 'wait' && canDecide ? (
                        <span className="inline-flex gap-2">
                          {r.overlaps > 0 ? (
                            <button type="button" className={tonal('danger')} onClick={() => onReview(r)}>{t('leaveBoard.do.review')}</button>
                          ) : (
                            <>
                              <button type="button" className={tonal('action')} disabled={busyId === l.leaveId} onClick={() => onApprove(r)} aria-label={t('leaveBoard.do.approveFor', { name: l.staffName })}>
                                {t('leaveBoard.do.approve')}
                              </button>
                              <button type="button" className={OUTLINE} disabled={busyId === l.leaveId} onClick={() => onTurnDown(r)} aria-label={t('leaveBoard.do.turnDownFor', { name: l.staffName })}>
                                {t('leaveBoard.do.turnDown')}
                              </button>
                            </>
                          )}
                        </span>
                      ) : r.state === 'wait' ? (
                        <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('leaveBoard.state.wait')}</span>
                      ) : r.state === 'away' ? (
                        <Chip tone="neutral">{t('leaveBoard.state.away')}</Chip>
                      ) : r.state === 'ok' ? (
                        <Chip tone="success">{t('leaveBoard.state.ok')}</Chip>
                      ) : r.state === 'no' ? (
                        <Chip tone="neutral">{t('leaveBoard.state.no')}</Chip>
                      ) : (
                        <span className="text-[rgb(var(--text-secondary))]">{t(`leaveBoard.state.${r.state}`)}</span>
                      )}
                      {r.state === 'wait' && l.createdAt && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.table.asked', { when: daysAgo(t, l.createdAt, today, i18n.language) })}</span>}
                    </span>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      <div className="border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{footer}</div>
    </div>
  )
}
