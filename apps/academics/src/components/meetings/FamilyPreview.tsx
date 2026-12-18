/**
 * The card exactly as a family gets it in their class stream: the day, the
 * school's note, and one teacher's times as boxes to tap.
 */
import { Avatar } from '@edforge/ui'
import { toMinutes, type Column, type Day } from './meetings-model'
import { TimeStrip } from './MeetingBoard'
import { useMeetingsText } from './meetingsText'
import type { TeacherFace } from './useMeetings'

export function FamilyPreview({ day, column, teacher, preview }: { day: Day; column: Column | null; teacher: TeacherFace | null; preview?: boolean }) {
  const { m, clock, date } = useMeetingsText()
  const slots = column?.slots ?? []
  const from = slots.length ? toMinutes(slots[0].startTime) : null
  const to = slots.length ? toMinutes(slots[slots.length - 1].endTime) : null
  return (
    <figure aria-label={m('family.title')} className="m-0 max-w-lg rounded-2xl bg-[rgb(var(--background-secondary))] px-4.5 pb-1.5 pt-4 shadow-[var(--shadow-raised)]">
      {teacher && (
        <div className="mb-2.5 flex items-center gap-2">
          <Avatar name={teacher.name} photoUrl={teacher.photoUrl} personId={teacher.staffId ?? teacher.userId} size="sm" />
          <span className="flex flex-col">
            <b className="text-sm font-semibold">{teacher.name}</b>
            <small className="text-xs text-[rgb(var(--text-secondary))]">{m('family.to')}</small>
          </span>
        </div>
      )}
      <h3 className="m-0 text-phone-body font-semibold leading-6">{day.title}</h3>
      <p className="m-0 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{date(day.date)}</p>
      {day.notes && <p className="m-0 mt-1.5 text-sm leading-5">{day.notes}</p>}
      {column && slots.length > 0 && from != null && to != null && (
        <div className="mt-3">
          <TimeStrip column={column} preview={preview} />
          <div className="flex justify-between text-xs tabular-nums text-[rgb(var(--text-tertiary))]">
            <span>{clock(from)}</span>
            <span>{clock(to)}</span>
          </div>
        </div>
      )}
      <p className="m-0 border-t border-[rgb(var(--separator))] py-2.5 mt-3 text-sm font-medium text-[rgb(var(--tint-ink))]">
        {slots.length ? m('family.tap') : m('family.none')}
      </p>
    </figure>
  )
}
