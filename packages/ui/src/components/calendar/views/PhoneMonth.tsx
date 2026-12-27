import type { KeyboardEvent } from 'react'
import type { MonthDay, ScheduleDay } from '../engine'
import { cn, focusRing } from '../../../utils'
import { CalendarPane } from './CalendarPane'
import { inSentence, MONTH_WORDS, type MonthWords } from './MonthGrid'
import { ScheduleList, type ScheduleListProps } from './ScheduleList'

export interface PhoneMonthProps extends Omit<ScheduleListProps, 'days' | 'items' | 'onEarlier' | 'onLater'> {
  /** "February 2027". */
  label: string
  /** Built by `monthDays`, whole weeks in order. */
  days: readonly (MonthDay & Omit<ScheduleDay, 'date' | 'closed'>)[]
  /** The seven weekday letters in the week's order. */
  weekdays: readonly { letter: string; name: string }[]
  /** The day listed under the month. */
  picked: string
  onPick: (date: string) => void
  monthWords?: MonthWords
}

const dotsFor = (day: MonthDay) => (day.weekend || day.closed ? 0 : Math.min(3, Math.ceil(day.items.length / 2)))

/** Month on a phone: how busy each day is, a line under the exam days, and the picked day's list. */
export function PhoneMonth({ label, days, weekdays, picked, onPick, monthWords = MONTH_WORDS, className, ...list }: PhoneMonthProps) {
  const day = days.find((each) => each.date === picked)
  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      <CalendarPane className="px-2.5 pb-2 pt-3">
        <div role="group" aria-label={label} className="grid grid-cols-7 gap-0.5 text-center" onKeyDown={moveFocus}>
          {weekdays.map((weekday) => (
            <abbr key={weekday.name} title={weekday.name} className="text-xs font-semibold leading-4.5 text-text-tertiary no-underline">
              {weekday.letter}
            </abbr>
          ))}
          {days.map((each, i) => (
            <PhoneDay key={each.date} day={each} from={!days[i - 1]?.exam} to={!days[i + 1]?.exam} on={each.date === picked} onPick={onPick} words={monthWords} />
          ))}
        </div>
      </CalendarPane>
      {day && (
        <CalendarPane aria-label={day.label}>
          <ScheduleList {...list} days={[{ date: day.date, name: day.name, day: day.day, label: day.label }]} items={day.items} />
        </CalendarPane>
      )}
    </div>
  )
}

interface PhoneDayProps {
  day: PhoneMonthProps['days'][number]
  /** The exam line's ends. */
  from: boolean
  to: boolean
  on: boolean
  onPick: (date: string) => void
  words: MonthWords
}

function PhoneDay({ day, from, to, on, onPick, words }: PhoneDayProps) {
  const off = day.weekend || day.closed !== undefined
  return (
    <button
      type="button"
      data-day={day.date}
      aria-label={[day.label, off && words.noSchool.toLowerCase(), day.exams && inSentence(day.exams), words.count(day.items.length)].filter(Boolean).join(', ')}
      // The picked day is the current one of the set; today says it is today.
      aria-current={day.today ? 'date' : on ? 'true' : undefined}
      onClick={() => onPick(day.date)}
      className={cn(
        'relative flex h-11 flex-col items-center gap-0.5 rounded-xl border-0 bg-transparent px-0 pb-0 pt-1.5 text-base font-medium leading-5.5 tabular-nums',
        (day.outside || off) && 'text-text-tertiary',
        on && 'bg-tint-soft font-bold text-tint-ink shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]',
        focusRing,
      )}
    >
      <span className={cn('-mt-1 grid h-7.5 w-7.5 place-items-center rounded-full', day.today && 'bg-tint font-bold text-on-tint')}>{day.number}</span>
      <span aria-hidden="true" className="flex h-1.25 justify-center gap-0.75">
        {Array.from({ length: dotsFor(day) }, (_, i) => (
          <i key={i} className="h-1.25 w-1.25 rounded-full bg-text-tertiary" />
        ))}
      </span>
      {day.exam && <i data-exam="" className={cn('absolute bottom-0.75 h-1 bg-area-academics-mark', from ? cn('left-2', !to && 'rounded-l-xs') : '-left-px', to ? 'right-2 rounded-r-xs' : '-right-px')} />}
    </button>
  )
}

function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  const step = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (!step || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  const cells = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-day]')]
  const from = cells.indexOf(event.target as HTMLElement)
  if (from < 0) return
  event.preventDefault()
  cells[from + step]?.focus()
}
