/**
 * Day routine: a run of days laid out like the printed notice-board routine
 * (the review's `.rtn`). On a wide screen each day is a column headed by its
 * weekday and date, its items stacked under it; on a phone the days become a
 * strip of choices (`.dstrip`) and the chosen day's items sit under it.
 *
 * An item that still needs something is drawn as an outline in the warning
 * mark instead of a filled card, so the gaps read at a glance. The page
 * decides what the days and items are; the routine only lays them out.
 */
import { useState, type ReactNode } from 'react'
import { cn } from '../../utils'

export interface DayRoutineItem {
  key: string
  title: ReactNode
  /** Quiet lines under the title: the time, who sets it, the full marks. */
  lines?: readonly ReactNode[]
  /** The item still needs something: drawn as an outline. */
  outlined?: boolean
  /** One small action at the item's foot. */
  action?: ReactNode
}

export interface DayRoutineDay {
  key: string
  /** "Sunday". */
  weekday: string
  /** "5 Poush · 20 December". */
  date: string
  /** The strip's top line: "Sun". */
  short: string
  /** The strip's figure: "5". */
  day: string
  /** The strip's foot: the month, or what is still open that day. */
  foot: ReactNode
  /** The foot needs attention ("2 open"). */
  footTone?: 'warning'
  items: readonly DayRoutineItem[]
}

export interface DayRoutineProps {
  days: readonly DayRoutineDay[]
  /** `columns` on wide screens, `strip` on a phone. */
  layout: 'columns' | 'strip'
  /** The strip's group name for assistive tech: "Exam days". */
  stripLabel: string
  /** Smaller day heads, for the iPad. */
  compact?: boolean
  className?: string
}

function Card({ item }: { item: DayRoutineItem }) {
  return (
    <li
      data-routine-item={item.key}
      data-outlined={item.outlined ? '' : undefined}
      className={cn(
        'flex min-h-19 flex-col gap-0.5 rounded-xl p-3',
        item.outlined ? 'shadow-[inset_0_0_0_1px_rgb(var(--state-warning-mark))]' : 'bg-background-secondary',
      )}
    >
      <span className="text-[0.8125rem] font-semibold leading-[1.125rem] text-text-primary">{item.title}</span>
      {item.lines?.map((l, i) => (
        <span key={i} className="text-xs leading-4 text-text-secondary">
          {l}
        </span>
      ))}
      {item.action && <span className="mt-1.5 self-start">{item.action}</span>}
    </li>
  )
}

function Items({ items, className }: { items: readonly DayRoutineItem[]; className?: string }) {
  return (
    <ul className={cn('m-0 flex list-none flex-col gap-2 p-0', className)}>
      {items.map((it) => (
        <Card key={it.key} item={it} />
      ))}
    </ul>
  )
}

function Strip({ days, stripLabel, className }: Pick<DayRoutineProps, 'days' | 'stripLabel' | 'className'>) {
  const [picked, setPicked] = useState(days[0]?.key)
  const day = days.find((d) => d.key === picked) ?? days[0]
  return (
    <div className={cn('flex flex-col', className)} data-day-routine="strip">
      <div role="group" aria-label={stripLabel} className="-mx-4 mb-3.5 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
        {days.map((d) => {
          const on = d.key === day?.key
          return (
            <button
              key={d.key}
              type="button"
              aria-pressed={on}
              aria-label={`${d.weekday}, ${d.date}`}
              onClick={() => setPicked(d.key)}
              className={cn(
                'flex min-h-16 min-w-16 flex-none cursor-pointer flex-col items-center justify-center rounded-[14px] border-0 px-2 font-[inherit]',
                on ? 'bg-tint-soft text-tint-ink shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]' : 'bg-background-secondary text-text-primary',
              )}
            >
              <span aria-hidden="true" className="text-xs leading-4">
                {d.short}
              </span>
              <span aria-hidden="true" className="text-[1.375rem] font-bold leading-6.5 tabular-nums">
                {d.day}
              </span>
              <span aria-hidden="true" className={cn('text-xs leading-4', d.footTone === 'warning' && 'font-semibold text-state-warning-fg')}>
                {d.foot}
              </span>
            </button>
          )
        })}
      </div>
      {day && <Items items={day.items} />}
    </div>
  )
}

export function DayRoutine({ days, layout, stripLabel, compact, className }: DayRoutineProps) {
  if (layout === 'strip') return <Strip days={days} stripLabel={stripLabel} className={className} />
  return (
    <div
      data-day-routine="columns"
      className={cn('grid auto-cols-[minmax(12.5rem,1fr)] grid-flow-col gap-3 overflow-x-auto', className)}
    >
      {days.map((d) => (
        <section key={d.key} aria-label={`${d.weekday}, ${d.date}`} data-routine-day={d.key} className="flex min-w-0 flex-col gap-2">
          <div className="border-b-2 border-text-primary px-1 pb-1">
            <h3 className={cn('m-0 font-bold text-text-primary', compact ? 'text-[0.8125rem] leading-[1.125rem]' : 'font-[family-name:var(--font-display)] text-lg leading-6.5 [font-variation-settings:"wdth"_88]')}>
              {d.weekday}
            </h3>
            <p className="m-0 text-xs leading-4 text-text-secondary">{d.date}</p>
          </div>
          <Items items={d.items} />
        </section>
      ))}
    </div>
  )
}
