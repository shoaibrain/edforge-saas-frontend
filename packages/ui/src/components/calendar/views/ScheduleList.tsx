/**
 * Schedule: what is next, a list by day from today on. Each row gives the time
 * and its period, the kind's glyph on its layer's fill, the title, then a
 * status word for whoever acts on it, where and who. Weeks arrive as the person
 * scrolls, both ways, and only the days near the screen are drawn (CL-6).
 */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, Link } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { scrollContainerOf } from '../../table/virtual'
import { glyphOf, keepTogether, periodAt, scheduleGroups, type BellPeriod, type CalendarItem, type KindRegistry, type ScheduleDay, type ScheduleGroup } from '../engine'
import { HATCH, LAYER_VALUES } from './layer-style'
import { SCHEDULE_WORDS, type ScheduleWords } from './schedule-model'

export interface ScheduleListProps {
  /** Every day of the weeks loaded so far, in order. */
  days: readonly ScheduleDay[]
  items: readonly CalendarItem[]
  kinds: KindRegistry
  /** ISO day at the school. */
  today: string
  /** The school's timetable, for the period under each time. */
  bell?: readonly BellPeriod[]
  /** Something is being looked for: closed days leave the list. */
  finding?: boolean
  /** The row whose quick look is open. */
  selected?: string
  onSelect?: (id: string) => void
  /** Asks for the week before the first day, or after the last; absent at the end of what the school has. */
  onEarlier?: () => void
  onLater?: () => void
  formatTime: (minute: number) => string
  words?: ScheduleWords
  className?: string
}

/** How far from the screen a day is drawn, and the next week asked for. */
const REACH = 800
const HAIR = 'border-separator'

