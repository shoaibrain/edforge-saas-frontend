/**
 * Calendar, Week (the approved shell/calendar/week, CL-3): the page head with
 * the date line and the time controls, the row of layers and Find, and the week
 * on the bell. Tapping an item opens its quick look beside it (a sheet on a
 * phone), a layer chip hides its layer, ← and → and T move the week. The
 * Showing menu, the date dialog, "+N" and drag are not drawn yet, so they do
 * nothing here (ruling 20:38). Dates are ISO days at the school.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  BellWeek,
  CalendarBar,
  CalendarPane,
  PhoneWeek,
  QuickLookPopover,
  QuickLookSheet,
  Segmented,
  TimeActions,
  TimeDateLine,
  quickLookOf,
  useCalendarFilters,
  useIsPhone,
  useTimeKeys,
  VIEW_KEYS,
  type CalendarItem,
  type PhoneWeekDay,
  type TimePeriod,
} from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { useSchoolToday } from '@edforge/date-utils'
import type { V2Role } from '../../../config/nav-v2'
import { useSettings } from '../../../lib/shell-context'
import { useCalendarRead, useOwnPeriods, useSchoolBell, useSchoolTerm, useSchoolWeek } from '../../../components/calendar'
import { addDays, clockWords, dayWords, termWeekLine, weekLine, weekOf } from './week-model'

/** Whom the calendar shows, by role (the design's lens). */
const SHOWING: Partial<Record<V2Role, string>> = {
  admin: 'Whole school',
  principal: 'Whole school',
  'vice-principal': 'Whole school',
  teacher: 'Yours',
  student: 'Yours',
  counselor: 'Yours',
  staff: 'Yours',
}

/** The views this page draws so far; the others join as they are built. */
const VIEWS: readonly { value: TimePeriod; label: string; key?: string }[] = [{ value: 'week', label: 'Week', key: VIEW_KEYS.week }]

function useSchoolMinute(timeZone: string | undefined): { date: string; minute: number } {
  const read = () => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
    const of = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
    return { date: `${of('year')}-${of('month')}-${of('day')}`, minute: Number(of('hour')) * 60 + Number(of('minute')) }
  }
  const [now, setNow] = useState(read)
  useEffect(() => {
    const id = setInterval(() => setNow(read()), 60_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clock follows the school's zone only
  }, [timeZone])
  return now
}

function phoneDays(days: ReturnType<typeof weekOf>, today: string): PhoneWeekDay[] {
  return days.map((d, i) => ({
    ...d,
    initial: d.weekday.slice(0, 1),
    name: d.date === today ? 'Today' : d.date === addDays(today, 1) ? 'Tomorrow' : d.weekday,
    day: d.label.slice(d.weekday.length + 2),
    ...(d.off && { closed: d.weekday, ...(days[i - 1]?.off && { skip: true }) }),
  }))
}

export function CalendarWeekPage({ persona }: { persona: V2Role }) {
  useFramePage({ wide: true })
  const settings = useSettings()
  const today = useSchoolToday()
  const now = useSchoolMinute(settings.timezone)
  const phone = useIsPhone()
  const weekStartsOn = settings.weekStartsOn === 'monday' ? 1 : 0

  const [anchor, setAnchor] = useState(today)
  const [picked, setPicked] = useState(today)
  const [selected, setSelected] = useState<string>()
  const filters = useCalendarFilters()

  const school = useSchoolWeek()
  const days = useMemo(() => weekOf(anchor, weekStartsOn, school.days), [anchor, weekStartsOn, school.days])
  const range = useMemo(() => ({ from: days[0]!.date, to: days[6]!.date }), [days])
  const calendar = useCalendarRead(range, { hidden: filters.hidden, find: filters.find })
  const calendarKinds = calendar.kinds
  const bell = useSchoolBell(anchor)
  const own = useOwnPeriods(range)
  const term = useSchoolTerm(anchor)

  const move = (weeks: number) => {
    setSelected(undefined)
    setAnchor((a) => addDays(a, 7 * weeks))
    setPicked((p) => addDays(p, 7 * weeks))
  }
  const toToday = () => {
    setSelected(undefined)
    setAnchor(today)
    setPicked(today)
  }
  useTimeKeys({ onToday: toToday, onPrevious: () => move(-1), onNext: () => move(1), onView: () => {}, views: VIEWS.map((v) => v.value) }, !phone)

  const items = calendar.read?.items ?? []
  const item: CalendarItem | undefined = selected ? items.find((i) => i.id === selected) : undefined
  const look = item && quickLookOf(item, { kinds: calendarKinds, bell: bell.bell, formatDays: dayWords, formatTime: clockWords })
  const actions = item?.next && (
    <a href={item.next.href} className="ef-sbtn filled">
      {item.next.label}
    </a>
  )
  const close = () => setSelected(undefined)
  const ready = !calendar.isLoading && !bell.isLoading && !own.isLoading && !school.isLoading && calendar.read

  const showing = SHOWING[persona] ?? 'Whole school'
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end gap-3 pb-5 pt-2 phone:pb-3">
        <div className="min-w-60 flex-1">
          <h1
            className={
              /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
              'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'
            }
          >
            Calendar
          </h1>
          <p className="mb-0 mt-1 text-sm leading-6 text-text-secondary">
            <TimeDateLine period={weekLine(days)} place={termWeekLine(term.term) ?? undefined} />
          </p>
        </div>
        <TimeActions
          className="phone:hidden"
          view="week"
          onPrevious={() => move(-1)}
          onToday={toToday}
          onNext={() => move(1)}
          views={<Segmented fit aria-label="View" options={VIEWS} value="week" onChange={() => {}} />}
          onSchedule={() => {}}
          addRoom={<span>Add event</span>}
        />
      </div>
      <div className="flex flex-col gap-3.5">
        <CalendarBar
          showing={{ name: showing, narrowed: showing !== 'Whole school' }}
          layers={calendar.read?.layers ?? []}
          kinds={calendarKinds}
          onToggle={filters.toggle}
          onAlone={filters.alone}
          counts
          find={filters.find}
          onFind={filters.setFind}
          phone={phone}
        />
        {phone ? (
          ready && (
            <>
              <PhoneWeek
                days={phoneDays(days, today)}
                picked={picked}
                onPick={setPicked}
                items={items}
                kinds={calendarKinds}
                today={today}
                bell={bell.bell}
                selected={selected}
                onSelect={setSelected}
                formatTime={clockWords}
              />
              <QuickLookSheet look={look} kinds={calendarKinds} onClose={close} actions={actions} />
            </>
          )
        ) : (
          <CalendarPane aria-label={`Week of ${days[0]!.label.slice(days[0]!.weekday.length + 2)}`} aria-busy={!ready || undefined}>
            {ready && (
              <BellWeek
                days={days}
                bell={bell.bell}
                items={items}
                own={own.periods}
                kinds={calendarKinds}
                now={now}
                selected={selected}
                onSelect={setSelected}
                formatTime={clockWords}
                look={look && <QuickLookPopover look={look} kinds={calendarKinds} onClose={close} actions={actions} />}
              />
            )}
          </CalendarPane>
        )}
      </div>
    </div>
  )
}
