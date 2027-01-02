/**
 * Day (CL-9). Whoever runs the school sees the bell with what needs someone, or
 * every class once they ask for it or look for something; everyone else sees
 * their own hours, then what is coming.
 */
import { useMemo, useState } from 'react'
import { addIsoDays } from '@edforge/date-utils'
import {
  CALENDAR_ERROR_WORDS,
  CalendarPane,
  classWall,
  ClassWallSkeleton,
  ClassWallView,
  dayRows,
  EmptyLine,
  ErrorState,
  LoadingState,
  openPeriod,
  OwnDay,
  periodAt,
  PhoneClassWall,
  PhoneClassWallSkeleton,
  QuickLookColumn,
  QuickLookInline,
  QuickLookPopover,
  QuickLookSheet,
  schoolDay,
  SchoolDayView,
  timetableRows,
  type CalendarItem,
  type ComingUpRow,
  type DayNeed,
  type OwnDayRow,
} from '@edforge/ui'
import { useFeature } from '@edforge/api-client/features'
import { classesPerPeriod, lessonMarks, useOwnPeriods, useSchoolLessons, useTeacherLessons, useWallClasses, type SchoolLesson } from '../../../components/calendar'
import { coverHref } from '../timetable/cover/href'
import { clockWords, dayName, WEEKDAYS, weekdayOf } from './dates'
import { itemLook, lessonLook } from './looks'
import { RemindTeachers } from './RemindTeachers'
import { FAILED_LINE } from './failed-line'
import { StepLink } from './StepLink'
import type { Look, Scene } from './scene'
import { minuteOn } from './useSchoolClock'
import { comingUpTo, leads } from './views'
import { WORDS } from './words'

const lessonKey = (lesson: Pick<SchoolLesson, 'class' | 'period'>) => `${lesson.class}|${lesson.period}`

function lookOf(scene: Scene, lessons: readonly SchoolLesson[]): Look | undefined {
  const { selected } = scene
  const lesson = selected === undefined ? undefined : lessons.find((each) => lessonKey(each) === selected)
  return lesson ? lessonLook(selected!, lesson, scene) : itemLook(scene)
}

export function DaySkeleton({ phone }: { phone: boolean }) {
  return <CalendarPane>{phone ? <PhoneClassWallSkeleton /> : <ClassWallSkeleton />}</CalendarPane>
}