export function ScheduleList({ days, items, kinds, today, bell = [], finding, selected, onSelect, onEarlier, onLater, formatTime, words = SCHEDULE_WORDS, className }: ScheduleListProps) {
  const list = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const groups = scheduleGroups({ days, items, kinds, today, finding })
  useWeeks({ list, end, first: days[0]?.date, last: days[days.length - 1]?.date, onEarlier, onLater })
  return (
    <div ref={list} className={cn('min-w-0 text-sm leading-5.5 text-text-primary [overflow-anchor:none]', className)}>
      {groups.map((group) => (
        <DayGroup key={group.day.date} group={group} kinds={kinds} bell={bell} selected={selected} onSelect={onSelect} formatTime={formatTime} words={words} />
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
 * Asks for the next week as the end comes near, and for the one before when the
 * person scrolls up to the start. A week added above moves the scroll by its own
 * height, so what is being read stays where it is.
 */
function useWeeks({ list, end, first, last, onEarlier, onLater }: WeeksInput) {
  const ask = useRef({ onEarlier, onLater })
  ask.current = { onEarlier, onLater }
  const more = !!onLater
  const before = !!onEarlier

  useEffect(() => {
    const el = end.current
    if (!el || !more || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && ask.current.onLater?.(), {
      root: scrollContainerOf(el),
      rootMargin: `0px 0px ${REACH}px 0px`,
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [end, last, more])

  useEffect(() => {
    const el = list.current
    if (!el || !before) return
    const scroller = scrollContainerOf(el)
    const target: HTMLElement | Window = scroller ?? window
    const place = () => scroller?.scrollTop ?? window.scrollY
    let at = place()
    let asked = false
    const near = () => {
      const top = el.getBoundingClientRect().top - (scroller?.getBoundingClientRect().top ?? 0)
      if (asked || top < -REACH) return
      asked = true
      ask.current.onEarlier?.()
    }
    const onScroll = () => {
      const now = place()
      if (now < at) near()
      at = now
    }
    const onWheel = (event: Event) => {
      if ((event as WheelEvent).deltaY < 0) near()
    }
    target.addEventListener('scroll', onScroll, { passive: true })
    target.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      target.removeEventListener('scroll', onScroll)
      target.removeEventListener('wheel', onWheel)
    }
  }, [list, first, before])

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

interface DayGroupProps extends Pick<ScheduleListProps, 'kinds' | 'selected' | 'onSelect' | 'formatTime'> {
  group: ScheduleGroup
  bell: readonly BellPeriod[]
  words: ScheduleWords
}

/** One day. Away from the screen it keeps its height and draws nothing. */
function DayGroup({ group, kinds, bell, selected, onSelect, formatTime, words }: DayGroupProps) {
  const { day, rows } = group
  const ref = useRef<HTMLDivElement>(null)
  const away = useAway(ref)
  return (
    <div ref={ref} role="group" aria-label={day.label} data-date={day.date} style={away === undefined ? undefined : { height: away }}>
      {away === undefined && (
        <>
          <div
            className={cn(
              'sticky top-[calc(var(--ef-bar-h,0px)+var(--ef-cal-bar-h,0px))] z-[1] flex items-baseline gap-2 border-b-[0.5px] bg-[color-mix(in_srgb,rgb(var(--background-secondary))_92%,transparent)] px-4.5 pb-2 pt-3 backdrop-blur-[12px] phone:px-3.5',
              HAIR,
            )}
          >
            <b className="text-phone-subhead font-bold leading-5">{day.name}</b>
            <span className="text-phone-footnote leading-4.5 text-text-secondary">
              {day.day} · {day.closed === undefined ? words.count(rows.length) : words.closedNote}
            </span>
          </div>
          {day.closed !== undefined && <ClosedRow reason={day.closed} kinds={kinds} words={words} />}
          {rows.map((item) => (
            <ItemRow key={item.id} item={item} kinds={kinds} bell={bell} on={item.id === selected} onSelect={onSelect} formatTime={formatTime} words={words} />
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

const ROW = 'flex min-h-15 w-full items-center gap-3.5 border-b-[0.5px] px-4.5 py-2 text-left phone:gap-3 phone:px-3.5 phone:py-2.5'
const TIME = 'flex w-21 flex-none flex-col phone:w-17.5'
const TILE = 'grid h-7 w-7 flex-none place-items-center rounded-lg'

function ClosedRow({ reason, kinds, words }: { reason: string; kinds: KindRegistry; words: ScheduleWords }) {
  const { glyph: Glyph } = glyphOf(kinds, 'holiday')
  return (
    <div className={cn(ROW, HAIR, 'text-text-secondary')}>
      <span className={TIME}>
        <b className="whitespace-nowrap text-sm font-semibold leading-4.5 tabular-nums">{words.allDay}</b>
      </span>
      <span aria-hidden="true" className={cn(TILE, LAYER_VALUES.holidays, 'bg-[var(--lyf)] text-[var(--lyb)]')}>
        <Glyph className="h-4.5 w-4.5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-phone-subhead font-semibold leading-5">{words.closed}</b>
        <span className="text-phone-footnote leading-4.5">{reason}</span>
      </span>
    </div>
  )
}

interface ItemRowProps extends Pick<ScheduleListProps, 'kinds' | 'onSelect' | 'formatTime'> {
  item: CalendarItem
  bell: readonly BellPeriod[]
  on: boolean
  words: ScheduleWords
}

const ItemRow = memo(function ItemRow({ item, kinds, bell, on, onSelect, formatTime, words }: ItemRowProps) {
  const layer = kinds.layerOf(item.kind) ?? 'events'
  const { glyph: Glyph, word } = glyphOf(kinds, item.kind)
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
    <button
      type="button"
      data-item={item.id}
      aria-current={on || undefined}
      onClick={() => onSelect?.(item.id)}
      className={cn(ROW, HAIR, 'cursor-pointer', on ? 'bg-background-tertiary' : 'hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_4%,transparent)]', focusRing, 'focus-visible:ring-inset')}
    >
      <span className={TIME}>
        <b className="whitespace-nowrap text-sm font-semibold leading-4.5 tabular-nums">{minute === undefined ? words.allDay : formatTime(minute)}</b>
        {under && <i className="text-xs not-italic leading-4 text-text-secondary">{under}</i>}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          TILE,
          LAYER_VALUES[layer],
          layer === 'leave' ? cn(HATCH, 'text-[var(--lyb)]') : 'bg-[var(--lyf)] text-[var(--lyb)]',
          layer === 'events' && 'shadow-[inset_0_0_0_0.5px_color-mix(in_srgb,rgb(var(--text-primary))_18%,transparent)]',
        )}
      >
        <Glyph className="h-4.5 w-4.5" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-phone-subhead font-semibold leading-5">
          {keepTogether(item.title)}
          {item.fromOrganization && (
            <span title={words.fromOrganization} className="ml-1.5 mr-1 inline-flex align-[-1px] text-text-secondary">
              <Link aria-hidden="true" className="h-3 w-3" strokeWidth={1.75} />
              <span className="sr-only">, {words.fromOrganization}</span>
            </span>
          )}
        </b>
        {parts.length > 0 && (
          <span className="text-phone-footnote leading-4.5 text-text-secondary">{parts.flatMap((part, i) => (i === 0 ? [part] : [' · ', part]))}</span>
        )}
      </span>
      <ChevronRight aria-hidden="true" className="hidden h-4.5 w-4.5 flex-none text-text-tertiary phone:block" strokeWidth={1.75} />
    </button>
  )
})
