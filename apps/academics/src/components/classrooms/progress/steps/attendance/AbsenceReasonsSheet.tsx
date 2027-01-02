/**
 * One sheet at Save that asks every missing absence reason at once (#717
 * CEO decision 4): a teacher marks A on as many rows as needed without a
 * sheet per tap, then answers the reasons together. The students listed are
 * fixed when the sheet opens, so a row does not jump away once answered.
 */
import { useState, type ReactNode } from 'react'
import { Avatar, Button, Sheet, cn, focusRing } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { EXCUSE_TYPES } from '../../../../attendance/roster/excuseTypes'
import type { RollCall } from './useRollCall'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface AbsenceReasonsSheetProps {
  /** The students to ask about; null while the sheet is shut. */
  ids: string[] | null
  onClose: () => void
  roll: RollCall
  /** The one-line counts shown above the button, as on the save bar. */
  summary: string
  saveLabel: string
  /** Someone else saved this day while the sheet was open: said here, where Save is. */
  conflict?: ReactNode
  onSave: () => void
  /** Opened from one row mid-roll: the button only closes, so a reason never saves the whole class. */
  doneLabel?: string
  t: Translate
}

export function AbsenceReasonsSheet({ ids: asked, onClose, roll, summary, saveLabel, conflict, onSave, doneLabel, t }: AbsenceReasonsSheetProps) {
  const open = asked !== null
  // Kept while the sheet closes, so its rows don't vanish under it.
  const [ids, setIds] = useState<string[]>([])
  if (asked && asked !== ids) setIds(asked)
  // Only an excuse has to say why; an absence may be saved without.
  const missing = ids.filter((id) => roll.needReasonIds.includes(id)).length
  const unexplained = ids.some((id) => !roll.entries[id]?.reason)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      closeOnBack
      title={t('attendance.phone.reasons.title')}
      description={missing > 0 ? t('attendance.phone.reasons.body', { count: missing }) : t('attendance.phone.reasons.optional')}
      footer={
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm font-semibold text-[rgb(var(--text-primary))]">{summary}</p>
          <Button size="lg" className="w-full" disabled={!doneLabel && (missing > 0 || !!conflict)} onClick={doneLabel ? onClose : onSave}>
            {doneLabel ?? (missing > 0 ? t('attendance.phone.reasons.remaining', { count: missing }) : unexplained && !conflict ? t('attendance.phone.reasons.saveWithout') : saveLabel)}
          </Button>
        </div>
      }
    >
      {conflict && <div role="alert" className="mb-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4 text-sm text-[rgb(var(--text-primary))]">{conflict}</div>}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {ids.map((id) => {
          const name = roll.nameOf(id)
          const entry = roll.entries[id]
          return (
            <li key={id} className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4">
              <div className="flex items-center gap-3">
                <Avatar decorative name={name} src={personPicture('student', id)} size="sm" className="ring-0" />
                <span className="min-w-0 flex-1 text-base font-semibold leading-snug text-[rgb(var(--text-primary))]">{name}</span>
                <span className="flex-none text-sm text-[rgb(var(--text-secondary))]">{t(`attendance.status.${entry?.status ?? 'absent'}.label`)}</span>
              </div>
              <div role="radiogroup" aria-label={t('classrooms.progress.roll.reasonFor', { name })} className="flex flex-wrap gap-2">
                {EXCUSE_TYPES.map((o) => {
                  const on = entry?.reason === o.value
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => roll.update(id, (e) => ({ ...e, reason: o.value }))}
                      className={cn(
                        'min-h-11 rounded-full border px-4 text-sm font-semibold leading-snug',
                        on
                          ? 'border-transparent bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                          : 'border-[rgb(var(--border-primary)/0.3)] bg-transparent text-[rgb(var(--text-primary))]',
                        focusRing,
                      )}
                    >
                      {t(`classrooms.progress.roll.reason.${o.value}`)}
                    </button>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}
