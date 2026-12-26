/**
 * Week on a phone: seven days in a strip, the picked day as a list, and one line
 * for what the next day holds. Dots under a day say how full it is, one for
 * every two timed items, up to three.
 */
import { useId, useRef, type KeyboardEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { dayRows, type CalendarItem, type ScheduleDay } from '../engine'
import { CalendarPane } from './CalendarPane'
import { ScheduleList, type ScheduleListProps } from './ScheduleList'
import { SCHEDULE_WORDS } from './schedule-model'

export interface PhoneWeekDay extends ScheduleDay {
  /** "W". */
  initial: string
  /** "10". */
  number: string
  /** "Wednesday". */
  weekday: string
  /** Outside the school's week. */
  off?: boolean
}

export interface PhoneWeekProps extends Omit<ScheduleListProps, 'days' | 'onEarlier' | 'onLater' | 'finding'> {
  /** The seven days of the week. */
  days: readonly PhoneWeekDay[]
  picked: string
  onPick: (date: string) => void
  /** The address of a day, for the line that leads to the next one. */
  dayHref: (date: string) => string
}

const dotsFor = (items: readonly CalendarItem[], date: string) => Math.min(3, Math.ceil(items.filter((item) => item.startMinute !== undefined && item.start <= date && (item.end ?? item.start) >= date).length / 2))

export function PhoneWeek({ days, picked, onPick, dayHref, className, ...list }: PhoneWeekProps) {
  const { items, kinds, words = SCHEDULE_WORDS } = list
  const id = useId()
  const strip = useRef<HTMLDivElement>(null)
  const at = days.findIndex((day) => day.date === picked)
  const day = days[at]
  const next = days[at + 1]
  const ahead = day && !day.off && next && !next.off && next.closed === undefined ? dayRows(items, next.date, kinds) : undefined
  // Who is away stands first in the list, but it is not what the day is about.
  const first = ahead?.find((item) => kinds.layerOf(item.kind) !== 'leave') ?? ahead?.[0]

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const to = days[at + step]
    if (!step || !to) return
    event.preventDefault()
    onPick(to.date)
    strip.current?.querySelector<HTMLElement>(`[data-date="${to.date}"]`)?.focus()
  }

  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      <div ref={strip} role="tablist" aria-label={words.thisWeek} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-0.5">
        {days.map((each) => (
          <button
            key={each.date}
            type="button"
            role="tab"
            data-date={each.date}
            // The tab is named by what it shows, as the frame has it; the full date describes it.
            aria-describedby={`${id}-${each.date}`}
            aria-selected={each.date === picked}
            aria-current={each.date === list.today ? 'date' : undefined}
            tabIndex={each.date === picked ? 0 : -1}
            onClick={() => onPick(each.date)}
            className={cn('flex cursor-pointer flex-col items-center gap-0.5 rounded-[14px] py-1.5 text-center text-text-primary', each.date === picked && 'bg-background-secondary', focusRing)}
          >
            <i className={cn('text-xs not-italic leading-4', each.off ? 'text-text-tertiary' : 'text-text-secondary')}>{each.initial}</i>
            <b
              className={cn(
                'h-7.5 min-w-8.5 rounded-full text-phone-body font-semibold leading-7.5 tabular-nums',
                each.date === list.today ? 'bg-tint text-on-tint' : each.off && 'text-text-tertiary',
              )}
            >
              {each.number}
            </b>
            <span aria-hidden="true" className="flex h-1.25 justify-center gap-0.75">
              {Array.from({ length: dotsFor(items, each.date) }, (_, i) => (
                <i key={i} className="h-1.25 w-1.25 rounded-full bg-text-tertiary" />
              ))}
            </span>
          </button>
        ))}
      </div>
      {days.map((each) => (
        <span key={each.date} id={`${id}-${each.date}`} hidden>
          {each.label}
        </span>
      ))}
      {day && (
        <CalendarPane role="tabpanel" aria-label={day.label}>
          <ScheduleList {...list} days={[day]} today={day.date} words={words} />
        </CalendarPane>
      )}
      {next && ahead && (
        <a
          href={dayHref(next.date)}
          onClick={(press) => {
            if (press.metaKey || press.ctrlKey || press.shiftKey) return
            press.preventDefault()
            onPick(next.date)
          }}
          className={cn('flex min-h-11 items-center gap-1.5 rounded-2xl border-[0.5px] border-separator bg-background-secondary pl-4 pr-3.5 text-left text-sm leading-5 text-text-secondary no-underline tabular-nums', focusRing)}
        >
          <span className="truncate">{words.next(next.name, ahead.length, first && (first.short ?? first.title))}</span>{' '}
          <b className="ml-auto inline-flex flex-none items-center gap-0.5 whitespace-nowrap font-semibold text-tint-ink">
            {words.see(next.weekday)}
            <ChevronRight aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.75} />
          </b>
        </a>
      )}
    </div>
  )
}