export function LeaderDay({ scene }: { scene: Scene }) {
  const { place, clock, phone, bell, items, kinds, role, today, dates, filters, selected, onSelect } = scene
  const now = minuteOn(place.day, clock)
  const { lessons, coverUnknown, isLoading, isError, retry } = useSchoolLessons(place.day, now, true)
  const canRemind = useFeature('acadAttendanceNudge') && leads(role)
  const find = filters.find.trim()
  const every = place.all || find !== ''
  const classes = useWallClasses(lessons, place.day, every)
  const day = useMemo(
    () => schoolDay({ date: place.day, bell, classes: classesPerPeriod(lessons), marks: lessonMarks(lessons), items, kinds, coverUnknown, now }),
    [place.day, bell, lessons, items, kinds, coverUnknown, now],
  )
  const onNow = bell.find((period) => period.start <= now && now < period.end)?.id
  // Until a period is opened, the one that is on stands open.
  const [picked, setPicked] = useState<{ day: string; period: string | undefined }>()
  if (isLoading) {
    return (
      <LoadingState>
        <DaySkeleton phone={phone} />
      </LoadingState>
    )
  }
  if (isError) return <CalendarPane><ErrorState onRetry={retry} /></CalendarPane>

  const look = lookOf(scene, lessons)
  const sheet = phone && <QuickLookSheet kinds={kinds} onClose={scene.onClose} look={look?.look} actions={look?.actions} />
  const isToday = place.day === today
  const at = isToday ? { now: clock.minute } : {}
  const name = isToday ? 'Today' : dates.weekday(place.day)
  const banner = coverUnknown && <ErrorState size="inline" className={FAILED_LINE} title={CALENDAR_ERROR_WORDS.cover} onRetry={retry} />

  if (every) {
    const input = { bell, classes, lessons, now, ...(find && { find }) }
    const open = picked?.day === place.day ? picked.period : onNow
    const wall = {
      label: WORDS.everyClass(name),
      wall: classWall(input),
      open: open === undefined ? undefined : openPeriod(input, open),
      onOpen: (period: string | undefined) => setPicked({ day: place.day, period }),
      ...at,
      selected,
      onSelect,
      formatTime: clockWords,
    }
    return (
      <>
        {banner}
        <CalendarPane>{phone ? <PhoneClassWall {...wall} /> : <ClassWallView {...wall} look={look && <QuickLookPopover {...look} />} />}</CalendarPane>
        {sheet}
      </>
    )
  }

  const coverFor = (need: string) => {
    const lesson = scene.findCover ? lessons.find((each) => `noTeacher-${each.period}` === need && each.mark === 'noTeacher') : undefined
    return lesson && coverHref(role, lesson.class, lesson.period)
  }
  const actionFor = ({ id, mark, item }: DayNeed) => {
    if (mark === 'noTeacher') return <StepLink href={coverFor(id) ?? undefined}>{WORDS.findCover}</StepLink>
    if (mark === 'notMarked' && canRemind) return <RemindTeachers key={id} date={place.day} sectionIds={lessons.filter((lesson) => lesson.mark === mark && `${mark}-${lesson.period}` === id).map((lesson) => lesson.class)} />
    return item?.next ? <StepLink href={item.next.href} plain>{item.next.label}</StepLink> : null
  }
  return (
    <>
      {banner}
      <SchoolDayView
        label={WORDS.onTheBell(name)}
        day={day}
        classes={new Set(lessons.map((lesson) => lesson.class)).size}
        kinds={kinds}
        {...at}
        selected={selected}
        onSelect={onSelect}
        actionFor={actionFor}
        onShowAll={() => place.open({ all: true })}
        allHref={place.hrefOf({ all: true })}
        formatTime={clockWords}
        look={!phone && look && <QuickLookInline {...look} />}
      />
      {sheet}
    </>
  )
}

const about = ({ where, who }: CalendarItem) => [where, who].filter(Boolean).join(' · ')

/** An item of the day as a row among the person's hours. */
function hourRow(item: CalendarItem, scene: Scene): OwnDayRow {
  const { bell, kinds } = scene
  const start = item.startMinute!
  const period = periodAt(start, bell)
  const under = item.whose ?? (typeof period === 'object' ? period.name : period === 'before' ? WORDS.beforeSchool : period === 'after' ? WORDS.afterSchool : (kinds.get(item.kind)?.word ?? ''))
  const now = scene.place.day === scene.today && start <= scene.clock.minute && scene.clock.minute < (item.endMinute ?? start)
  return { id: item.id, start, under, title: item.title, ...(about(item) && { detail: about(item) }), ...(now && { now }) }
}

const byStart = (a: OwnDayRow, b: OwnDayRow) => a.start - b.start

function comingUp(scene: Scene, to: string): ComingUpRow[] {
  const { items, kinds, place, today, dates } = scene
  const rows: ComingUpRow[] = []
  const seen = new Set<string>()
  for (let date = place.day; date <= to; date = addIsoDays(date, 1)) {
    for (const item of dayRows(items, date, kinds)) {
      if (seen.has(item.id) || (date === place.day && item.startMinute !== undefined)) continue
      seen.add(item.id)
      const kind = kinds.get(item.kind)
      const weekday = WEEKDAYS[weekdayOf(date)]!
      const near = date < addIsoDays(place.day, 7)
      const timed = item.startMinute !== undefined
      const closed = kinds.layerOf(item.kind) === 'holidays'
      const detail = about(item) || (closed ? WORDS.noSchool : '')
      rows.push({
        id: item.id,
        kind: item.kind,
        title: item.title,
        ...(detail && { detail }),
        when: timed ? clockWords(item.startMinute!) : date === place.day ? dayName(date, today) : weekday,
        under: timed ? (near ? weekday : dates.shortDay(date)) : (item.dayWord ?? (date === place.day ? kind?.word : dates.shortDay(date))),
      })
    }
  }
  return rows
}

