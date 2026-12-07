/**
 * The phone's ⋯ sheet (P-5 board 3, R4-1): the marks the P / A / L control
 * leaves out, Excused (absent with permission, counted apart) and Remote
 * (joined from home, counts as present), and a note. Opened from a row's ⋯
 * or by tapping the student's name. Choosing a mark closes the sheet.
 */
import { Button, GroupedList, ListRow, Sheet, Textarea } from '@edforge/ui'
import { EXCUSE_TYPES } from '../../../../attendance/roster/excuseTypes'
import { ROLL_MORE } from '../../../../attendance/attendanceStatus'
import type { RollCall } from './useRollCall'
import { moreAllowed, moreChoice, rollMoreTitle } from './roll-more'

type Translate = (key: string, values?: Record<string, unknown>) => string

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
      title={student ? rollMoreTitle(student.name, student.roll, t) : undefined}
      padded={false}
      footer={
        <Button size="lg" className="w-full" onClick={onClose}>
          {t('p5.roll.more.done')}
        </Button>
      }
    >
      {student && entry && (
        <div className="flex flex-col gap-5 pb-2 pt-3">
          <GroupedList
            variant="plain"
            aria-label={t('p5.roll.more.label', { name: student.name })}
            footer={lock ? t('attendance.phone.lockedMeta', { where: lock.where || t('classrooms.progress.roll.anotherClassroom'), status: t(`attendance.status.${lock.status}.label`) }) : undefined}
          >
            {ROLL_MORE.map((s) => {
              const on = entry.status === s
              const blocked = roll.readOnly || !moreAllowed(s, !!lock)
              return (
                <ListRow
                  key={s}
                  title={t(`attendance.status.${s}.label`)}
                  subtitle={t(`p5.roll.more.${s}`)}
                  leading={
                    <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg border-2 border-[rgb(var(--tint)/0.4)] text-sm font-bold text-[rgb(var(--tint-ink))]">
                      {t(`attendance.status.${s}.short`)}
                    </span>
                  }
                  accessory="check"
                  selected={on}
                  disabled={blocked && !on}
                  onPress={() => {
                    if (blocked) return
                    roll.choose(student.studentId, moreChoice(entry.status, s))
                    onClose()
                  }}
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
              {t('p5.roll.more.note')}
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
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('p5.roll.more.noteHint')}</span>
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
