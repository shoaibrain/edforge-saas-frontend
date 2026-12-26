/**
 * Someone else saved this day first: what each of those students is marked now,
 * beside what is marked here, and the two ways on.
 */
import { Button } from '@edforge/ui'
import type { RollEntry } from '../../../../../lib/progress-steps'
import type { RollCall } from './useRollCall'

export function ConflictNotice({ roll, onSaveMine, t }: { roll: RollCall; onSaveMine: () => void; t: (key: string, values?: Record<string, unknown>) => string }) {
  const word = (e: RollEntry) => {
    if (!e.status) return t('classrooms.progress.roll.notMarked')
    const label = t(`attendance.status.${e.status}.label`)
    return e.reason ? `${label} (${t(`classrooms.progress.roll.reason.${e.reason}`)})` : label
  }
  return (
    <span className="flex min-w-0 flex-col items-start gap-2">
      {t('classrooms.progress.roll.conflict', { count: roll.conflicts.length, names: roll.conflicts.map(roll.nameOf).join(', ') })}
      <span className="flex flex-col">
        {roll.conflictRows.map((r) => (
          <span key={r.studentId} className="font-semibold">
            {t('classrooms.progress.roll.conflictRow', { name: r.name, theirs: word(r.theirs), mine: word(r.mine) })}
          </span>
        ))}
      </span>
      <span className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={roll.useTheirs}>{t('classrooms.progress.roll.useTheirs')}</Button>
        <Button variant="outline" size="sm" onClick={onSaveMine}>{t('classrooms.progress.roll.saveMine')}</Button>
      </span>
    </span>
  )
}
