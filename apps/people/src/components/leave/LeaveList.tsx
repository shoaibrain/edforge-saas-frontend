/**
 * Leave rows: who, the type, the dates and working days, the state, and for a
 * waiting request an inline Approve (or Review, when someone is already away
 * on those days) and Turn down. A row opens the request in the quick look.
 */
import type { KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Avatar, cn, useMediaQuery } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { isHalfDay, leaveHue, leaveTypeKey, type LeaveRow } from '../../lib/people'
import { Chip } from '../people-ui/parts'
import { tonal } from '../people-ui/tones'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function LeaveList({ rows, selectedId, onOpen, onApprove, onReview, onTurnDown, busyId, canDecide, emptyText, onClear }: {
  rows: readonly LeaveRow[]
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
  const phone = useMediaQuery('(max-width: 767px)')
  const { formatRange, format } = useSchoolDate()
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
        {onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={onClear}>{t('staffList.empty.clear')}</button>}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      {/* Phone width: a card per request; Approve and Turn down under it. */}
      {phone ? (
      <ul className="divide-y divide-[rgb(var(--border-secondary))]" aria-label={t('leaveBoard.table.caption')}>
        {rows.map((r) => {
          const l = r.leave
          return (
            <li key={l.leaveId} className={cn('flex flex-col gap-2 px-4 py-3', selectedId === l.leaveId && 'bg-[rgb(var(--crayon-teal-soft)/0.45)]')}>
              <button type="button" className="flex min-h-11 flex-col items-start gap-1 text-left" onClick={() => onOpen(r)}>
                <b className="font-semibold text-[rgb(var(--text-primary))]">{l.staffName}</b>
                <span className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
                  <Chip hue={leaveHue(l.leaveType)}>{t(leaveTypeKey(l.leaveType, archetype))}</Chip>
                  {l.startDate === l.endDate ? format(l.startDate, 'monthDay') : formatRange(l.startDate, l.endDate, 'monthDay')}
                  <span>{t(`leaveBoard.state.${r.state}`)}</span>
                </span>
              </button>
              {canDecide && r.state === 'wait' && (
                <span className="flex gap-2">
                  <button type="button" className={cn(tonal(r.overlaps > 0 ? 'blue' : 'teal'), 'h-11 flex-1')} disabled={busyId === l.leaveId} onClick={() => (r.overlaps > 0 ? onReview(r) : onApprove(r))}>
                    {r.overlaps > 0 ? t('leaveBoard.do.review') : t('leaveBoard.do.approve')}
                  </button>
                  <button type="button" className={cn(tonal('red'), 'h-11 flex-1')} disabled={busyId === l.leaveId} onClick={() => onTurnDown(r)}>{t('leaveBoard.do.turnDown')}</button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm xl:min-w-0">
          <caption className="sr-only">{t('leaveBoard.table.caption')}</caption>
          <thead className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              <th className={TH}>{t('leaveBoard.table.who')}</th>
              <th className={TH}>{t('leaveBoard.table.leave')}</th>
              <th className={TH}>{t('leaveBoard.table.when')}</th>
              <th className={TH}>{t('leaveBoard.table.state')}</th>
              {canDecide && <th className={cn(TH, 'text-right')}><span className="sr-only">{t('leaveBoard.table.actions')}</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {rows.map((r) => {
              const l = r.leave
              const on = selectedId === l.leaveId
              const half = isHalfDay(l.durationType)
              return (
                <tr
                  key={l.leaveId}
                  data-row-id={l.leaveId}
                  tabIndex={0}
                  aria-selected={on}
                  onClick={() => onOpen(r)}
                  onKeyDown={(e) => onKey(e, r)}
                  className={cn(
                    'cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
                    on && 'bg-[rgb(var(--crayon-teal-soft)/0.45)] shadow-[inset_3px_0_0_rgb(var(--crayon-teal))]',
                  )}
                >
                  <td className={TD}>
                    <span className="flex items-center gap-3">
                      <Avatar name={l.staffName || '?'} src={avatarUrl('staff', l.staffId)} size="sm" />
                      <b className="font-semibold text-[rgb(var(--text-primary))]">{l.staffName}</b>
                    </span>
                  </td>
                  <td className={TD}>
                    <Chip hue={leaveHue(l.leaveType)}>{half ? t('today.halfDay', { what: t(leaveTypeKey(l.leaveType, archetype)) }) : t(leaveTypeKey(l.leaveType, archetype))}</Chip>
                  </td>
                  <td className={TD}>
                    <span className="block font-medium text-[rgb(var(--text-primary))]">{l.startDate === l.endDate ? format(l.startDate, 'monthDay') : formatRange(l.startDate, l.endDate, 'monthDay')}</span>
                    <span className="block text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.table.days', { count: r.days, n: localDigits(r.days, i18n.language) })}</span>
                  </td>
                  <td className={TD}>
                    {r.state === 'wait' && (
                      <span className="flex flex-col">
                        <span className="font-semibold text-[rgb(var(--crayon-gold-ink))]">{t('leaveBoard.state.wait')}</span>
                        {r.overlaps > 0 && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.table.overlaps', { count: r.overlaps })}</span>}
                      </span>
                    )}
                    {r.state === 'away' && <Chip hue="blue">{t('leaveBoard.state.away')}</Chip>}
                    {r.state === 'ok' && <Chip hue="teal">{t('leaveBoard.state.ok')}</Chip>}
                    {r.state === 'taken' && <span className="text-[rgb(var(--text-secondary))]">{t('leaveBoard.state.taken')}</span>}
                    {r.state === 'no' && <Chip hue="muted">{t('leaveBoard.state.no')}</Chip>}
                    {r.state === 'cancelled' && <span className="text-[rgb(var(--text-tertiary))]">{t('leaveBoard.state.cancelled')}</span>}
                  </td>
                  {canDecide && (
                    <td className={cn(TD, 'text-right')} onClick={(e) => e.stopPropagation()}>
                      {r.state === 'wait' && (
                        <span className="inline-flex gap-2">
                          {r.overlaps > 0 ? (
                            <button type="button" className={tonal('blue')} onClick={() => onReview(r)}>{t('leaveBoard.do.review')}</button>
                          ) : (
                            <button type="button" className={tonal('teal')} disabled={busyId === l.leaveId} onClick={() => onApprove(r)} aria-label={t('leaveBoard.do.approveFor', { name: l.staffName })}>
                              {t('leaveBoard.do.approve')}
                            </button>
                          )}
                          <button type="button" className={tonal('red')} disabled={busyId === l.leaveId} onClick={() => onTurnDown(r)} aria-label={t('leaveBoard.do.turnDownFor', { name: l.staffName })}>
                            {t('leaveBoard.do.turnDown')}
                          </button>
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}
