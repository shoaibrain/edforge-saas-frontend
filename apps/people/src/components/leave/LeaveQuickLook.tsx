/**
 * One leave request at a glance: who, the type, the dates in the school's
 * calendar and the working days, why, who else is away then, and the answer
 * (Approve with a note, Turn down with a reason, or Cancel approved leave).
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Button, QuickLookPanel } from '@edforge/ui'
import { Field, Textarea } from '@edforge/ui/forms'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { covers, isHalfDay, leaveHue, leaveTypeKey, type LeaveRow } from '../../lib/people'
import { Chip, PersonCell } from '../people-ui/parts'

export function LeaveQuickLook({ row, others, canDecide, busy, onClose, returnFocus, onApprove, onTurnDown, onCancel, onOpenPerson, person, startTurningDown = false }: {
  row: LeaveRow
  /** Approved leave of other people that overlaps this request. */
  others: readonly LeaveRequestResponseDto[]
  canDecide: boolean
  busy: boolean
  onClose: () => void
  returnFocus: () => void
  onApprove: (note: string) => void
  onTurnDown: (reason: string) => void
  onCancel: (reason: string) => void
  onOpenPerson: () => void
  person?: Parameters<typeof PersonCell>[0]['row']
  /** Opened from a row's Turn down: start at the reason. */
  startTurningDown?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const [mode, setMode] = useState<'view' | 'turnDown' | 'cancel'>(startTurningDown && row.state === 'wait' ? 'turnDown' : 'view')
  const [text, setText] = useState('')
  const l = row.leave
  const type = t(leaveTypeKey(l.leaveType, archetype))
  return (
    <QuickLookPanel
      label={t('leaveBoard.look.label')}
      onClose={onClose}
      closeLabel={t('staffLook.close')}
      returnFocus={returnFocus}
      top={
        <>
          {person ? <PersonCell row={person} size="lg" /> : <b className="text-lg text-[rgb(var(--text-primary))]">{l.staffName}</b>}
          <span className="flex flex-wrap items-center gap-2">
            <Chip hue={leaveHue(l.leaveType)}>{isHalfDay(l.durationType) ? t('today.halfDay', { what: type }) : type}</Chip>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.table.days', { count: row.days, n: localDigits(row.days, i18n.language) })}</span>
          </span>
        </>
      }
      actions={
        canDecide && mode === 'view' ? (
          row.state === 'wait' ? (
            <>
              <Button className="flex-1" isLoading={busy} onClick={() => onApprove(text.trim())}>{t('leaveBoard.do.approve')}</Button>
              <Button variant="outline" onClick={() => setMode('turnDown')}>{t('leaveBoard.do.turnDown')}</Button>
            </>
          ) : row.state === 'ok' || row.state === 'away' ? (
            <Button variant="outline" onClick={() => setMode('cancel')}>{t('leaveBoard.do.cancel')}</Button>
          ) : undefined
        ) : canDecide && mode !== 'view' ? (
          <>
            <Button variant="danger" className="flex-1" isLoading={busy} disabled={!text.trim()} onClick={() => (mode === 'turnDown' ? onTurnDown(text.trim()) : onCancel(text.trim()))}>
              {mode === 'turnDown' ? t('leaveBoard.do.turnDown') : t('leaveBoard.do.cancelConfirm')}
            </Button>
            <Button variant="outline" onClick={() => { setMode('view'); setText('') }}>{t('leaveBoard.do.back')}</Button>
          </>
        ) : undefined
      }
      footer={<button type="button" className="self-start text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={onOpenPerson}>{t('staffLook.openProfile')}</button>}
    >
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.when')}</dt>
          <dd className="text-right text-[rgb(var(--text-primary))]">{l.startDate === l.endDate ? format(l.startDate, 'medium', { secondary: true }) : formatRange(l.startDate, l.endDate, 'medium', { secondary: true })}</dd>
        </div>
        {l.reason && (
          <div className="flex justify-between gap-3">
            <dt className="text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.why')}</dt>
            <dd className="text-right text-[rgb(var(--text-primary))]">{l.reason}</dd>
          </div>
        )}
        {l.approvedByName && (
          <div className="flex justify-between gap-3">
            <dt className="text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.decidedBy')}</dt>
            <dd className="text-right text-[rgb(var(--text-primary))]">{l.approvedByName}</dd>
          </div>
        )}
        {l.rejectionReason && (
          <div className="flex justify-between gap-3">
            <dt className="text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.turnedDown')}</dt>
            <dd className="text-right text-[rgb(var(--text-primary))]">{l.rejectionReason}</dd>
          </div>
        )}
      </dl>

      <section aria-label={t('leaveBoard.look.alsoAway')}>
        <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.alsoAway')}</h3>
        {others.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.nobodyElse')}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {others.map((o) => (
              <li key={o.leaveId} className="flex justify-between gap-3">
                <span className="text-[rgb(var(--text-primary))]">{o.staffName}</span>
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{covers(o, l.startDate) && covers(o, l.endDate) ? t('leaveBoard.look.allDays') : formatRange(o.startDate, o.endDate, 'monthDay')}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.coverHint')}</p>
      </section>

      {canDecide && (row.state === 'wait' || mode !== 'view') && (
        <Field label={mode === 'turnDown' ? t('leaveBoard.look.reason') : mode === 'cancel' ? t('leaveBoard.look.cancelReason') : t('leaveBoard.look.note')} optionalText={mode === 'view' ? undefined : ''} required={mode !== 'view'} controlId="leave-note">
          <Textarea id="leave-note" rows={2} autoFocus={mode !== 'view'} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
    </QuickLookPanel>
  )
}
