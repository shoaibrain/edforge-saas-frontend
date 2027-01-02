/**
 * Calendar on the approved v2 design (shell/calendar): the head with the date
 * line and the time controls, the row of layers and Find, and one of six views.
 * The day and the view live in the address. Left out until they are drawn: what
 * "+N" opens and drag (ruling 20:38).
 */
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { addIsoDays, useSchoolToday } from '@edforge/date-utils'
import {
  CALENDAR_ERROR_WORDS,
  CALENDAR_LAYERS,
  CalendarBar,
  CalendarPane,
  CalendarSkeleton,
  cn,
  ErrorState,
  HeadControls,
  LoadingState,
  OfflineBanner,
  Segmented,
  TimeActions,
  useCalendarFilters,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTimeKeys,
  VIEW_KEYS,
  type CalendarRange,
  type TimePeriod,
} from '@edforge/ui'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { isTermDate, useCalendarRead, useOwnPeriods, useSchoolBell, useSchoolBells, useSchoolDates, useSchoolTerm, useSchoolWeek } from '../../../components/calendar'
import type { V2Role } from '../../../config/nav-v2'
import { useParentChildren } from '../../../hooks/useParentChildren'
import { useSettings, useShell } from '../../../lib/shell-context'
import { clockWords, createDates, listDays, weekDays, weekLine, weekStartOf } from './dates'
import { DateLine } from './DateLine'
import { DaySkeleton, LeaderDay, OwnDayPane } from './DayPane'
import { EmptyPane } from './EmptyPane'
import { FAILED_LINE } from './failed-line'
import { ADD_WORDS } from './new-event/words'
import { NewEventSheet } from './new-event/NewEventSheet'
import { useNewEvent } from './new-event/useNewEvent'
import { MonthPane, SchedulePane, TermPane, WeekPane, YearPane } from './panes'
import type { Scene } from './scene'
import { SubscribeSheet } from './subscribe/SubscribeSheet'
import { usePlaceInTime } from './usePlaceInTime'
import { usePhoneTitle } from './usePhoneTitle'
import { useSchoolClock } from './useSchoolClock'
import { comingUpTo, examsBegin, leads, nextClass, onlyView, opensOn, PERIODS, step, termFor } from './views'
import { showing, WORDS } from './words'

const SEGMENTS = PERIODS.map((value) => ({ value, label: WORDS.views[value], ...(VIEW_KEYS[value] && { key: VIEW_KEYS[value] }) }))

