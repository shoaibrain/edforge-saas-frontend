/**
 * Week (CL-3): the school's week runs on the bell. The left edge is the
 * timetable's periods, all-day items lie across the days they cover, and each
 * day holds its items where the bell puts them. A person's own periods keep a
 * 60px column with the school's items beside them. It draws what it is given;
 * who may see an item is its feed's answer.
 */
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { cn, focusRing } from '../../../utils'
import {
  CALENDAR_LAYERS,
  bandsOf,
  compareItems,
  glyphOf,
  gridHeight,
  keepTogether,
  layoutDay,
  layoutRuns,
  yOf,
  type Band,
  type BellPeriod,
  type CalendarItem,
  type DayBox,
  type DayEntry,
  type KindRegistry,
  type LayerId,
  type StatusTone,
} from '../engine'
import { HATCH, LAYER_VALUES, NEUTRAL_BADGE } from './layer-style'
import { useTileFit } from './useTileFit'
import { WEEK_WORDS, type OwnPeriod, type BellWeekDay, type WeekWords } from './week-model'

export interface BellWeekProps {
  days: readonly BellWeekDay[]
  /** The school's timetable for the week; the design has no week without one. */
  bell: readonly BellPeriod[]
  items: readonly CalendarItem[]
  own?: readonly OwnPeriod[]
  kinds: KindRegistry
  /** Now at the school. */
  now?: { date: string; minute: number }
  /** The item or own period whose quick look is open. */
  selected?: string
  onSelect?: (id: string) => void
  /** Minutes from midnight in the school's own words ("10:15 AM"). */
  formatTime: (minute: number) => string
  words?: WeekWords
  /** The quick look of the selected item (`QuickLookPopover`), placed beside it. */
  look?: ReactNode
  className?: string
}

const LAST = (item: CalendarItem) => item.end ?? item.start
const FILLED_BAR: ReadonlySet<LayerId> = new Set(['exams', 'fees'])
const TONE: Record<StatusTone, string> = { warning: 'font-semibold text-state-warning-fg', danger: 'font-semibold text-state-danger-fg' }
const HAIR = 'border-separator'
// guardrail-allow style/colour-literal: the approved week's own shadow under "+N"; no theme token carries it
const PILL_LIFT = 'shadow-[0_0_0_0.5px_rgb(var(--separator)),0_1px_3px_rgb(0_0_0/0.08)]'
const OFF_GROUND = 'bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_45%,transparent)]'

