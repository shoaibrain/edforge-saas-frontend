import type { ReactNode } from 'react'
import { ChevronRight, MessageCircle } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { Avatar } from '../Avatar'
import { buttons, faint, muted } from './styles'
import { useLocalNumber } from './number'
import type { ExamRoutineDay, GradebookMark, MeetingDay, RegisterAbsence, RegisterSeat } from './types'

export interface AttendanceRegisterProps {
  /** Seats in bench order. */
  seats: RegisterSeat[]
  /** "34 of 36 here; 2 away". */
  label: string
  /** full: today's register under the line. compact: the small strip beside an earlier day. */
  size?: 'full' | 'compact'
  /** Seats per bench group (a gap after each). */
  groupSize?: number
}

/** The register as it was marked: a dot per seat, absences as red rings (never colour alone: ring, not fill). */
export function AttendanceRegister({ seats, label, size = 'full', groupSize = 6 }: AttendanceRegisterProps) {
  const full = size === 'full'
  return (
    <span
      role="img"
      aria-label={label}
      className={cn('flex', full ? 'mt-3 mb-1 flex-wrap gap-1.25' : 'shrink-0 gap-1')}
    >
      {seats.map((s, i) => {
        const away = s.attendanceEventCategory === 'absent'
        const late = s.attendanceEventCategory === 'late'
        return (
          <i
            key={s.studentUniqueId}
            data-seat={s.attendanceEventCategory}
            className={cn(
              'rounded-full',
              full ? 'size-2.25' : 'size-1.75',
              (i + 1) % groupSize === 0 && i < seats.length - 1 && (full ? 'me-1.75' : 'me-1.25'),
              away
                ? cn('bg-transparent ring-inset ring-[rgb(var(--state-danger-mark))]', full ? 'ring-2' : 'ring-[1.5px]')
                : late
                  ? 'bg-[rgb(var(--state-warning-mark))]'
                  : s.attendanceEventCategory === 'unmarked'
                    ? 'bg-transparent ring-1 ring-inset ring-[rgb(var(--separator))]'
                    : cn('bg-[rgb(var(--state-neutral-mark))]', full ? 'opacity-50' : 'opacity-45'),
            )}
          />
        )
      })}
    </span>
  )
}

export interface AbsenceListProps {
  absences: RegisterAbsence[]
  /** "Both families were told in the app at 9:40 AM." */
  note?: ReactNode
  noteIcon?: ReactNode
}

/** Who was away and why, under the register. Names only for readers allowed to see them. */
export function AbsenceList({ absences, note, noteIcon }: AbsenceListProps) {
  return (
    <div className="mt-2">
      {absences.map((a) => (
        <div key={a.studentUniqueId} className="flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-2.5">
          <Avatar size="sm" name={a.name} src={a.avatarSrc} decorative />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-primary))]">{a.name}</span>
            <span className={cn('text-xs leading-4', a.tone === 'warning' ? 'text-[rgb(var(--state-warning-fg))]' : muted)}>
              {a.attendanceEventReason}
            </span>
          </span>
          {a.action &&
            (a.action.href ? (
              <a
                href={a.action.href}
                onClick={(e) => {
                  e.preventDefault()
                  a.action!.onSelect()
                }}
                className={cn(buttons.job, 'text-inherit no-underline')}
              >
                {a.action.label}
                <ChevronRight className="size-5" aria-hidden="true" />
              </a>
            ) : (
              <button type="button" onClick={a.action.onSelect} className={buttons.job}>
                <MessageCircle className="size-5" aria-hidden="true" />
                {a.action.label}
              </button>
            ))}
        </div>
      ))}
      {note && (
        <p className={cn('mt-1.5 mb-0 flex items-center gap-1.5 text-xs leading-4', muted)}>
          {noteIcon}
          {note}
        </p>
      )}
    </div>
  )
}

export interface MarksDotPlotProps {
  marks: GradebookMark[]
  /** `GradebookEntry.maxPoints`. */
  maxPoints: number
  passMark?: number
  average: number
  /** "average 12.9". */
  averageLabel: string
  /** "pass 8". */
  passLabel?: string
  /** "Aarav, 16": under the reader's own dot. */
  mineLabel?: string
  /** Axis ticks; default every quarter of maxPoints. */
  ticks?: number[]
  /** The whole plot in a sentence. */
  label: string
}

