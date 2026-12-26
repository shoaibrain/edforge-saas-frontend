/** Week, Schedule, Month, Term and Year in their pane; a phone opens what is tapped in a sheet. */
import {
  BellWeek,
  CalendarPane,
  dayLookOf,
  monthDays,
  MonthGrid,
  PhoneMonth,
  PhoneWeek,
  QuickLookColumn,
  QuickLookPopover,
  QuickLookSheet,
  ScheduleList,
  schoolWeekdays,
  TERM_WORDS,
  TermGrid,
  termWeeks,
  YearGrid,
  yearMonth,
  type BellWeekDay,
  type MonthDate,
} from '@edforge/ui'
import type { useOwnPeriods, useSchoolDates } from '../../../components/calendar'
import { clockWords, dayName, phoneWeekDays, WEEKDAYS, weekdayOf, weekOrder, type ListDay } from './dates'
import { itemLook } from './looks'
import { StepLink } from './StepLink'
import type { Scene } from './scene'
import { leadLayer } from './views'
import { WORDS } from './words'

type SchoolDates = NonNullable<ReturnType<typeof useSchoolDates>['dates']>

function PhoneLook({ scene }: { scene: Scene }) {
  const look = itemLook(scene)
  return <QuickLookSheet kinds={scene.kinds} onClose={scene.onClose} look={look?.look} actions={look?.actions} />
}

const inList = ({ kinds, today, bell, selected, onSelect, hrefFor, items }: Scene) => ({ kinds, today, bell, selected, onSelect, hrefFor, items, formatTime: clockWords })

export function WeekPane({ scene, days, own }: { scene: Scene; days: readonly BellWeekDay[]; own: ReturnType<typeof useOwnPeriods>['periods'] }) {
  const { dates, phone, place, role, today, weekend, clock } = scene
  if (phone) {
    return (
      <>
        <PhoneWeek {...inList(scene)} days={phoneWeekDays(dates, days, { today, weekend, family: role === 'parent' })} picked={place.day} onPick={(day) => place.move({ day })} dayHref={(day) => place.hrefOf({ day })} />
        <PhoneLook scene={scene} />
      </>
    )
  }
  const look = itemLook(scene)
  return (
    <CalendarPane aria-label={WORDS.week(dates.shortDay((days.find((day) => !day.off) ?? days[0]!).date))}>
      <BellWeek days={days} bell={scene.bell} items={scene.items} own={own} kinds={scene.kinds} now={clock} selected={scene.selected} onSelect={scene.onSelect} formatTime={clockWords} look={look && <QuickLookPopover {...look} />} />
    </CalendarPane>
  )
}

export function SchedulePane({ scene, days, onEarlier, onLater }: { scene: Scene; days: readonly ListDay[]; onEarlier?: () => void; onLater?: () => void }) {
  const look = scene.phone ? undefined : itemLook(scene)
  return (
    <>
      <CalendarPane aside={look && <QuickLookColumn {...look} />}>
        <ScheduleList {...inList(scene)} bellDate={scene.bellDate} days={days} finding={scene.filters.find.trim() !== ''} onEarlier={onEarlier} onLater={onLater} />
      </CalendarPane>
      {scene.phone && <PhoneLook scene={scene} />}
    </>
  )
}

