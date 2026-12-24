import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { KindRegistry, LayerId, MonthBar, MonthDay, MonthLine } from '../engine'
import { cn, focusRing } from '../../../utils'
import { KindMark, OrganizationMark } from './KindMark'
import { HATCH } from './layer-style'

export interface MonthWords {
  noSchool: string
  /** Heads a closed day that has a reason and no name of its own ("Staff learning day"). */
  noSchoolFor: string
  more: (items: number) => string
  count: (items: number) => string
  fromOrganization: string
}

export const MONTH_WORDS: MonthWords = {
  noSchool: 'No school',
  noSchoolFor: 'no school',
  more: (items) => `+${items} more`,
  count: (items) => (items === 1 ? '1 item' : `${items} items`),
  fromOrganization: 'Set by the organization',
}

export interface MonthGridDay extends MonthDay {
  /** "February 10", for a screen reader. */
  label: string
  /** The month's name on its first day ("February"). */
  month?: string
}

export interface MonthGridProps {
  /** "February 2027". */
  label: string
  /** Built by `monthDays`, whole weeks in order. */
  days: readonly MonthGridDay[]
  /** The seven day heads in the week's order; the weekend's columns are narrow. */
  weekdays: readonly { short: string; name: string; weekend: boolean }[]
  kinds: KindRegistry
  /** The same layer `monthDays` led with: the exam rule loses its words beside it. */
  lead?: LayerId
  /** The day whose quick look is open. */
  selected?: string
  /** Opens a day's quick look; without it the days are only read. */
  onSelect?: (date: string) => void
  /** The open quick look (`QuickLookPopover`). */
  look?: ReactNode
  words?: MonthWords
  className?: string
}

const NARROW = 56
const LOOK_WIDTH = 336
/** What the design keeps free for a day's quick look, whatever is in it. */
const LOOK_ROOM = 360

/** The month's shape at a glance: when school is shut, when the exams run, and a few words a day (CL-4). */
export function MonthGrid({ label, days, weekdays, kinds, lead, selected, onSelect, look, words = MONTH_WORDS, className }: MonthGridProps) {
  const grid = useRef<HTMLDivElement>(null)
  const columns = { gridTemplateColumns: weekdays.map((day) => (day.weekend ? `${NARROW}px` : 'minmax(0, 1fr)')).join(' ') }
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7))
  const at = days.findIndex((day) => day.date === selected)
  return (
    <div role="grid" aria-label={label} className={cn('text-text-primary', className)} onKeyDown={(event) => moveFocus(event, grid.current)}>
      <div role="row" style={columns} className="grid border-b-[0.5px] border-separator">
        {weekdays.map((day) => (
          <span key={day.name} role="columnheader" aria-label={day.name} className="px-2.5 pb-2 pt-2.5 text-xs font-semibold leading-4 text-text-secondary">
            {day.short}
          </span>
        ))}
      </div>
      <div ref={grid} role="presentation" className="relative">
        {weeks.map((week) => (
          <div key={week[0]!.date} role="row" style={columns} className="grid h-31 grid-rows-1 touch:h-28">
            {week.map((day) => (
              <Cell key={day.date} day={day} kinds={kinds} thin={lead !== undefined} on={day.date === selected} onSelect={onSelect} words={words} />
            ))}
          </div>
        ))}
        {look && at >= 0 && (
          <LookPlace row={Math.floor(at / 7)} column={at % 7}>
            {look}
          </LookPlace>
        )}
      </div>
    </div>
  )
}

