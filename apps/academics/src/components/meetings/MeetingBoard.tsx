/**
 * The afternoon as it will happen, room by room: each teacher a column of
 * their own times drawn to scale against the clock. Booked times carry the
 * child's face; free times show their start; the space between two sets is a
 * break. On a phone each teacher is a row with the stream's strip of times.
 */
import type { ReactNode } from 'react'
import { Avatar, cn } from '@edforge/ui'
import { boardSpan, breaksOf, toMinutes, type Column } from './meetings-model'
import { useMeetingsText } from './meetingsText'
import type { ChildFace, TeacherFace } from './useMeetings'

export interface GhostTimes {
  teacherUserId: string
  starts: number[]
  length: number
}

interface BoardProps {
  columns: Column[]
  teachers: Map<string, TeacherFace>
  children: Map<string, ChildFace>
  /** Draft: every time drawn free, the counts are times not bookings. */
  preview?: boolean
  closed?: boolean
  /** Times being set in the open-times panel, drawn dashed in their column. */
  ghost?: GhostTimes | null
  /** A column for a teacher with no times yet (the one the panel is opening). */
  extra?: string | null
  onChild?: (studentId: string) => void
}

const SCALE = 3.4

function teacherOf(teachers: Map<string, TeacherFace>, userId: string): TeacherFace {
  return teachers.get(userId) ?? { userId, name: '—', first: '—', staffId: null, photoUrl: null }
}