export function BellWeek({ days, bell, items, own = [], kinds, now, selected, onSelect, formatTime, words = WEEK_WORDS, look, className }: BellWeekProps) {
  const id = useId()
  const grid = useRef<HTMLDivElement>(null)
  const bands = useMemo(() => bandsOf(bell), [bell])
  const height = gridHeight(bands)
  const sorted = useMemo(() => [...items].sort(compareItems), [items])
  if (bands.length === 0) return null

  // allow-presentation-style: the columns follow the school's own week, which only the data knows
  const columns: CSSProperties = { gridTemplateColumns: `64px ${days.map((d) => (d.off ? '64px' : 'minmax(0, 1fr)')).join(' ')}` }
  const today = now && days.some((d) => d.date === now.date) ? now : undefined

  const place = look && selected !== undefined ? placeLook(selected, { days, items: sorted, own, bands }) : undefined

  return (
    <div className={cn('relative text-sm leading-5.5 text-text-primary', className)}>
    <div ref={grid} role="grid" aria-label={words.week} onKeyDown={(event) => moveFocus(event, grid.current)}>
      <div role="row" style={columns} className={cn('grid border-b-[0.5px]', HAIR)}>
        <span aria-hidden="true" />
        {days.map((day) => (
          <DayHead key={day.date} id={`${id}-${day.date}`} day={day} today={day.date === now?.date} />
        ))}
      </div>
      <AllDay days={days} items={sorted} kinds={kinds} columns={columns} selected={selected} onSelect={onSelect} words={words} />
      <div role="row" style={{ ...columns, height }} className="relative grid overflow-hidden">
        <BellEdge bands={bands} now={today?.minute} formatTime={formatTime} words={words} />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-16 right-0">
          {bands.map((band, i) => (
            <span
              key={band.key}
              style={{ top: band.top, height: band.height }}
              className={cn(
                'absolute inset-x-0 box-border',
                i > 0 && cn('border-t-[0.5px]', HAIR),
                band.kind !== 'period' && 'bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_60%,transparent)]',
              )}
            />
          ))}
        </div>
        {days.map((day) => (
          <div
            key={day.date}
            role="gridcell"
            aria-labelledby={`${id}-${day.date}`}
            data-day={day.date}
            className={cn('relative border-l-[0.5px]', HAIR, day.off && OFF_GROUND)}
          >
            <Day
              items={sorted.filter((item) => item.startMinute !== undefined && item.start <= day.date && LAST(item) >= day.date)}
              own={own.filter((period) => period.date === day.date)}
              bands={bands}
              kinds={kinds}
              selected={selected}
              onSelect={onSelect}
              formatTime={formatTime}
              words={words}
            />
            {today?.date === day.date && (
              <span
                aria-hidden="true"
                data-now=""
                style={{ top: yOf(today.minute, bands) }}
                className="pointer-events-none absolute inset-x-0 z-[4] h-0 border-t-2 border-state-danger-fg before:absolute before:-left-1.25 before:-top-1.5 before:h-2.5 before:w-2.5 before:rounded-full before:bg-state-danger-fg before:content-['']"
              />
            )}
          </div>
        ))}
      </div>
    </div>
    {place && (
      <LookPlace height={height} {...place}>
        {look}
      </LookPlace>
    )}
    </div>
  )
}

interface Placed {
  /** The item's top in the grid. */
  top: number
  /** The day it is drawn beside: gray columns and school days before it. */
  offBefore: number
  openBefore: number
  /** Width of its own column when the quick look stands to the right of it. */
  off: boolean
  offs: number
  opens: number
}

function placeLook(selected: string, { days, items, own, bands }: { days: readonly BellWeekDay[]; items: readonly CalendarItem[]; own: readonly OwnPeriod[]; bands: readonly Band[] }): Placed | undefined {
  const item = items.find((each) => each.id === selected)
  const period = own.find((each) => each.id === selected)
  const date = item?.start ?? period?.date
  const start = item?.startMinute ?? period?.start
  if (date === undefined) return undefined
  const at = days.findIndex((day) => day.date >= date)
  if (at < 0) return undefined
  const before = days.slice(0, at)
  return {
    top: start === undefined ? 0 : yOf(start, bands) + 1,
    offBefore: before.filter((day) => day.off).length,
    openBefore: before.filter((day) => !day.off).length,
    off: !!days[at]!.off,
    offs: days.filter((day) => day.off).length,
    opens: days.filter((day) => !day.off).length,
  }
}

/** The room a quick look is given at the foot of the grid, whatever it says. */
const LOOK_ROOM = 380
const LOOK_WIDTH = 336
const EDGE = 64

