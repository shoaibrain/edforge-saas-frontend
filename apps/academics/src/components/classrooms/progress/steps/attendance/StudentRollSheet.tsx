/**
 * Everything about one student's mark on a phone: the rarer statuses the
 * P / A / L control leaves out (excused, remote, half day, left early), the
 * reason, and a note. Opened by tapping the student's name.
 */
import { Button, GroupedList, ListRow, Sheet, Textarea } from '@edforge/ui'
import { EXCUSE_TYPES } from '../../../../attendance/roster/excuseTypes'
import { LOCK_ALLOWED, type RollStatus } from '../../../../../lib/progress-steps'
import type { RollCall } from './useRollCall'

type Translate = (key: string, values?: Record<string, unknown>) => string

const STATUSES: RollStatus[] = ['present', 'absent', 'late', 'excused', 'remote', 'half_day', 'early_departure']

export interface StudentRollSheetProps {
  studentId: string | null
  onClose: () => void
  roll: RollCall
  t: Translate
}

export function StudentRollSheet({ studentId, onClose, roll, t }: StudentRollSheetProps) {
  const student = studentId ? roll.students.find((s) => s.studentId === studentId) : undefined
  const entry = studentId ? roll.entries[studentId] : undefined
  const lock = studentId ? roll.locked.get(studentId) : undefined
  const asksReason = entry?.status === 'absent' || entry?.status === 'excused'

  return (
    <Sheet
      open={!!student}
      onClose={onClose}
      closeOnBack
      title={student?.name}
      description={student?.roll ? t('attendance.phone.roll', { roll: student.roll }) : undefined}
      padded={false}
      footer={
        <Button size="lg" className="w-full" onClick={onClose}>
          {t('attendance.phone.student.done')}
        </Button>
      }
    >
      {student && entry && (
        <div className="flex flex-col gap-5 pb-2 pt-3">
          <GroupedList variant="plain" header={t('attendance.phone.student.status')} footer={lock ? t('attendance.phone.lockedMeta', { where: lock.where || t('classrooms.progress.roll.anotherClassroom'), status: t(`attendance.status.${lock.status}.label`) }) : undefined}>
            {STATUSES.map((s) => {
              const blocked = roll.readOnly || (!!lock && !LOCK_ALLOWED.includes(s))
              return (
                <ListRow
                  key={s}
                  title={t(`attendance.status.${s}.label`)}
                  accessory="check"
                  selected={entry.status === s}
                  disabled={blocked && entry.status !== s}
                  onPress={() => roll.choose(student.studentId, s)}
                />
              )
            })}
          </GroupedList>

          {asksReason && (
            <GroupedList variant="plain" header={t('attendance.phone.student.reason')}>
              {EXCUSE_TYPES.map((o) => (
                <ListRow
                  key={o.value}
                  title={t(`classrooms.progress.roll.reason.${o.value}`)}
                  accessory="check"
                  selected={entry.reason === o.value}
                  disabled={roll.readOnly}
                  onPress={() => roll.update(student.studentId, (e) => ({ ...e, reason: o.value }))}
                />
              ))}
            </GroupedList>
          )}

          <div className="flex flex-col gap-1.5 px-4">
            <label htmlFor={`roll-note-${student.studentId}`} className="ef-hig-section-header text-xs font-semibold text-[rgb(var(--text-tertiary))]">
              {t('attendance.phone.student.note')}
            </label>
            <Textarea
              id={`roll-note-${student.studentId}`}
              value={entry.note}
              onChange={(e) => roll.update(student.studentId, (x) => ({ ...x, note: e.target.value }))}
              placeholder={t('classrooms.progress.roll.notePlaceholder')}
              disabled={roll.readOnly}
              maxLength={500}
              rows={2}
            />
          </div>

          {entry.status !== null && !roll.readOnly && roll.server.has(student.studentId) && (
            <GroupedList variant="plain" aria-label={t('attendance.phone.student.clear')}>
              <ListRow title={t('attendance.phone.student.clear')} destructive onPress={() => roll.choose(student.studentId, null)} />
            </GroupedList>
          )}
        </div>
      )}
    </Sheet>
  )
}