export function MonthPane({ scene, weeks, school }: { scene: Scene; weeks: readonly MonthDate[]; school: SchoolDates }) {
  const { dates, kinds, items, place, role, today, weekend, weekStart, phone, selected, onSelect, onClose, filters } = scene
  const lead = leadLayer(role)
  // A hidden layer, and what Find leaves out, take their marks with them.
  const shown = new Set(items.map((item) => item.id))
  const marks = { ...school, closures: school.closures.filter((shut) => shown.has(shut.id)), exams: filters.hidden.has('exams') ? [] : school.exams.filter((exam) => shown.has(exam.id)) }
  // The rule under the days says when a term's exams run, so its item is no line in them.
  const ruled = new Set(school.exams.map((exam) => exam.id))
  const onDays = items.map((item) => (ruled.has(item.id) ? { ...item, opens: item.opens ?? item.id } : item))
  const days = monthDays(weeks, onDays, { dates: marks, kinds, today, ...(lead && { lead }) }).map((day) => ({
    ...day,
    label: dates.day(day.date),
    name: dayName(day.date, today),
    day: dates.day(day.date),
    ...(day.number === '1' && { month: dates.month(day.date) }),
  }))
  const label = dates.monthYear(place.day)
  if (phone) {
    return (
      <>
        <PhoneMonth
          {...inList(scene)}
          label={label}
          days={days}
          weekdays={weekOrder(weekStart).map((day) => ({ name: WEEKDAYS[day]!, letter: WEEKDAYS[day]![0]! }))}
          picked={place.day}
          onPick={(day) => place.move({ day })}
        />
        <PhoneLook scene={scene} />
      </>
    )
  }
  const open = days.find((day) => day.date === selected)
  return (
    <CalendarPane aria-label={label}>
      <MonthGrid
        label={label}
        days={days}
        weekdays={weekOrder(weekStart).map((day) => ({ name: WEEKDAYS[day]!, short: WEEKDAYS[day]!.slice(0, 3), weekend: weekend.includes(day) }))}
        kinds={kinds}
        lead={lead}
        selected={selected}
        onSelect={onSelect}
        look={
          open && (
            <QuickLookPopover
              look={dayLookOf(open, { kinds, title: dates.weekday(open.date), period: scene.term })}
              kinds={kinds}
              onClose={onClose}
              actions={<StepLink href={place.hrefOf({ view: 'day', day: open.date })}>{WORDS.showDay}</StepLink>}
            />
          )
        }
      />
    </CalendarPane>
  )
}

const marksOf = ({ filters }: Scene, school: SchoolDates) => (filters.hidden.has('exams') ? { ...school, exams: [] } : school)

export function TermPane({ scene, school, term }: { scene: Scene; school: SchoolDates; term: { name: string; start: string; end: string } }) {
  const { dates, place, role, today, weekend, weekStart } = scene
  const model = termWeeks(marksOf(scene, school), {
    ...term,
    today,
    formatWeekday: (iso) => WEEKDAYS[weekdayOf(iso)]!,
    words: role === 'teacher' ? { ...TERM_WORDS, lastDay: 'scores due' } : TERM_WORDS,
  })
  return (
    <CalendarPane aria-label={term.name} className="phone:rounded-[18px]">
      <TermGrid
        term={model}
        name={term.name}
        today={today}
        weekdays={schoolWeekdays({ weekStart, weekend }).map((day) => ({ name: WEEKDAYS[day]!, letter: WEEKDAYS[day]![0]! }))}
        formatNumber={dates.number}
        formatDate={dates.shortDay}
        hrefFor={(start) => place.hrefOf({ view: 'week', day: start })}
        onOpen={(start) => place.open({ view: 'week', day: start })}
      />
    </CalendarPane>
  )
}

export function YearPane({ scene, school }: { scene: Scene; school: SchoolDates }) {
  const { dates, place, today, weekStart } = scene
  const marks = marksOf(scene, school)
  const starts = [dates.monthStart(school.start)]
  while (starts.length < 12) starts.push(dates.nextMonth(starts[starts.length - 1]!))
  const months = starts.map((start) => ({ id: start, name: dates.month(start), year: dates.year(start), ...yearMonth(dates.monthDays(start), marks, today) }))
  const dayIn = (start: string) => (dates.monthStart(today) === start ? today : start)
  return (
    <CalendarPane aria-label={dates.schoolYear(school.start, school.end)} className="phone:rounded-[18px]">
      <YearGrid
        months={months}
        weekdays={weekOrder(weekStart).map((day) => WEEKDAYS[day]![0]!)}
        hrefFor={(start) => place.hrefOf({ view: 'month', day: dayIn(start) })}
        onOpen={(start) => place.open({ view: 'month', day: dayIn(start) })}
      />
    </CalendarPane>
  )
}
