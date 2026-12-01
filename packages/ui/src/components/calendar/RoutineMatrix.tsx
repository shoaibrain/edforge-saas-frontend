/**
 * RoutineMatrix — an exam routine as days × grades (#717 CAL-0, calendar spec
 * C13). A paper shared by several grades on the same day and time is one
 * block spanning their columns. Papers carry the violet exam edge; a paper
 * still without a date is a dashed neutral block; an empty run says "No
 * paper". Desktop view; phones show one grade at a time (C8).
 *
 * Props (contract):
 * - `columns`: `{ id, label }` in order, e.g. grades ("Grade 4").
 * - `days`: `{ id, date: 'YYYY-MM-DD' (AD), papers }` in order. A paper is
 *   `{ id, columns: column ids (adjacent), title, lines?, needsDate?, onPress? }`.
 * - `label`: accessible name of the table.
 * - `dayHeader`: header of the day column (defaults to "Day").
 */
import { bsOf } from '@edforge/date-utils'
import { cn, focusRingInset } from '../../utils'
import { useCalendarText, weekdayOf } from './shared'

export interface RoutineColumn {
  id: string
  label: string
}

export interface RoutinePaper {
  id: string
  columns: readonly string[]
  title: string
  lines?: readonly string[]
  needsDate?: boolean
  onPress?: () => void
}

export interface RoutineDay {
  id: string
  date: string
  papers: readonly RoutinePaper[]
}

export interface RoutineMatrixProps {
  columns: readonly RoutineColumn[]
  days: readonly RoutineDay[]
  label: string
  dayHeader?: string
  className?: string
}

type Slot = { kind: 'paper'; paper: RoutinePaper; start: number; span: number } | { kind: 'empty'; start: number; span: number }

function slotsOf(day: RoutineDay, columns: readonly RoutineColumn[]): Slot[] {
  const at = (id: string) => columns.findIndex((c) => c.id === id)
  const papers = day.papers
    .map((paper) => {
      const idx = paper.columns.map(at).filter((i) => i >= 0)
      return idx.length ? { paper, start: Math.min(...idx), span: Math.max(...idx) - Math.min(...idx) + 1 } : null
    })
    .filter((p): p is { paper: RoutinePaper; start: number; span: number } => p !== null)
    .sort((a, b) => a.start - b.start)
  const slots: Slot[] = []
  let next = 0
  for (const p of papers) {
    if (p.start < next) continue
    if (p.start > next) slots.push({ kind: 'empty', start: next, span: p.start - next })
    slots.push({ kind: 'paper', ...p })
    next = p.start + p.span
  }
  if (next < columns.length) slots.push({ kind: 'empty', start: next, span: columns.length - next })
  return slots
}

export function RoutineMatrix({ columns, days, label, dayHeader, className }: RoutineMatrixProps) {
  const text = useCalendarText()
  return (
    <div
      role="table"
      aria-label={label}
      className={cn('grid gap-1.5', className)}
      style={{ gridTemplateColumns: `minmax(7rem, auto) repeat(${columns.length}, minmax(0, 1fr))` }}
    >
      <div role="row" className="contents">
        <span role="columnheader" className="px-2 pb-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">
          {dayHeader ?? text.t('day', 'Day')}
        </span>
        {columns.map((c) => (
          <span key={c.id} role="columnheader" className="px-2 pb-2 text-sm font-semibold text-[rgb(var(--text-secondary))]">
            {c.label}
          </span>
        ))}
      </div>
      {days.map((day, r) => {
        const bs = bsOf(day.date)
        const gridRow = r + 2
        return (
          <div role="row" key={day.id} className="contents">
            <span role="rowheader" className="flex flex-col justify-center px-2" style={{ gridRow, gridColumn: 1 }}>
              <span className="text-2xl font-semibold tabular-nums text-[rgb(var(--text-primary))]">{bs ? text.n(bs.day) : ''}</span>
              <span className="text-xs text-[rgb(var(--text-secondary))]">
                {text.weekday(weekdayOf(day.date), 'long')} · {text.ad(day.date)}
              </span>
            </span>
            {slotsOf(day, columns).map((slot) => {
              const place = { gridRow, gridColumn: `${slot.start + 2} / span ${slot.span}` }
              if (slot.kind === 'empty') {
                return (
                  <span key={`e${slot.start}`} role="cell" aria-colspan={slot.span} className="flex items-center px-3 text-sm text-[rgb(var(--text-secondary))]" style={place}>
                    {text.t('noPaper', 'No paper')}
                  </span>
                )
              }
              const { paper } = slot
              const body = (
                <>
                  <span className={cn('block text-base font-semibold', paper.needsDate ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>
                    {paper.title}
                  </span>
                  {(paper.needsDate ? [text.t('needsDate', 'Needs a date')] : paper.lines ?? []).map((line, i) => (
                    <span key={i} className="block text-xs text-[rgb(var(--text-secondary))]">
                      {line}
                    </span>
                  ))}
                </>
              )
              const blockClass = cn(
                'block h-full w-full rounded-xl px-3 py-2.5 text-start',
                paper.needsDate
                  ? 'border-2 border-dashed border-[rgb(var(--cal-separator))] bg-[rgb(var(--cal-break))]'
                  : 'border-s-[3px] border-[rgb(var(--cal-exam))] bg-[rgb(var(--cal-surface))]',
              )
              return (
                <span key={paper.id} role="cell" aria-colspan={slot.span} data-paper={paper.id} style={place}>
                    {paper.onPress ? (
                      <button type="button" onClick={paper.onPress} className={cn(blockClass, focusRingInset)}>
                        {body}
                      </button>
                    ) : (
                      <span className={blockClass}>
                        {body}
                      </span>
                    )}
                </span>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