/** Beside its item: to the right in the first half of the week, to the left after it, and never past the grid's ends. */
function LookPlace({ height, top, offBefore, openBefore, off, offs, opens, children }: Placed & { height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(LOOK_ROOM)
  useLayoutEffect(() => setRoom(Math.max(LOOK_ROOM, ref.current?.offsetHeight ?? 0)), [children])
  const right = openBefore < Math.floor(opens / 2)
  const gray = EDGE * (1 + offBefore + (right && off ? 1 : 0))
  const open = openBefore + (right && !off ? 1 : 0)
  const y = Math.max(8, Math.min(height - room - 8, top - 24))
  return (
    <div
      ref={ref}
      // allow-presentation-style: it stands beside an item whose place only the bell knows
      style={{
        left: `calc(${gray}px + (100% - ${EDGE * (1 + offs)}px) * ${open / opens} ${right ? '+ 8px' : `- ${LOOK_WIDTH + 8}px`})`,
        top: `calc(100% - ${height - y}px)`,
      }}
      className="absolute z-[8]"
    >
      {children}
    </div>
  )
}

function DayHead({ id, day, today }: { id: string; day: BellWeekDay; today: boolean }) {
  return (
    <div
      id={id}
      role="columnheader"
      aria-label={day.label}
      aria-current={today ? 'date' : undefined}
      className={cn(
        'flex items-baseline gap-1.25 overflow-hidden whitespace-nowrap px-2 pb-2 pt-2.5 text-xs leading-4 text-text-secondary',
        today && 'font-semibold text-tint-ink',
        day.off && 'flex-wrap gap-y-0 pl-1.5 pr-0.5 text-text-tertiary',
      )}
    >
      {day.short}{' '}
      <b
        className={cn(
          'text-xl font-semibold leading-6 tabular-nums',
          today ? 'inline-grid h-7.5 min-w-7.5 place-items-center rounded-full bg-tint text-base leading-6 text-on-tint' : day.off ? 'text-text-tertiary' : 'text-text-primary',
        )}
      >
        {day.number}
      </b>
    </div>
  )
}

function BellEdge({ bands, now, formatTime, words }: { bands: readonly Band[]; now?: number; formatTime: BellWeekProps['formatTime']; words: WeekWords }) {
  return (
    <div className="relative">
      {bands.map((band) => {
        const current = now !== undefined && band.kind === 'period' && now >= band.start && now < band.end
        const name = band.kind === 'before' ? words.beforeSchool : band.kind === 'after' ? words.afterSchool : band.name
        return (
          <span
            key={band.key}
            style={{ top: band.top, height: band.height }}
            className={cn('absolute left-0 right-2 box-border flex flex-col items-end overflow-hidden text-right text-xs leading-3.75', band.kind === 'break' ? 'pt-px' : 'pt-1.25')}
          >
            {band.kind === 'period' && (
              <b className={cn('whitespace-nowrap font-semibold tabular-nums', current ? 'text-text-primary' : 'text-text-secondary')}>{formatTime(band.start)}</b>
            )}
            <i className={cn('not-italic', band.kind === 'period' && 'whitespace-nowrap', current ? 'text-text-primary' : 'text-text-tertiary')}>{name}</i>
          </span>
        )
      })}
      {now !== undefined && (
        <span style={{ top: yOf(now, bands) }} className="absolute right-2 -translate-y-1.75 whitespace-nowrap text-xs font-bold leading-3.75 text-state-danger-fg">
          {formatTime(now)}
        </span>
      )}
    </div>
  )
}

interface AllDayProps {
  days: readonly BellWeekDay[]
  items: readonly CalendarItem[]
  kinds: KindRegistry
  columns: CSSProperties
  selected?: string
  onSelect?: (id: string) => void
  words: WeekWords
}

function AllDay({ days, items, kinds, columns, selected, onSelect, words }: AllDayProps) {
  const rank = (item: CalendarItem) => CALENDAR_LAYERS.findIndex((layer) => layer.id === kinds.layerOf(item.kind))
  const runs = layoutRuns(
    [...items].sort((a, b) => rank(a) - rank(b)).flatMap((item) => {
      if (item.startMinute !== undefined) return []
      const covered = days.flatMap((day, i) => (item.start <= day.date && LAST(item) >= day.date ? [i] : []))
      return covered.length > 0 ? [{ item, from: covered[0]!, to: covered[covered.length - 1]! }] : []
    }),
  )
  const lanes = Math.max(1, ...runs.map((run) => run.lane + 1))
  return (
    <div
      role="row"
      style={{ ...columns, gridTemplateRows: `repeat(${lanes}, auto)` }}
      className={cn('grid min-h-8.5 items-start gap-y-0.75 border-b-[0.5px] py-1', HAIR)}
    >
      <span role="rowheader" style={{ gridRow: `1 / span ${lanes}` }} className="col-start-1 pl-2 pt-1.25 text-xs leading-3.75 text-text-tertiary">
        {words.allDay}
      </span>
      {days.map((day, i) => (
        <i
          key={day.date}
          aria-hidden="true"
          style={{ gridColumn: i + 2, gridRow: `1 / span ${lanes}` }}
          className={cn('-my-1 block self-stretch border-l-[0.5px]', HAIR, day.off && OFF_GROUND)}
        />
      ))}
      {runs.map(({ item, from, to, lane }) => {
        const layer = kinds.layerOf(item.kind) ?? 'events'
        const { glyph: Glyph } = glyphOf(kinds, item.kind)
        const long = to > from
        const absent = layer === 'leave'
        const when = long ? words.span(days[from]!.label, days[to]!.label) : days[from]!.label
        const opens = item.opens ?? item.id
        const on = opens === selected
        return (
          <div key={item.id} role="gridcell" style={{ gridColumn: `${from + 2} / span ${to - from + 1}`, gridRow: lane + 1 }} className="relative z-[1] mx-0.75 flex min-w-0">
            <button
              type="button"
              data-item={opens}
              aria-label={[item.title, when, words.allDay, item.status?.word].filter(Boolean).join(', ')}
              aria-expanded={onSelect ? on : undefined}
              onClick={() => onSelect?.(opens)}
              className={cn(
                'flex min-h-6 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-[7px] border-0 px-2 py-0.75 text-left text-xs font-semibold leading-4',
                LAYER_VALUES[layer],
                absent ? cn(HATCH, 'text-text-primary') : FILLED_BAR.has(layer) ? 'bg-[var(--lyf)] text-[var(--lyi)]' : 'bg-background-tertiary text-text-primary',
                on && !absent && 'shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
                focusRing,
              )}
            >
              <span
                aria-hidden="true"
                className={cn('mt-px inline-grid h-3.5 w-3.5 flex-none place-items-center justify-items-start', absent ? NEUTRAL_BADGE : 'text-[var(--lyb)]')}
              >
                <Glyph className="h-3.25 w-3.25" strokeWidth={2.25} />
              </span>
              <span className="line-clamp-1 min-w-0">
                {keepTogether(long ? item.title : (item.short ?? item.title))}
                {long && item.status && (
                  <>
                    {' '}
                    <em className={cn('ml-1 font-semibold not-italic', item.status.tone && TONE[item.status.tone])}>{item.status.word}</em>
                  </>
                )}
              </span>
            </button>
          </div>
        )
      })}
    </div>
  )
}

interface DayProps {
  items: readonly CalendarItem[]
  own: readonly OwnPeriod[]
  bands: readonly Band[]
  kinds: KindRegistry
  selected?: string
  onSelect?: (id: string) => void
  formatTime: BellWeekProps['formatTime']
  words: WeekWords
}

type Drawn = { item: CalendarItem } | { period: OwnPeriod }

// allow-presentation-style: a box's place comes from the bell and the item's own time
const placeOf = (box: DayBox<Drawn>): CSSProperties => ({ top: box.top, height: box.height, left: box.left, width: box.width, zIndex: box.z })

function Day({ items, own, bands, kinds, selected, onSelect, formatTime, words }: DayProps) {
  const boxes = useMemo(
    () =>
      layoutDay<Drawn>({
        bands,
        items: items.map((item): DayEntry<Drawn> => ({ item: { item }, start: item.startMinute!, end: item.endMinute ?? item.startMinute! })),
        own: own.map((period): DayEntry<Drawn> => ({ item: { period }, start: period.start, end: period.end })),
      }),
    [items, own, bands],
  )
  return boxes.map((box) => {
    if (box.kind === 'more') {
      const titles = (box.more ?? []).flatMap((d) => ('item' in d ? [d.item.title] : []))
      return (
        <span
          key={`more-${idOf(box.item)}`}
          role="img"
          aria-label={words.more(titles.length, titles.join(', '))}
          style={{ top: box.top }}
          className={cn('absolute right-2 z-[6] h-6 min-w-8 rounded-full bg-background-elevated px-2 text-center text-xs font-semibold leading-6 text-text-primary', PILL_LIFT)}
        >
          +{titles.length}
        </span>
      )
    }
    if ('period' in box.item) return <OwnTile key={box.item.period.id} period={box.item.period} box={box} on={box.item.period.id === selected} onSelect={onSelect} />
    const { item } = box.item
    return <ItemTile key={item.id} item={item} box={box} kinds={kinds} on={item.id === selected} onSelect={onSelect} formatTime={formatTime} words={words} />
  })
}

const idOf = (drawn: Drawn) => ('item' in drawn ? drawn.item.id : drawn.period.id)

const TILE = 'absolute box-border flex cursor-pointer flex-col gap-px overflow-hidden rounded-[7px] border-0 text-left text-text-primary'
const TITLE = 'flex-none overflow-hidden text-xs leading-3.75 text-balance hyphens-manual [display:-webkit-box] [-webkit-box-orient:vertical]'
const LINE = 'flex-none overflow-hidden text-xs leading-3.75 hyphens-manual [display:-webkit-box] [-webkit-box-orient:vertical]'

function OwnTile({ period, box, on, onSelect }: { period: OwnPeriod; box: DayBox<Drawn>; on: boolean; onSelect?: (id: string) => void }) {
  const ref = useTileFit<HTMLButtonElement>(box.room, `${period.title}|${period.where}`)
  return (
    <button
      ref={ref}
      type="button"
      data-item={period.id}
      aria-label={period.label}
      aria-expanded={onSelect ? on : undefined}
      onClick={() => onSelect?.(period.id)}
      style={placeOf(box)}
      className={cn(
        TILE,
        'px-1.25 py-1',
        on
          ? '!z-[5] bg-tint-soft shadow-[0_0_0_2px_rgb(var(--background-secondary)),0_0_0_3.5px_rgb(var(--tint))]'
          : 'bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_9%,transparent)]',
        focusRing,
      )}
    >
      <span data-fit="title" className={cn(TITLE, 'font-[650]')}>
        {keepTogether(period.title)}
      </span>
      <span data-fit="line" className={cn(LINE, 'text-text-secondary')}>
        {period.where}
      </span>
    </button>
  )
}

interface ItemTileProps {
  item: CalendarItem
  box: DayBox<Drawn>
  kinds: KindRegistry
  on: boolean
  onSelect?: (id: string) => void
  formatTime: BellWeekProps['formatTime']
  words: WeekWords
}

const SHORT_TILE = 40
// guardrail-allow style/colour-literal: the approved week's own shadow under a stepped-in tile; no theme token carries it
const STEP_LIFT = 'shadow-[-2px_0_0_0_rgb(var(--background-secondary)),0_1px_3px_rgb(0_0_0/0.22)]'

function ItemTile({ item, box, kinds, on, onSelect, formatTime, words }: ItemTileProps) {
  const layer = kinds.layerOf(item.kind) ?? 'events'
  const { glyph: Glyph } = glyphOf(kinds, item.kind)
  const neutral = layer === 'events' || layer === 'holidays'
  const low = box.height < SHORT_TILE
  const half = box.across === 2
  /** Half a day wide and tall enough: the badge stands above the title instead of beside it. */
  const above = half && !low
  const where = item.where ? keepTogether(item.where) : undefined
  const state = item.status?.word ?? where
  const time = formatTime(item.startMinute!)
  const alone = !half && !box.beside
  const title = keepTogether(box.beside ? (item.short ?? item.title) : item.title)
  const short = !box.beside && item.short ? keepTogether(item.short) : undefined
  const tone = item.status?.tone ? TONE[item.status.tone] : 'text-text-secondary'
  const ref = useTileFit<HTMLButtonElement>(box.room, [title, short, time, state, item.who, item.mine, above].join('|'))
  const end = item.endMinute !== undefined ? words.span(time, formatTime(item.endMinute)) : time
  return (
    <button
      ref={ref}
      type="button"
      data-item={item.id}
      aria-label={[item.title, end, item.where, item.who, item.status?.word].filter(Boolean).join(', ')}
      aria-expanded={onSelect ? on : undefined}
      onClick={() => onSelect?.(item.id)}
      style={placeOf(box)}
      className={cn(
        TILE,
        LAYER_VALUES[layer],
        'bg-[var(--lyf)]',
        low && !half ? 'py-0.75' : 'py-1',
        above ? 'pl-1.5' : half ? 'pl-6.25' : 'pl-6.75',
        item.mine ? 'pr-4' : half ? 'pr-1.5' : 'pr-2',
        neutral && 'shadow-[0_0_0_0.5px_color-mix(in_srgb,rgb(var(--text-primary))_14%,transparent),0_1px_2px_color-mix(in_srgb,rgb(var(--text-primary))_10%,transparent)]',
        box.stacked && STEP_LIFT,
        neutral && 'dark:shadow-none',
        on && '!z-[5]',
        on && !neutral && !box.stacked && 'shadow-[0_0_0_2px_rgb(var(--background-secondary)),0_0_0_3.5px_rgb(var(--tint))]',
        item.mine && "after:absolute after:right-1.75 after:top-2 after:h-1.75 after:w-1.75 after:rounded-full after:bg-[var(--lyb)] after:content-['']",
        focusRing,
      )}
    >
      <span data-fit="title" className={cn(TITLE, 'text-[var(--lyi)]', item.mine ? 'font-bold' : 'font-medium')}>
        <span
          aria-hidden="true"
          className={cn(
            'grid h-4 w-4 place-items-center rounded-[5px]',
            above ? 'mb-1' : cn('absolute top-1.25', half ? 'left-1.25' : 'left-1.5'),
            neutral ? NEUTRAL_BADGE : 'bg-[var(--lyb)] text-background-secondary',
          )}
        >
          <Glyph className="h-2.75 w-2.75" strokeWidth={2.4} />
        </span>
        <span data-fit="full">{title}</span>
        {short && (
          <span data-fit="short" hidden>
            {short}
          </span>
        )}
      </span>
      {(alone || state) && (
        <span data-fit="line" className={cn(LINE, 'tabular-nums', tone)}>
          {alone ? time : state}
          {alone && state && <span data-fit="place"> · {state}</span>}
        </span>
      )}
      {!box.beside && item.who && (
        <span data-fit="line" className={cn(LINE, 'tabular-nums text-text-secondary')}>
          {keepTogether(item.who)}
        </span>
      )}
    </button>
  )
}

/** The grid's own arrows: up and down through a day's items, left and right to the nearest item of the next day that has one. */
function moveFocus(event: KeyboardEvent<HTMLElement>, grid: HTMLElement | null): void {
  const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key]
  const from = (event.target as HTMLElement).closest<HTMLElement>('[data-item]')
  if (!step || !from || !grid || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  const cells = [...grid.querySelectorAll<HTMLElement>('[data-day]')]
  const cell = from.closest<HTMLElement>('[data-day]')
  if (!cell) return
  const topOf = (el: HTMLElement) => parseFloat(el.style.top) || 0
  const itemsIn = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[data-item]')].sort((a, b) => topOf(a) - topOf(b))
  const [across, down] = step as [number, number]
  let to: HTMLElement | undefined
  if (down) {
    const list = itemsIn(cell)
    to = list[list.indexOf(from) + down]
  } else {
    for (let i = cells.indexOf(cell) + across; i >= 0 && i < cells.length && !to; i += across) {
      to = itemsIn(cells[i]!).sort((a, b) => Math.abs(topOf(a) - topOf(from)) - Math.abs(topOf(b) - topOf(from)))[0]
    }
  }
  event.preventDefault()
  to?.focus()
}
