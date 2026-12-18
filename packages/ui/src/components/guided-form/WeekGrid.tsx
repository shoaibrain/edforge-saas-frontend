import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import { GUIDED_ACCENT, type GuidedAccent } from './accent'

export interface WeekCell {
  dayId: string
  periodId: string
}

export interface WeekBusyCell extends WeekCell {
  /** Who is busy: the teacher or the room. */
  reason: 'teacher' | 'room'
  /** What they are busy with, e.g. "7A Science". */
  label: string
}

export interface WeekGridDay {
  id: string
  label: string
}

export interface WeekGridPeriod {
  id: string
  label: string
  time?: string
  /** A break shown above this period, e.g. "Tiffin break · 11:00–11:30". */
  breakBefore?: string
}

export interface WeekGridLabels {
  thisClassroom: string
  free: string
  noSchool: string
  teacherBusy: string
  roomBusy: string
  clash: string
  previous: string
  /** The counter above the grid, e.g. "4 of 6 periods a week placed". */
  placed: (count: number, target?: number) => string
}

export interface WeekGridProps {
  /** Accessible name of the grid. */
  label: string
  days: WeekGridDay[]
  periods: WeekGridPeriod[]
  value: WeekCell[]
  onChange: (value: WeekCell[]) => void
  /** Cells already taken by another classroom's teacher or room. */
  busy?: WeekBusyCell[]
  /** Cells with no school, e.g. Friday afternoon. */
  unavailable?: WeekCell[]
  /** Where the classroom met before an edit; shown dashed where it no longer meets. */
  previous?: WeekCell[]
  /** Periods a week the course asks for. */
  target?: number
  /** Short text in a placed cell, e.g. the classroom identifier. */
  placedTitle?: string
  /** Extra controls beside the counter, e.g. "Suggest free times". */
  actions?: ReactNode
  accent?: GuidedAccent
  disabled?: boolean
  labels?: Partial<WeekGridLabels>
  id?: string
  className?: string
}

const DEFAULT_LABELS: WeekGridLabels = {
  thisClassroom: 'This classroom',
  free: 'Free',
  noSchool: 'No school',
  teacherBusy: 'Teacher busy',
  roomBusy: 'Room busy',
  clash: 'Clash',
  previous: 'Was here',
  placed: (count, target) => (target ? `${count} of ${target} periods a week placed` : `${count} periods a week placed`),
}

const cellKey = (dayId: string, periodId: string) => `${dayId}|${periodId}`

const STRIPE_DANGER =
  'bg-[image:repeating-linear-gradient(135deg,rgb(var(--state-danger-bg))_0_6px,rgb(var(--background-secondary))_6px_12px)]'
const STRIPE_WARNING =
  'bg-[image:repeating-linear-gradient(135deg,rgb(var(--state-warning-bg))_0_6px,rgb(var(--background-secondary))_6px_12px)]'

type CellKind = 'placed' | 'clash' | 'teacher' | 'room' | 'previous' | 'off' | 'free'

/**
 * WeekGrid — a days × periods timetable for placing a classroom's weekly
 * meetings. Cells another classroom's teacher or room already uses are striped
 * and say so in words; choosing one is allowed but reads as a clash, and the
 * server has the final say. One tab stop: arrow keys move, Space or Enter
 * places or removes.
 */
