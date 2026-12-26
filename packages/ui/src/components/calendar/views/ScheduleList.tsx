/**
 * Schedule: what is next, a list by day from today on. Each row gives the time
 * and its period, the kind's glyph on its layer's fill, the title, then a
 * status word for whoever acts on it, where and who. Weeks arrive as the person
 * scrolls, both ways, and only the days near the screen are drawn (CL-6).
 */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../../utils'
import { scrollContainerOf } from '../../table/virtual'
import { glyphOf, keepTogether, periodAt, scheduleGroups, type BellPeriod, type CalendarItem, type KindRegistry, type ScheduleDay, type ScheduleGroup } from '../engine'
import { HAIR, ItemRow, ListHeading, ROW, TIME } from './ItemRow'
import { KindTile } from './KindMark'
import { SCHEDULE_WORDS, type ScheduleWords } from './schedule-model'

export interface ScheduleListProps {
  /** Every day of the weeks loaded so far, in order. */
  days: readonly ScheduleDay[]
  items: readonly CalendarItem[]
  kinds: KindRegistry
  /** ISO day at the school. */
  today: string
  /** One day's timetable, for the period under each time. */
  bell?: readonly BellPeriod[]
  /** The day `bell` was read for. A half or exam day rings differently, so no other day is named from it. */
  bellDate?: string
  /** Something is being looked for: closed days leave the list. */
  finding?: boolean
  /** The row whose quick look is open. */
  selected?: string
  onSelect?: (id: string) => void
  /** The address with a row's quick look open, for a new tab. */
  hrefFor?: (id: string) => string
  /** Asks for the week before the first day, or after the last; absent at the end of what the school has. */
  onEarlier?: () => void
  onLater?: () => void
  formatTime: (minute: number) => string
  words?: ScheduleWords
  className?: string
}

/** How far from the screen a day is drawn. */
const REACH = 800
/** How near the end of the list the next week is asked for. */
const NEAR = 200
/** A finger has to travel this far before it counts as a move. */
const SWIPE = 24

const NO_BELL: readonly BellPeriod[] = []

export function ScheduleList({ days, items, kinds, today, bell = NO_BELL, bellDate, finding, selected, onSelect, hrefFor, onEarlier, onLater, formatTime, words = SCHEDULE_WORDS, className }: ScheduleListProps) {
  const list = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const groups = scheduleGroups({ days, items, kinds, today, finding })
  useWeeks({ list, end, first: days[0]?.date, last: days[days.length - 1]?.date, onEarlier, onLater })
  return (
    <div ref={list} className={cn('min-w-0 text-sm leading-5.5 text-text-primary [overflow-anchor:none]', className)}>
      {groups.map((group) => (
        <DayGroup key={group.day.date} group={group} kinds={kinds} bell={group.day.date === bellDate ? bell : NO_BELL} selected={selected} onSelect={onSelect} hrefFor={hrefFor} formatTime={formatTime} words={words} />
      ))}
      {onLater && <div ref={end} aria-hidden="true" />}
    </div>
  )
}

interface WeeksInput {
  list: React.RefObject<HTMLDivElement | null>
  end: React.RefObject<HTMLDivElement | null>
  first?: string
  last?: string
  onEarlier?: () => void
  onLater?: () => void
}

/**
 * Asks for the next week, or the one before, only when the person moves that way:
 * a short week at rest reads nothing more. A week added above moves the scroll by
 * its own height, so what is being read stays where it is.
 */
function useWeeks({ list, end, first, last, onEarlier, onLater }: WeeksInput) {
  const ask = useRef({ onEarlier, onLater })
  ask.current = { onEarlier, onLater }
  const more = !!onLater
  const before = !!onEarlier

  useEffect(() => {
    const el = list.current
    if (!el || (!before && !more)) return
    const scroller = scrollContainerOf(el)
    const target: HTMLElement | Window = scroller ?? window
    const place = () => scroller?.scrollTop ?? window.scrollY
    const frame = () => scroller?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
    let at = place()
    let touched: number | undefined
    const asked = { earlier: false, later: false }
    // One week each way per gesture: a week is asked for again only once the days have changed.
    const toward = (by: number) => {
      if (by < 0 && !asked.earlier && el.getBoundingClientRect().top - frame().top >= -REACH) {
        asked.earlier = true
        ask.current.onEarlier?.()
      }
      if (by > 0 && !asked.later && end.current && end.current.getBoundingClientRect().top - frame().bottom <= NEAR) {
        asked.later = true
        ask.current.onLater?.()
      }
    }
    const onScroll = () => {
      const now = place()
      toward(now - at)
      at = now
    }
    // A list shorter than the screen doesn't scroll, so the wheel and the finger are heard as well.
    const onWheel = (event: Event) => toward((event as WheelEvent).deltaY)
    const onTouchStart = (event: Event) => {
      touched = (event as TouchEvent).touches[0]?.clientY
    }
    const onTouchMove = (event: Event) => {
      const y = (event as TouchEvent).touches[0]?.clientY
      if (touched !== undefined && y !== undefined && Math.abs(touched - y) > SWIPE) toward(touched - y)
    }
    const heard = [
      ['scroll', onScroll],
      ['wheel', onWheel],
      ['touchstart', onTouchStart],
      ['touchmove', onTouchMove],
    ] as const
    for (const [name, on] of heard) target.addEventListener(name, on, { passive: true })
    return () => {
      for (const [name, on] of heard) target.removeEventListener(name, on)
    }
  }, [list, end, first, last, before, more])

  const drawn = useRef(first)
  useLayoutEffect(() => {
    const el = list.current
    const was = drawn.current
    drawn.current = first
    if (!el || !first || !was || first >= was) return
    const old = [...el.children].find((child) => (child as HTMLElement).dataset.date !== undefined && (child as HTMLElement).dataset.date! >= was)
    const added = (old ?? el.lastElementChild)?.getBoundingClientRect()
    if (!added) return
    const height = (old ? added.top : added.bottom) - el.getBoundingClientRect().top
    if (height > 0) (scrollContainerOf(el) ?? window).scrollBy({ top: height, behavior: 'instant' })
  }, [list, first])
}

