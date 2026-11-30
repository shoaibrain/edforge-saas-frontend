import { ConfirmSheet } from '@edforge/ui'
import { longDate } from '../../../../../lib/school-date'
import type { RollCall } from './useRollCall'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The confirm before saved marks are cleared on the server, on every layout. */
export function ClearSheet({ roll, day, calendar, t }: { roll: RollCall; day: string; calendar: string; t: Translate }) {
  const ids = roll.clearing ?? []
  return (
    <ConfirmSheet
      open={roll.clearing !== null}
      title={t('classrooms.progress.roll.clearTitle', { count: ids.length })}
      body={t('classrooms.progress.roll.clearBody', { names: ids.map(roll.nameOf).join(', '), date: longDate(day, calendar) })}
      confirmLabel={t('classrooms.progress.roll.clearGo')}
      cancelLabel={t('classrooms.progress.roll.clearKeep')}
      tone="danger"
      busy={roll.clearBusy}
      onCancel={() => !roll.clearBusy && roll.setClearing(null)}
      onConfirm={() => void roll.clearAndSave(ids)}
    />
  )
}