export function WeekGrid({
  label,
  days,
  periods,
  value,
  onChange,
  busy = [],
  unavailable = [],
  previous = [],
  target,
  placedTitle,
  actions,
  accent = 'violet',
  disabled = false,
  labels: labelOverrides,
  id,
  className,
}: WeekGridProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides }
  const placed = new Set(value.map((c) => cellKey(c.dayId, c.periodId)))
  const off = new Set(unavailable.map((c) => cellKey(c.dayId, c.periodId)))
  const before = new Set(previous.map((c) => cellKey(c.dayId, c.periodId)))
  const busyAt = new Map<string, WeekBusyCell[]>()
  for (const b of busy) {
    const k = cellKey(b.dayId, b.periodId)
    busyAt.set(k, [...(busyAt.get(k) ?? []), b])
  }

  const [focus, setFocus] = useState({ row: 0, col: 0 })
  const cellRefs = useRef(new Map<string, HTMLButtonElement>())
  const count = value.filter((c) => !off.has(cellKey(c.dayId, c.periodId))).length

  const toggle = (dayId: string, periodId: string) => {
    const k = cellKey(dayId, periodId)
    if (disabled || off.has(k)) return
    onChange(placed.has(k) ? value.filter((c) => cellKey(c.dayId, c.periodId) !== k) : [...value, { dayId, periodId }])
  }

  const moveTo = (row: number, col: number) => {
    const r = Math.max(0, Math.min(periods.length - 1, row))
    const c = Math.max(0, Math.min(days.length - 1, col))
    setFocus({ row: r, col: c })
    cellRefs.current.get(cellKey(days[c].id, periods[r].id))?.focus()
  }

  const onKeyDown = (event: KeyboardEvent, row: number, col: number) => {
    const lastRow = periods.length - 1
    const lastCol = days.length - 1
    const moves: Record<string, () => void> = {
      ArrowRight: () => moveTo(row, col + 1),
      ArrowLeft: () => moveTo(row, col - 1),
      ArrowDown: () => moveTo(row + 1, col),
      ArrowUp: () => moveTo(row - 1, col),
      Home: () => (event.ctrlKey ? moveTo(0, 0) : moveTo(row, 0)),
      End: () => (event.ctrlKey ? moveTo(lastRow, lastCol) : moveTo(row, lastCol)),
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      move()
    }
  }

  const kindOf = (k: string): CellKind => {
    if (off.has(k)) return 'off'
    const taken = busyAt.get(k)
    if (placed.has(k)) return taken?.length ? 'clash' : 'placed'
    if (taken?.some((b) => b.reason === 'teacher')) return 'teacher'
    if (taken?.length) return 'room'
    return before.has(k) ? 'previous' : 'free'
  }

  const busyText = (k: string) =>
    (busyAt.get(k) ?? [])
      .map((b) => `${b.reason === 'teacher' ? labels.teacherBusy : labels.roomBusy}, ${b.label}`)
      .join('; ')

  const content = (kind: CellKind, k: string): { title?: string; sub?: string; status: string } => {
    const taken = busyAt.get(k) ?? []
    switch (kind) {
      case 'placed':
        return { title: placedTitle, sub: labels.thisClassroom, status: labels.thisClassroom }
      case 'clash':
        return { title: labels.clash, sub: taken[0].label, status: `${labels.thisClassroom}. ${labels.clash}: ${busyText(k)}` }
      case 'teacher':
        return { title: labels.teacherBusy, sub: taken.find((b) => b.reason === 'teacher')?.label, status: busyText(k) }
      case 'room':
        return { title: labels.roomBusy, sub: taken[0].label, status: busyText(k) }
      case 'previous':
        return { sub: labels.previous, status: labels.previous }
      case 'off':
        return { status: labels.noSchool }
      default:
        return { sub: labels.free, status: labels.free }
    }
  }

  const kindClass: Record<CellKind, string> = {
    placed: cn(GUIDED_ACCENT[accent].selected, GUIDED_ACCENT[accent].ink),
    clash:
      'border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))] shadow-[inset_0_0_0_1px_rgb(var(--state-danger-border))]',
    teacher: cn(STRIPE_DANGER, 'border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))]'),
    room: cn(STRIPE_WARNING, 'border-[rgb(var(--state-warning-border))] text-[rgb(var(--state-warning-fg))]'),
    previous: cn('border-dashed border-current bg-transparent', GUIDED_ACCENT[accent].ink),
    off: 'cursor-default border-dashed border-[rgb(var(--border-primary)/0.4)] bg-transparent',
    free:
      'border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-secondary))]',
  }

  const columns = { gridTemplateColumns: `5.75rem repeat(${days.length}, minmax(0, 1fr))` }
  const focusRow = Math.min(focus.row, Math.max(periods.length - 1, 0))
  const focusCol = Math.min(focus.col, Math.max(days.length - 1, 0))

  return (
    <div id={id} className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
          {target ? (
            <span aria-hidden="true" className="inline-flex gap-1">
              {Array.from({ length: target }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border',
                    i < count
                      ? GUIDED_ACCENT[accent].selected
                      : 'border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-tertiary))]',
                  )}
                />
              ))}
            </span>
          ) : null}
          <span aria-live="polite">{labels.placed(count, target)}</span>
        </div>
        {actions}
      </div>

      <div role="grid" aria-label={label} aria-disabled={disabled || undefined} className="flex flex-col gap-1">
        <div role="row" className="grid gap-1" style={columns}>
          <span role="columnheader" />
          {days.map((day) => (
            <span
              key={day.id}
              role="columnheader"
              className="px-1 py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]"
            >
              {day.label}
            </span>
          ))}
        </div>

        {periods.map((period, row) => (
          <div key={period.id} role="presentation" className="flex flex-col gap-1">
            {period.breakBefore ? (
              <div
                aria-hidden="true"
                className="flex h-6 items-center gap-2.5 px-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))] after:h-px after:flex-1 after:bg-[rgb(var(--border-secondary))]"
              >
                {period.breakBefore}
              </div>
            ) : null}
            <div role="row" className="grid gap-1" style={columns}>
              <span
                role="rowheader"
                className="flex flex-col justify-center px-2 text-sm font-semibold text-[rgb(var(--text-primary))]"
              >
                {period.label}
                {period.time ? (
                  <span className="text-xs font-normal tabular-nums text-[rgb(var(--text-tertiary))]">{period.time}</span>
                ) : null}
              </span>
              {days.map((day, col) => {
                const k = cellKey(day.id, period.id)
                const kind = kindOf(k)
                const { title, sub, status } = content(kind, k)
                const pressed = kind === 'placed' || kind === 'clash'
                return (
                  <div key={day.id} role="gridcell">
                    <button
                      ref={(el) => {
                        if (el) cellRefs.current.set(k, el)
                        else cellRefs.current.delete(k)
                      }}
                      type="button"
                      tabIndex={row === focusRow && col === focusCol ? 0 : -1}
                      aria-pressed={pressed}
                      aria-disabled={disabled || kind === 'off' || undefined}
                      aria-label={`${day.label} ${period.label}: ${status}`}
                      data-kind={kind}
                      onClick={() => {
                        setFocus({ row, col })
                        toggle(day.id, period.id)
                      }}
                      onKeyDown={(event) => onKeyDown(event, row, col)}
                      className={cn(
                        'flex min-h-[3.25rem] w-full flex-col justify-center gap-px rounded-[9px] border px-2 py-1.5 text-left text-xs leading-4 transition-colors',
                        focusRing,
                        kindClass[kind],
                        disabled && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      {title ? <b className="truncate font-semibold">{title}</b> : null}
                      {sub ? <span className="truncate">{sub}</span> : null}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      <div aria-hidden="true" className="flex flex-wrap gap-3.5 text-xs text-[rgb(var(--text-secondary))]">
        <span className="inline-flex items-center gap-1.5">
          <i className={cn('h-3.5 w-3.5 rounded border', GUIDED_ACCENT[accent].selected)} />
          {labels.thisClassroom}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className={cn('h-3.5 w-3.5 rounded border border-[rgb(var(--state-danger-border))]', STRIPE_DANGER)} />
          {labels.teacherBusy}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className={cn('h-3.5 w-3.5 rounded border border-[rgb(var(--state-warning-border))]', STRIPE_WARNING)} />
          {labels.roomBusy}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3.5 w-3.5 rounded border border-[rgb(var(--border-primary)/0.5)] bg-[rgb(var(--background-secondary))]" />
          {labels.free}
        </span>
      </div>
    </div>
  )
}