/** Beside the day, on the side with more room, and never past the month's foot. */
function LookPlace({ row, column, children }: { row: number; column: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState<number>()
  useLayoutEffect(() => {
    const el = ref.current
    const grid = el?.parentElement
    const week = grid?.querySelectorAll<HTMLElement>('[role=row]')[row]
    if (!el || !grid || !week) return
    setTop(Math.max(8, Math.min(grid.offsetHeight - Math.max(LOOK_ROOM, el.offsetHeight), week.offsetTop + 8)))
  }, [row, children])
  return (
    <div
      ref={ref}
      // allow-presentation-style: it stands beside a day whose place only the month knows
      style={{ left: column <= 3 ? `calc(100% * ${column + 1} / 7 + 8px)` : `calc(100% * ${column} / 7 - ${LOOK_WIDTH + 8}px)`, top }}
      className="absolute z-[8]"
    >
      {children}
    </div>
  )
}

interface CellProps extends Pick<MonthGridProps, 'kinds' | 'onSelect'> {
  day: MonthGridDay
  thin: boolean
  on: boolean
  words: MonthWords
}

/** "Winter term exams" inside a sentence. */
export const inSentence = (title: string) => title.charAt(0).toLowerCase() + title.slice(1)

const CELL = 'flex h-full w-full min-w-0 flex-col gap-0.75 border-0 bg-transparent px-2 pb-1.5 pt-2 text-left font-sans'

function Cell({ day, kinds, thin, on, onSelect, words }: CellProps) {
  const off = day.weekend || day.closed !== undefined
  // The words of a bar run on over the days beside it.
  const spills = day.bars.some((bar) => bar?.type === 'leave' && bar.first)
  const said = [
    day.label,
    day.weekend && words.noSchool.toLowerCase(),
    day.closed && (day.closed.common ? `${day.closed.title}, ${words.noSchoolFor}` : `${words.noSchool}, ${day.closed.title}`),
    day.exams && inSentence(day.exams),
    !day.weekend && words.count(day.items.length),
  ].filter(Boolean)
  const inside = (
    <>
      <span className="mb-0.5 text-phone-subhead font-semibold leading-5 tabular-nums">
        <b className={cn('inline-flex items-center gap-1 font-black', day.outside && 'text-text-tertiary')}>
          <span className={cn(day.today && 'box-border inline-grid h-6.5 min-w-6.5 place-items-center rounded-full bg-tint px-1.25 text-sm text-on-tint')}>{day.number}</span>
          {day.month && <em className="ml-1 text-xs font-semibold leading-5 not-italic">{day.month}</em>}
        </b>
      </span>
      {day.closed && (
        <>
          <span className="truncate text-phone-subhead font-bold leading-5">{day.closed.common ? words.noSchoolFor : day.closed.title}</span>
          <span className="-mt-0.75 text-xs leading-4 text-text-secondary">{day.closed.common ? day.closed.title : words.noSchool}</span>
        </>
      )}
      {!day.weekend && (
        <>
          {day.bars.map((bar, i) => (bar ? <Bar key={i} bar={bar} kinds={kinds} thin={thin} /> : <span key={i} className="h-5.5 flex-none" />))}
          {day.lines.slice(0, day.more > 0 ? day.lines.length - day.more : undefined).map((line) => (
            <Line key={line.id} line={line} kinds={kinds} faint={day.outside} words={words} />
          ))}
          {day.more > 0 && <span className="text-xs font-semibold leading-4.5 text-tint-ink">{words.more(day.more)}</span>}
        </>
      )}
    </>
  )
  return (
    <div
      role="gridcell"
      data-day={day.date}
      className={cn(
        'min-w-0 border-l-[0.5px] border-t-[0.5px] border-separator first:border-l-0',
        !spills && 'overflow-hidden',
        off && 'bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_60%,transparent)]',
        on && 'bg-tint-soft shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
      )}
    >
      {day.weekend || !onSelect ? (
        <div aria-label={said.join(', ')} role="img" className={cn(CELL, day.weekend && 'px-1.5')}>
          {inside}
        </div>
      ) : (
        <button
          type="button"
          data-item={day.date}
          aria-label={said.join(', ')}
          aria-haspopup="dialog"
          aria-expanded={on}
          aria-current={day.today ? 'date' : undefined}
          onClick={() => onSelect(day.date)}
          className={cn(CELL, 'cursor-pointer', focusRing, 'focus-visible:ring-inset')}
        >
          {inside}
        </button>
      )}
    </div>
  )
}

const BAR = '-ml-[8.5px] -mr-2 box-border flex h-5.5 min-w-0 flex-none items-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold leading-4.5'

function Bar({ bar, kinds, thin }: { bar: MonthBar; kinds: KindRegistry; thin: boolean }) {
  const ends = cn(bar.first && '-ml-0.5', bar.last && '-mr-0.5')
  if (bar.type === 'exam') {
    if (thin) return <span data-bar="exam" className={cn(BAR, ends, 'h-1.5 p-0 shadow-[inset_0_-2px_0_rgb(var(--area-academics-mark))]')} />
    return (
      <span data-bar="exam" className={cn(BAR, ends, 'overflow-hidden pb-1 text-area-academics-ink shadow-[inset_0_-4px_0_rgb(var(--area-academics-mark))]')}>
        {bar.first && bar.title}
      </span>
    )
  }
  return (
    <span data-bar="leave" className={cn(BAR, ends, HATCH, bar.first ? 'relative z-[2]' : 'overflow-hidden', bar.first === bar.last ? 'rounded-md' : bar.first ? 'rounded-l-md' : 'rounded-r-md')}>
      {bar.first && (
        <span className="flex items-center gap-1.5">
          <KindMark kind="leave" kinds={kinds} />
          <span>{bar.title}</span>
          {bar.status && (
            <span>
              <span className="mr-1.5 text-text-secondary">·</span>
              {bar.status}
            </span>
          )}
        </span>
      )}
    </span>
  )
}

function Line({ line, kinds, faint, words }: { line: MonthLine; kinds: KindRegistry; faint?: boolean; words: MonthWords }) {
  return (
    <span
      data-line=""
      className={cn(
        'flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs leading-4.5',
        faint && 'text-text-tertiary',
        line.lead && 'font-semibold',
        line.tone === 'warning' && 'text-state-warning-fg',
        line.tone === 'danger' && 'text-state-danger-fg',
      )}
    >
      <KindMark kind={line.kind} kinds={kinds} />
      {line.fromOrganization && <OrganizationMark words={words.fromOrganization} />}
      <span className="truncate">{line.title}</span>
    </span>
  )
}

/** The arrow keys go from day to day, over the weekend. */
function moveFocus(event: KeyboardEvent<HTMLElement>, grid: HTMLElement | null): void {
  const step = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key]
  const from = (event.target as HTMLElement).closest<HTMLElement>('[data-day]')
  if (!step || !from || !grid || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  const cells = [...grid.querySelectorAll<HTMLElement>('[data-day]')]
  let to: HTMLElement | null = null
  for (let i = cells.indexOf(from) + step; i >= 0 && i < cells.length && !to; i += step) to = cells[i]!.querySelector('[data-item]')
  event.preventDefault()
  to?.focus()
}