export function CalendarPage({ role }: { role: V2Role }) {
  useFramePage({ wide: true })
  const settings = useSettings()
  const today = useSchoolToday()
  const clock = useSchoolClock()
  const phone = useIsPhone()
  // The dock carries Add on a phone and an iPad.
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const online = useOnlineStatus()
  const { children } = useParentChildren()
  const dates = useMemo(() => createDates(settings?.calendarSystem), [settings?.calendarSystem])
  const weekStart = settings?.weekStartsOn === 'monday' ? 1 : 0

  const only = onlyView(role)
  const findCover = useAcadFlag('acadTodayFindCover')
  const address = usePlaceInTime(opensOn(role, phone), today, phone ? 'schedule' : 'week')
  // On a phone a new event is written over the Schedule, whichever view it was opened from.
  const shown = only ?? (phone && address.add ? 'schedule' : undefined)
  const place = shown ? { ...address, view: shown } : address
  const { view } = place
  const event = useNewEvent(role, place, clock, online)
  // The calendar beside the form follows the event to the day it lands on; a phone's Schedule behind it stays put.
  const day = event.open && !phone ? event.draft.date : place.day
  const [period, setPeriod] = useState<TimePeriod>(view === 'schedule' ? 'week' : view)
  const filters = useCalendarFilters()
  const [picked, setPicked] = useState<{ at: string; id?: string }>()
  const { activeSchoolId, activeSchool } = useShell()
  // Counted, so each opening starts from what the server says and the sheet can slide away.
  const [subscribe, setSubscribe] = useState({ open: false, times: 0 })
  const [loaded, setLoaded] = useState({ day, back: 0, on: 0 })
  const weeks = loaded.day === day ? loaded : { day, back: 0, on: 0 }

  const school = useSchoolDates()
  const { days: schoolDays, isLoading: weekLoading } = useSchoolWeek()
  const weekend = useMemo(() => (schoolDays.length ? [0, 1, 2, 3, 4, 5, 6].filter((each) => !schoolDays.includes(each)) : []), [schoolDays])
  const { term } = useSchoolTerm(day)
  const shownTerm = termFor(school.terms, day)

  const week = useMemo(() => weekDays(dates, day, weekStart, weekend), [dates, day, weekStart, weekend])
  const month = useMemo(() => dates.monthWeeks(day, weekStart), [dates, day, weekStart])
  const range = useMemo((): CalendarRange => {
    switch (view) {
      case 'day':
        return { from: day, to: leads(role) || role === 'teacher' ? day : comingUpTo(role, day, weekStart).to }
      case 'week':
        return { from: week[0]!.date, to: week[6]!.date }
      case 'schedule': {
        const first = weekStartOf(day, weekStart)
        // A week with under three days left says too little of what is coming, and a short list has nothing to scroll for more.
        const next = addIsoDays(day, 2) > addIsoDays(first, 6) ? 1 : 0
        return { from: weeks.back ? addIsoDays(first, -7 * weeks.back) : day, to: addIsoDays(first, 6 + 7 * (weeks.on + next)) }
      }
      default:
        return { from: month[0]!.date, to: month[month.length - 1]!.date }
    }
  }, [view, day, role, week, month, weekStart, weeks.back, weeks.on])

  const calendar = useCalendarRead(range, { hidden: filters.hidden, find: filters.find, grows: view === 'schedule' })
  const { kinds, read } = calendar
  // A run nobody here sits or proctors shades the month, term and year; it is not a row of their day (design 2.0.14).
  const items = useMemo(() => {
    // Work due is a line of the lists and of a day's Coming up; no grid draws it.
    const all = (read?.items ?? []).filter((item) => view === 'day' || view === 'schedule' || (phone && view === 'week') || !item.id.startsWith('due:'))
    if (view === 'month') return all
    const begun = examsBegin(all, range)
    return view === 'day' || view === 'schedule' ? begun.filter((item) => !(item.kind === 'exam' && item.uncounted)) : begun
  }, [view, phone, read, range])
  // Only what draws periods pays for the bell. A list names each day from that day's own; the rest draw one day's.
  const listed = view === 'schedule' || (view === 'week' && phone)
  const onTheBell = !listed && (view === 'day' || view === 'week' || (phone && view === 'month'))
  const bell = useSchoolBell(onTheBell ? day : '')
  const listBells = useSchoolBells(listed ? range : undefined, view === 'week' ? range.from : day)
  const own = useOwnPeriods({ from: week[0]!.date, to: week[6]!.date })
  // A student's own classes are on their Day. Schedule and a phone's Week and Month name only the next one.
  const next = role === 'student' && (view === 'schedule' || (phone && (view === 'week' || view === 'month'))) && !filters.find && !filters.hidden.has('events') ? nextClass(own.periods, today, clock.minute) : undefined
  const behind = event.item && view === 'week' && !phone ? [...items, event.item] : next ? [next, ...items] : items

  const at = `${view} ${day} ${place.all}`
  const selected = picked ? (picked.at === at ? picked.id : undefined) : place.item
  const scene: Scene = {
    role,
    findCover,
    phone,
    today,
    clock,
    place,
    dates,
    weekStart,
    weekend,
    term: term?.name ?? '',
    items: behind,
    kinds,
    bell: bell.bell,
    bells: listed ? listBells.bells : { [day]: bell.bell },
    filters,
    selected,
    onSelect: (id) => setPicked({ at, ...(id !== selected && { id }) }),
    onClose: () => setPicked({ at }),
    hrefFor: (id) => place.hrefOf({ all: place.all, item: id }),
  }

  const isEmpty = school.isEmpty && items.every(isTermDate)
  // One filled button per screen: Add steps back while a quick look or an empty calendar asks for something else.
  const quiet = !!selected || event.open || isEmpty
  useDockPlace({ shape: 'list', kind: 'CalendarEvent', asks: quiet, ...(event.allowed && { jobs: { [ADD_WORDS.add]: { icon: Plus, phoneGlyph: true, onPress: event.start } } }) })
  usePhoneTitle(WORDS.title, phone)

  const show = (next: TimePeriod) => {
    setPeriod(next)
    place.move({ view: next })
  }
  const move = (by: 1 | -1) => place.move({ day: step(view, day, by, { dates, today, weekend, terms: school.terms }) })
  const keys = { onPrevious: () => move(-1), onNext: () => move(1), onToday: () => place.move({ day: today }) }
  useTimeKeys({ ...keys, onView: show, views: only ? [] : PERIODS }, !phone && !event.open)

  const [when, where] = dateLine()
  function dateLine(): [string, string | undefined] {
    switch (view) {
      case 'day':
        return [dates.full(day), term?.name]
      case 'week':
        return [weekLine(dates, week), term ? WORDS.weekOfTerm(term.week, term.name) : undefined]
      case 'month':
        return [dates.monthYear(day), term?.name]
      case 'term':
        return shownTerm ? [shownTerm.name, WORDS.run(dates.day(shownTerm.start), dates.day(shownTerm.end))] : [dates.monthYear(day), undefined]
      case 'year':
        return school.dates ? [dates.schoolYear(school.dates.start, school.dates.end), WORDS.run(dates.month(school.dates.start), dates.month(addIsoDays(dates.monthStart(school.dates.start), -1)))] : [dates.year(day), undefined]
      case 'schedule':
        return [WORDS.from(dates.day(day), day === today), term?.name]
    }
  }

  const failed = (read?.layers ?? []).filter((layer) => layer.unavailable && !layer.absent).map((layer) => {
    const def = CALENDAR_LAYERS.find((each) => each.id === layer.id)!
    return def.short ?? def.word
  })
  // A student's next class and a teacher's week come from their timetable: a failed read says so, never "no class".
  const classesLost = own.isError && (role === 'student' ? view === 'schedule' || (phone && (view === 'week' || view === 'month')) : role === 'teacher' && view === 'week')
  const lost = calendar.isError || (school.isError && !school.dates) || (onTheBell && bell.isError)
  const loading = !read || school.isLoading || weekLoading || bell.isLoading || listBells.isLoading || (view === 'week' && own.isLoading)

  function pane() {
    if (lost) {
      const retry = () => {
        calendar.retry()
        if (school.isError) school.retry()
        if (bell.isError) bell.retry()
        if (listBells.isError) listBells.retry()
      }
      return (
        <CalendarPane>
          <ErrorState onRetry={retry} />
        </CalendarPane>
      )
    }
    if (loading) {
      return <LoadingState key={view}>{view === 'day' && leads(role) ? <DaySkeleton phone={phone} /> : <CalendarPane><CalendarSkeleton rows={view === 'month' ? 8 : 9} /></CalendarPane>}</LoadingState>
    }
    // Nothing is called empty while a part of it didn't load.
    if (isEmpty && failed.length === 0 && !filters.find && filters.hidden.size === 0) return <EmptyPane scene={scene} />
    switch (view) {
      case 'day':
        return leads(role) ? <LeaderDay scene={scene} /> : <OwnDayPane scene={scene} />
      case 'week':
        return <WeekPane scene={scene} days={week} own={role === 'student' ? [] : own.periods} />
      case 'schedule': {
        const known = school.dates
        return (
          <SchedulePane
            scene={scene}
            days={listDays(dates, range.from, range.to, { today, weekend, family: role === 'parent' })}
            {...(known && range.from > known.start && { onEarlier: () => setLoaded({ ...weeks, back: weeks.back + 1 }) })}
            {...(known && range.to < known.end && { onLater: () => setLoaded({ ...weeks, on: weeks.on + 1 }) })}
          />
        )
      }
      case 'month':
        return school.dates ? <MonthPane scene={scene} weeks={month} school={school.dates} /> : <EmptyPane scene={scene} />
      case 'term':
        return school.dates && shownTerm ? <TermPane scene={scene} school={school.dates} term={shownTerm} /> : <EmptyPane scene={scene} />
      case 'year':
        return school.dates ? <YearPane scene={scene} school={school.dates} /> : <EmptyPane scene={scene} />
    }
  }

  const time = {
    view,
    ...keys,
    views: only ? null : <Segmented as="div" fit aria-label={WORDS.view} options={SEGMENTS} value={view === 'schedule' ? null : view} onChange={show} />,
    ...(!only && { onSchedule: () => place.move({ view: view === 'schedule' ? period : 'schedule' }) }),
  }

  return (
    // The page draws its own offline line, so the shell draws none (AppShell `data-page-offline`).
    <div className="flex flex-col" data-unit={`shell-calendar-${view}`} data-page-offline="">
      <div className="flex flex-wrap items-end gap-3 pb-5 pt-2 phone:pb-3.5 phone:pt-0">
        <div className="min-w-60 flex-1">
          {!phone && (
            <h1
              className={
                /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
                'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'
              }
            >
              {WORDS.title}
            </h1>
          )}
          {/* A phone's top bar draws the school itself. */}
          {!phone && <SchoolLine />}
          <p className="mb-0 mt-1 text-sm leading-6 text-text-secondary phone:mt-0">
            <DateLine period={when} place={where} day={day} onDay={(next) => place.move({ day: next })} />
          </p>
        </div>
        <TimeActions
          {...time}
          className="phone:hidden"
          {...(!touch && {
            add: event.allowed ? (
              <a
                href={online ? place.hrefOf({ all: place.all, add: true }) : undefined}
                role={online ? undefined : 'link'}
                aria-disabled={!online || undefined}
                onClick={(press) => {
                  if (press.metaKey || press.ctrlKey || press.shiftKey) return
                  press.preventDefault()
                  if (online) event.start()
                }}
                className={cn('ef-btn', quiet ? 'gray' : 'filled')}
              >
                <Plus aria-hidden="true" />
                {ADD_WORDS.add}
              </a>
            ) : undefined,
            addRoom: (
              <span className="ef-btn">
                <Plus />
                {WORDS.addRoom}
              </span>
            ),
          })}
        />
        <HeadControls>
          <TimeActions {...time} />
        </HeadControls>
      </div>
      <div className="flex flex-col gap-3.5">
        {!online && (
          <OfflineBanner offline className="m-0" message={WORDS.offline(calendar.readAt ? clockWords(minuteAt(calendar.readAt, settings?.timezone)) : clockWords(clock.minute))} />
        )}
        <CalendarBar
          showing={showing(role, children.map((child) => child.firstName))}
          layers={read?.layers ?? []}
          kinds={kinds}
          onToggle={filters.toggle}
          onAlone={filters.alone}
          counts={view === 'week' && !isEmpty}
          find={filters.find}
          onFind={filters.setFind}
          {...(view === 'day' && { findHint: WORDS.findOnDay })}
          phone={phone}
          {...(activeSchoolId && { onAddToApp: () => setSubscribe((before) => ({ open: true, times: before.times + 1 })) })}
        />
        {!lost && failed.length > 0 && <ErrorState size="inline" className={FAILED_LINE} title={CALENDAR_ERROR_WORDS.layers(failed)} onRetry={calendar.retry} />}
        {!lost && classesLost && <ErrorState size="inline" className={FAILED_LINE} title={CALENDAR_ERROR_WORDS.classes} onRetry={own.retry} />}
        {pane()}
      </div>
      {subscribe.times > 0 && activeSchoolId && (
        <SubscribeSheet key={subscribe.times} open={subscribe.open} schoolId={activeSchoolId} schoolName={activeSchool?.name ?? ''} dates={dates} timeZone={settings?.timezone} online={online} onClose={() => setSubscribe((before) => ({ ...before, open: false }))} />
      )}
      {event.used && <NewEventSheet draft={event.draft} open={event.open} onDraft={event.write} onClose={event.close} kindsToAdd={event.kinds} kinds={kinds} dates={dates} today={clock.date} online={online} adding={event.adding} canHide={event.canHide} />}
    </div>
  )
}

function minuteAt(ms: number, timeZone: string | undefined): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms)
  const of = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return of('hour') * 60 + of('minute')
}