/** A teacher's or a student's timetable, or everyone else's hours. */
export function OwnDayPane({ scene }: { scene: Scene }) {
  const { role, place, clock, phone, bell, items, kinds, today, dates, weekStart, selected, onSelect } = scene
  const now = minuteOn(place.day, clock)
  const teacher = useTeacherLessons(place.day, now, role === 'teacher')
  const student = useOwnPeriods({ from: place.day, to: place.day })
  const read = role === 'teacher' ? teacher : student
  if (read.isLoading) return null
  if (read.isError) return <CalendarPane><ErrorState onRetry={read.retry} /></CalendarPane>

  const isToday = place.day === today
  const at = isToday ? { now: clock.minute } : {}
  // Between a teacher's lessons stand only the things they go to.
  const hours = dayRows(items, place.day, kinds).filter((item) => item.startMinute !== undefined && (role !== 'teacher' || item.mine)).map((item) => hourRow(item, scene))
  let rows: OwnDayRow[]
  if (role === 'teacher') {
    const taught = new Set<string>()
    const lessons = [...teacher.lessons].sort((a, b) => a.start - b.start).map((lesson) => {
      // Attendance is taken in a class's first lesson of the day.
      const first = !taught.has(lesson.class)
      taught.add(lesson.class)
      const on = lesson.start <= now && now < lesson.end
      const note = first && lesson.attendance ? WORDS.marked : on ? WORDS.now : first && lesson.mark === 'notMarked' ? WORDS.notMarked : undefined
      return { id: lessonKey(lesson), period: lesson.period, title: lesson.subject ? `${lesson.subject}, ${lesson.className}` : lesson.className, ...(lesson.room && { detail: lesson.room }), ...(note && { note }) }
    })
    rows = [...timetableRows(bell, lessons, at), ...hours.map((row): OwnDayRow => ({ ...row, type: 'free' }))].sort(byStart)
  } else if (role === 'student') {
    const lessons = student.periods.map(({ id, period, subject, title, where, teacher: who }) => ({ id, period, title: subject ?? title, ...((where || who) && { detail: [where, who].filter(Boolean).join(' · ') }) }))
    rows = timetableRows(bell, lessons, { ...at, progress: isToday, fromNow: isToday && phone })
  } else {
    rows = hours
  }
  const ahead = comingUpTo(role, place.day, weekStart)
  const coming = role === 'teacher' ? [] : comingUp(scene, ahead.to)
  const look = lookOf(scene, teacher.lessons)
  return (
    <>
      <CalendarPane aside={!phone && look && <QuickLookColumn {...look} />} className="phone:rounded-[18px]">
        {rows.length + coming.length === 0 ? (
          <EmptyLine>{WORDS.nothing(isToday ? 'Today' : dates.weekday(place.day))}</EmptyLine>
        ) : (
          <OwnDay
            label={dates.weekday(place.day)}
            rows={rows}
            kinds={kinds}
            selected={selected}
            onSelect={onSelect}
            hrefFor={scene.hrefFor}
            formatTime={clockWords}
            {...(coming.length && { comingUp: { title: WORDS.comingUp, note: ahead.note, items: coming } })}
          />
        )}
      </CalendarPane>
      {phone && <QuickLookSheet kinds={kinds} onClose={scene.onClose} look={look?.look} actions={look?.actions} />}
    </>
  )
}