/** Every mark as a dot on 0 to max, stacked by value; the class average and the pass mark as lines. */
export function MarksDotPlot({ marks, maxPoints, passMark, average, averageLabel, passLabel, mineLabel, ticks, label }: MarksDotPlotProps) {
  const n = useLocalNumber()
  const at = (v: number) => `${(Math.max(0, Math.min(maxPoints, v)) / maxPoints) * 100}%`
  const stack = new Map<number, number>()
  const axis = ticks ?? [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * maxPoints))
  const mine = marks.find((m) => m.isMine)
  return (
    <div role="img" aria-label={label} className={cn('relative mx-1.5 mt-4.5 h-16.5', mineLabel ? 'mb-12' : 'mb-8.5')}>
      {marks.map((m) => {
        const k = (stack.get(m.pointsEarned) ?? 0) + 1
        stack.set(m.pointsEarned, k)
        const low = passMark != null && m.pointsEarned < passMark
        return (
          <i
            key={m.studentUniqueId}
            data-mark={m.isMine ? 'mine' : low ? 'below-pass' : 'mark'}
            // allow-presentation-style: a dot sits at its mark and its place in the stack
            style={{ insetInlineStart: at(m.pointsEarned), bottom: (k - 1) * 10 + (m.isMine ? -2 : 0) }}
            className={cn(
              'absolute rounded-full',
              m.isMine
                ? 'z-[2] -ms-1.5 size-3 bg-[rgb(var(--tint))] ring-2 ring-[rgb(var(--background-secondary))]'
                : low
                  ? '-ms-1 size-2 bg-[rgb(var(--state-warning-mark))]'
                  : '-ms-1 size-2 bg-[rgb(var(--text-tertiary))] opacity-70',
            )}
          />
        )
      })}
      {passMark != null && (
        <span
          aria-hidden="true"
          // allow-presentation-style: the pass mark's place on the axis
          style={{ insetInlineStart: at(passMark) }}
          className="absolute -top-1.5 bottom-0 w-0 border-s-[1.5px] border-dashed border-[rgb(var(--state-warning-mark))]"
        >
          {passLabel && (
            <em className="absolute -top-3.5 end-1 text-xs leading-3.5 font-semibold whitespace-nowrap not-italic text-[rgb(var(--state-warning-fg))]">
              {passLabel}
            </em>
          )}
        </span>
      )}
      <span
        aria-hidden="true"
        // allow-presentation-style: the class average's place on the axis
        style={{ insetInlineStart: at(average) }}
        className="absolute -top-1.5 bottom-0 w-0 border-s-[1.5px] border-[rgb(var(--text-primary))]"
      >
        <em className={cn('absolute -top-3.5 start-1 text-xs leading-3.5 font-semibold whitespace-nowrap not-italic', muted)}>{averageLabel}</em>
      </span>
      {mine && mineLabel && (
        <span
          aria-hidden="true"
          // allow-presentation-style: the label sits under the reader's own dot
          style={{ insetInlineStart: at(mine.pointsEarned) }}
          className="absolute -bottom-10 -translate-x-1/2 text-xs leading-4 font-semibold whitespace-nowrap text-[rgb(var(--tint-ink))] rtl:translate-x-1/2"
        >
          {mineLabel}
        </span>
      )}
      <div aria-hidden="true" className="absolute inset-x-0 -bottom-5.5 h-4 border-t-[0.5px] border-[rgb(var(--separator))]">
        {axis.map((v) => (
          <span
            key={v}
            // allow-presentation-style: a tick's place on the axis
            style={{ insetInlineStart: at(v) }}
            className={cn('absolute top-1 -translate-x-1/2 text-xs tabular-nums rtl:translate-x-1/2', faint)}
          >
            {n(v)}
          </span>
        ))}
      </div>
    </div>
  )
}

/** The exam routine as day chips; a day with no paper stays outlined. */
export function ExamRoutineDays({ days, label }: { days: ExamRoutineDay[]; label: string }) {
  const n = useLocalNumber()
  return (
    <ul
      aria-label={label}
      tabIndex={0}
      className="-mx-0.5 m-0 flex list-none gap-1.5 overflow-x-auto rounded-[12px] px-0.5 [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:outline-none"
    >
      {days.map((d) => (
        <li
          key={d.id}
          data-no-paper={d.noPaper || undefined}
          className={cn(
            'flex flex-[1_0_64px] flex-col items-center gap-0.5 rounded-[12px] px-1 pt-2 pb-2.5',
            d.noPaper ? cn('ring-1 ring-[rgb(var(--separator))] ring-inset', faint) : 'bg-[rgb(var(--background-tertiary))]',
          )}
        >
          <small className={cn('text-xs leading-3.5', d.noPaper ? faint : muted)}>{d.weekday}</small>
          {/* guardrail-allow type/display-in-rows: the day is the chip's lead figure, in Anek as the approved routine card draws it */}
          <b className="ef-display text-2xl leading-6 font-semibold tabular-nums">{n(d.day)}</b>
          <span className="text-xs leading-4 font-medium whitespace-nowrap">{d.title}</span>
        </li>
      ))}
    </ul>
  )
}

export interface MeetingSlotsProps {
  days: MeetingDay[]
  /** Times under the grid: start, middle, end. */
  axis: string[]
  /** Books a free slot (family reader). Without it every slot is read-only. */
  onBook?: (slotId: string) => void
  label: string
}

/** Every ten-minute meeting slot over the days: booked grey, yours in tint, free outlined. */
export function MeetingSlots({ days, axis, onBook, label }: MeetingSlotsProps) {
  return (
    <div role="group" aria-label={label} className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5">
      {days.map((d) => (
        <div key={d.id} className="contents">
          <span className={cn('text-xs whitespace-nowrap', muted)}>{d.label}</span>
          <div
            // allow-presentation-style: one column per slot in the day
            style={{ gridTemplateColumns: `repeat(${d.slots.length},minmax(0,1fr))` }}
            className="grid gap-0.75"
          >
            {d.slots.map((s) => {
              const bookable = !!onBook && s.state === 'free'
              return (
                <button
                  key={s.id}
                  type="button"
                  data-slot={s.state}
                  aria-label={s.label}
                  aria-pressed={s.state === 'mine' || undefined}
                  disabled={!bookable}
                  onClick={bookable ? () => onBook(s.id) : undefined}
                  className={cn(
                    'h-5.5 rounded-[4px] border-0 p-0',
                    focusRing,
                    s.state === 'booked'
                      ? 'bg-[rgb(var(--state-neutral-mark)/0.45)]'
                      : s.state === 'mine'
                        ? 'bg-[rgb(var(--tint))]'
                        : 'bg-transparent ring-1 ring-[rgb(var(--separator))] ring-inset',
                    bookable ? 'cursor-pointer hover:bg-[rgb(var(--tint-soft))]' : 'cursor-default',
                  )}
                />
              )
            })}
          </div>
        </div>
      ))}
      <span />
      <div aria-hidden="true" className={cn('flex justify-between text-xs tabular-nums', faint)}>
        {axis.map((a) => (
          <span key={a}>{a}</span>
        ))}
      </div>
    </div>
  )
}