export function MeetingBoard({ columns, teachers, children, preview, closed, ghost, extra, onChild }: BoardProps) {
  const { m, n, short, clock } = useMeetingsText()
  const cols: Column[] = [...columns]
  const ghostId = ghost?.teacherUserId ?? extra ?? null
  if (ghostId && !cols.some((c) => c.teacherUserId === ghostId)) {
    cols.unshift({ teacherUserId: ghostId, location: null, slots: [], booked: 0, attended: 0, noShow: 0 })
  }
  const extraTimes = ghost ? ghost.starts.flatMap((s) => [s, s + ghost.length]) : []
  const span = boardSpan(cols.flatMap((c) => c.slots), extraTimes)
  const height = Math.round((span.to - span.from) * SCALE)
  const y = (min: number) => Math.round((min - span.from) * SCALE)
  const marks: number[] = []
  for (let t = span.from; t <= span.to; t += 30) marks.push(t)

  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <div
        role="group"
        aria-label={m('title')}
        className="grid gap-x-2.5 rounded-2xl bg-[rgb(var(--background-secondary))] py-3.5 pe-3.5 ps-2 shadow-[var(--shadow-raised)]"
        style={{ gridTemplateColumns: `56px repeat(${cols.length}, minmax(150px, 1fr))` }}
      >
        <div aria-hidden="true" className="row-span-2 grid grid-rows-subgrid">
          <div />
          <div className="relative" style={{ height }}>
            {marks.map((t, i) => (
              <span
                key={t}
                className={cn(
                  'absolute end-0.5 whitespace-nowrap text-xs tabular-nums text-[rgb(var(--text-tertiary))]',
                  i === 0 ? '' : i === marks.length - 1 ? '-translate-y-full' : '-translate-y-1/2',
                )}
                style={{ top: y(t) }}
              >
                {i === 0 || i === marks.length - 1 ? clock(t) : short(t)}
              </span>
            ))}
          </div>
        </div>
        {cols.map((c) => {
          const who = teacherOf(teachers, c.teacherUserId)
          const isGhost = ghost?.teacherUserId === c.teacherUserId
          const count = isGhost
            ? m('col.opening', { count: n(ghost.starts.length) })
            : c.slots.length === 0
              ? m('col.none')
              : preview
                ? m('col.times', { count: n(c.slots.length) })
                : closed
                  ? m('col.came', { came: n(c.attended) })
                  : m('col.booked', { booked: n(c.booked), times: n(c.slots.length) })
          const breaks = breaksOf(c.slots)
          return (
            <div key={c.teacherUserId} role="group" aria-label={[who.name, c.location].filter(Boolean).join(', ')} className="row-span-2 grid min-w-0 grid-rows-subgrid">
              <div className="flex min-w-0 items-start gap-2 pb-3">
                <Avatar name={who.name} photoUrl={who.photoUrl} personId={who.staffId ?? who.userId} size="sm" />
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm font-semibold leading-5">{who.name}</b>
                  {c.location && <small className="truncate text-xs text-[rgb(var(--text-secondary))]">{c.location}</small>}
                  <small className={cn('mt-0.5 text-xs font-medium', isGhost ? 'text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]')}>{count}</small>
                </span>
              </div>
              <div className="relative" style={{ height }}>
                {marks.slice(1, -1).map((t) => (
                  <i key={t} aria-hidden="true" className="absolute inset-x-0 h-0 border-t border-dashed border-[rgb(var(--separator))]" style={{ top: y(t) }} />
                ))}
                {breaks.map((b) => (
                  <span
                    key={`b${b.from}`}
                    className="absolute inset-x-0 flex items-center justify-center text-xs text-[rgb(var(--text-secondary))]"
                    style={{ top: y(b.from), height: y(b.to) - y(b.from) }}
                  >
                    {m('break')}
                  </span>
                ))}
                {c.slots.map((s) => {
                  const start = toMinutes(s.startTime)
                  const style = { top: y(start), height: y(toMinutes(s.endTime)) - y(start) - 3 }
                  const kid = s.bookedStudentId ? children.get(s.bookedStudentId) : undefined
                  if (s.booked && !preview) {
                    const no = s.outcome === 'no_show'
                    const grade = kid?.grade ? m('gradeOf', { grade: kid.grade }) : ''
                    return (
                      <button
                        key={s.slotId}
                        type="button"
                        onClick={() => s.bookedStudentId && onChild?.(s.bookedStudentId)}
                        aria-label={[clock(start), kid?.name ?? '', grade, no ? m('didntCome') : ''].filter(Boolean).join(', ')}
                        className={cn(
                          'absolute inset-x-0 flex items-center gap-1.5 overflow-hidden rounded-lg border-0 pe-2 ps-1.5 text-start text-phone-footnote leading-4 text-[rgb(var(--text-primary))]',
                          no
                            ? 'bg-transparent text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_1px_rgb(var(--separator))]'
                            : 'bg-[rgb(var(--background-tertiary))] hover:bg-[rgb(var(--background-elevated))]',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                        )}
                        style={style}
                      >
                        <Avatar name={kid?.name} personKind="student" personId={s.bookedStudentId} size="xs" className={cn('shrink-0', no && 'opacity-50 grayscale')} />
                        <span className="min-w-0 truncate font-medium">
                          {kid?.first ?? ''} {kid?.grade && <em className="not-italic text-[rgb(var(--text-secondary))]">{kid.grade}</em>}
                        </span>
                        {no && <span className="ms-auto shrink-0 text-xs">{m('didntCome')}</span>}
                      </button>
                    )
                  }
                  return (
                    <span
                      key={s.slotId}
                      role="img"
                      aria-label={m('freeAt', { time: clock(start) })}
                      className="absolute inset-x-0 flex items-center rounded-lg ps-2.5 text-xs tabular-nums text-[rgb(var(--text-tertiary))] shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]"
                      style={style}
                    >
                      {short(start)}
                    </span>
                  )
                })}
                {isGhost &&
                  ghost.starts.map((s) => (
                    <span
                      key={`g${s}`}
                      aria-hidden="true"
                      className="absolute inset-x-0 flex items-center rounded-lg bg-[rgb(var(--tint-soft)/0.5)] ps-2.5 text-xs font-semibold tabular-nums text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]"
                      style={{ top: y(s), height: Math.round(ghost.length * SCALE) - 3 }}
                    >
                      {short(s)}
                    </span>
                  ))}
                {!isGhost && c.slots.length === 0 && (
                  <div className="absolute inset-0 rounded-xl shadow-[inset_0_0_0_1.5px_rgb(var(--separator))]" aria-hidden="true" />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Phone: each teacher a row with the class stream's strip of times. */
export function MeetingRows({
  columns,
  teachers,
  preview,
  closed,
  trailing,
}: Pick<BoardProps, 'columns' | 'teachers' | 'preview' | 'closed'> & { trailing?: (c: Column) => ReactNode }) {
  const { m, n, clock } = useMeetingsText()
  return (
    <ul role="list" className="m-0 list-none divide-y divide-[rgb(var(--separator))] rounded-2xl bg-[rgb(var(--background-secondary))] p-0 shadow-[var(--shadow-raised)]">
      {columns.map((c) => {
        const who = teacherOf(teachers, c.teacherUserId)
        const first = c.slots[0]
        const last = c.slots[c.slots.length - 1]
        const line =
          c.slots.length === 0
            ? m('col.none')
            : preview
              ? `${m('col.times', { count: n(c.slots.length) })} · ${m('when', { from: clock(toMinutes(first.startTime)), to: clock(toMinutes(last.endTime)) })}`
              : closed
                ? `${m('col.came', { came: n(c.attended) })} · ${n(c.noShow)} ${m('didntCome').toLowerCase()}`
                : m('col.booked', { booked: n(c.booked), times: n(c.slots.length) })
        return (
          <li key={c.teacherUserId} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={who.name} photoUrl={who.photoUrl} personId={who.staffId ?? who.userId} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <b className="truncate text-phone-subhead font-semibold">{who.name}</b>
                {c.location && <span className="truncate text-xs text-[rgb(var(--text-secondary))]">{c.location}</span>}
              </div>
              {c.slots.length > 0 && <TimeStrip column={c} preview={preview} />}
              <span className="text-xs text-[rgb(var(--text-secondary))]">{line}</span>
            </div>
            {trailing?.(c)}
          </li>
        )
      })}
    </ul>
  )
}

export function TimeStrip({ column, preview }: { column: Pick<Column, 'slots'>; preview?: boolean }) {
  return (
    <div aria-hidden="true" className="my-1.5 grid auto-cols-fr grid-flow-col gap-0.75">
      {column.slots.map((s) => (
        <i
          key={s.slotId}
          className={cn(
            'block h-5.5 rounded',
            s.booked && !preview
              ? s.outcome === 'no_show'
                ? 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]'
                : 'bg-[rgb(var(--text-tertiary)/0.45)]'
              : 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
          )}
        />
      ))}
    </div>
  )
}