interface DayGroupProps extends Pick<ScheduleListProps, 'kinds' | 'selected' | 'onSelect' | 'hrefFor' | 'formatTime'> {
  group: ScheduleGroup
  bell: readonly BellPeriod[]
  words: ScheduleWords
}

/** One day. Away from the screen it keeps its height and draws nothing. */
function DayGroup({ group, kinds, bell, selected, onSelect, hrefFor, formatTime, words }: DayGroupProps) {
  const { day, rows } = group
  const ref = useRef<HTMLDivElement>(null)
  const away = useAway(ref)
  return (
    <div ref={ref} role="group" aria-label={day.label} data-date={day.date} style={away === undefined ? undefined : { height: away }}>
      {away === undefined && (
        <>
          <ListHeading sticky name={day.name} note={`${day.day} · ${day.closed === undefined ? words.count(rows.length) : words.closedNote}`} />
          {day.closed !== undefined && <ClosedRow reason={day.closed} kinds={kinds} words={words} />}
          {rows.map((item) => (
            <ScheduleRow key={item.id} item={item} kinds={kinds} bell={bell} on={item.id === selected} hrefFor={hrefFor} onSelect={onSelect} formatTime={formatTime} words={words} />
          ))}
        </>
      )}
    </div>
  )
}

/** The day's height once it is far from the screen; undefined while it should be drawn. */
function useAway(ref: React.RefObject<HTMLDivElement | null>): number | undefined {
  const [away, setAway] = useState<number>()
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver(
      (seen) => {
        const entry = seen[seen.length - 1]!
        // A day holding the keyboard stays drawn, or its focus would be lost.
        if (entry.isIntersecting || el.contains(document.activeElement)) setAway(undefined)
        else setAway((height) => height ?? entry.boundingClientRect.height)
      },
      { root: scrollContainerOf(el), rootMargin: `${REACH}px 0px` },
    )
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref])
  return away
}

function ClosedRow({ reason, kinds, words }: { reason: string; kinds: KindRegistry; words: ScheduleWords }) {
  return (
    <div className={cn(ROW, HAIR, 'text-text-secondary')}>
      <span className={TIME}>
        <b className="whitespace-nowrap text-sm font-semibold leading-4.5 tabular-nums">{words.allDay}</b>
      </span>
      <KindTile kind="holiday" kinds={kinds} />
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-phone-subhead font-semibold leading-5">{words.closed}</b>
        <span className="text-phone-footnote leading-4.5">{reason}</span>
      </span>
    </div>
  )
}

interface ScheduleRowProps extends Pick<ScheduleListProps, 'kinds' | 'onSelect' | 'hrefFor' | 'formatTime'> {
  item: CalendarItem
  bell: readonly BellPeriod[]
  on: boolean
  words: ScheduleWords
}

const ScheduleRow = memo(function ScheduleRow({ item, kinds, bell, on, onSelect, hrefFor, formatTime, words }: ScheduleRowProps) {
  const { word } = glyphOf(kinds, item.kind)
  const minute = item.startMinute
  const at = minute === undefined ? undefined : periodAt(minute, bell)
  const under = minute === undefined ? (item.dayWord ?? word) : at === 'before' ? words.beforeSchool : at === 'after' ? words.afterSchool : at?.name
  const tone = item.status?.tone
  const parts = [
    item.whose && (
      <span key="whose" className="font-semibold text-text-primary">
        {item.whose}
      </span>
    ),
    item.status && (
      <span key="status" className={cn(tone && 'font-semibold', tone === 'warning' && 'text-state-warning-fg', tone === 'danger' && 'text-state-danger-fg')}>
        {item.status.word}
      </span>
    ),
    item.where && keepTogether(item.where),
    item.who && keepTogether(item.who),
  ].filter(Boolean)
  return (
    <ItemRow
      id={item.id}
      kind={item.kind}
      kinds={kinds}
      title={keepTogether(item.title)}
      time={minute === undefined ? words.allDay : formatTime(minute)}
      under={under}
      detail={parts.length > 0 && parts.flatMap((part, i) => (i === 0 ? [part] : [' · ', part]))}
      organization={item.fromOrganization ? words.fromOrganization : undefined}
      href={hrefFor?.(item.id)}
      on={on}
      onSelect={onSelect}
    />
  )
})
