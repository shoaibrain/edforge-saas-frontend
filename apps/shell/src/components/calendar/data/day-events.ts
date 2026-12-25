/**
 * What the school puts on a date itself: an assembly at 10:00, a staff meeting
 * after school. Days off, exams and anything a block already gives come from
 * the school's year.
 */
import type { CalendarDateResponseDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { CalendarItem } from '@edforge/ui'
import { EXAMS, FAMILIES, FEES, GRADES_DUE, HEALTH, isFamily, isFor, LEADERS, MEETINGS, SCHOOL_EVENTS, TEACHING } from './who-sees'

type DayEvent = CalendarDateResponseDto['calendarEvents'][number]

/** One thing on a date. The people, the place and who has seen a change come with the events read alone. */
export interface DatedEvent extends DayEvent {
  date: string
  eventKey?: string
  /** What it was added as (New event's kinds). Older events have none, and their type and category say. */
  kind?: string
  /** For the staff it is for; a family is never sent it. */
  notes?: string
  location?: string
  responsibleStaff?: { staffId: string; name?: string }[]
  expectedHeadcount?: number
  unseenCount?: number
}

/** The events of plain calendar dates, one by one. */
export const datedEvents = (dates: readonly CalendarDateResponseDto[]): DatedEvent[] => dates.flatMap(({ date, calendarEvents }) => calendarEvents.map((event) => ({ ...event, date })))

const slot = ({ date, eventType, startTime, endTime }: DatedEvent) => [date.slice(0, 10), eventType, startTime, endTime].join('|')

/** Puts each place on its event. A place names only the day, the kind and the hours, so where two events share all of them neither gets one. */
export function withPlaces(events: readonly DatedEvent[], places: readonly DatedEvent[]): DatedEvent[] {
  const at = (list: readonly DatedEvent[], key: string) => list.filter((each) => slot(each) === key)
  return events.map((event) => {
    const key = slot(event)
    const [place, ...more] = at(places, key)
    return place?.location && more.length === 0 && at(events, key).length === 1 ? { ...event, location: place.location } : event
  })
}

const ON = new Set<DayEvent['eventType']>(['school_program', 'conference_day', 'graduation', 'exam_window', 'other'])
/** The kinds an event can be added as. Exams and days off come from their own pages. */
const ADDED = new Set(['school', 'academic', 'club', 'drill', 'transport', 'meeting', 'deadline', 'health', 'fees'])
/** What it was added as (edforge #2529); the server's name for a meeting says whose it is. */
const addedAs = ({ kind }: DatedEvent) => (kind === 'staff_meeting' ? 'meeting' : kind && ADDED.has(kind) ? kind : undefined)
const isExam = (event: DayEvent) => event.eventType === 'exam_window'
/** Work the staff hand in for an exam, not the exam. */
const isDue = (event: DayEvent) => !isExam(event) && event.category === 'assessment' && event.audience === 'faculty'
const isMeeting = (event: DayEvent) => event.eventType === 'conference_day' || event.category === 'professional_development'

const runs = ({ responsibleStaff }: DatedEvent, staffId: string | undefined) => Boolean(staffId && responsibleStaff?.some((each) => each.staffId === staffId))

function isTheirs(event: DatedEvent, personas: readonly string[], staffId: string | undefined): boolean {
  if (runs(event, staffId)) return true
  const family = isFor(personas, FAMILIES)
  const staff = !isFamily(personas)
  if (isExam(event)) return isFor(personas, EXAMS)
  switch (addedAs(event)) {
    case 'drill':
      // Everyone on site leaves the building.
      return true
    case 'health':
      return isFor(personas, HEALTH)
    case 'fees':
      return isFor(personas, FEES)
  }
  if (isDue(event)) return isFor(personas, GRADES_DUE)
  // The office's own business, not the school's.
  if (event.category === 'administrative') return isFor(personas, LEADERS)
  switch (event.audience) {
    case 'faculty':
      // One about some grades is for those who teach them.
      return staff && (!event.gradeLevelScope?.length || isFor(personas, TEACHING))
    case 'students':
      return isFor(personas, ['student', 'parent']) || isFor(personas, SCHOOL_EVENTS)
    case 'parents':
      return personas.includes('parent') || (staff && isFor(personas, isMeeting(event) ? MEETINGS : SCHOOL_EVENTS))
    default:
      return family || isFor(personas, isMeeting(event) ? MEETINGS : SCHOOL_EVENTS)
  }
}

function kindOf(event: DatedEvent, personas: readonly string[]): string {
  if (isExam(event)) return 'exam'
  const added = addedAs(event)
  // A family has no Staff layer to find a meeting under.
  if (added && !(added === 'meeting' && isFamily(personas))) return added
  if (isDue(event)) return 'deadline'
  if (isMeeting(event) && !isFamily(personas)) return 'meeting'
  return event.category === 'academic' ? 'academic' : 'school'
}

/** About other grades than the person's. Staff meetings and staff work stay theirs whatever grade they are about. */
function isOtherGrades(event: DayEvent, personas: readonly string[], grades: readonly string[] | null): boolean {
  if (grades === null || !event.gradeLevelScope?.length || event.gradeLevelScope.some((grade) => grades.includes(grade))) return false
  return isFamily(personas) || (!isMeeting(event) && event.audience !== 'faculty')
}

/** A month's cell has room for what it is, not for what it is about: "Clubs", "Exams, 9 to 12". */
function shortOf(title: string): string | undefined {
  const short = title
    .split(': ')[0]!
    .replace(/, Grades /, ', ')
    .replace(/, Kindergarten to Grade /, ', K to ')
    .replace(/ due from .+/, ' due')
  return short === title ? undefined : short
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "31 students · Monica Jenkins": how many are expected, and who runs it. A staff meeting is everybody's. */
function whoOf({ audience, expectedHeadcount, responsibleStaff = [] }: DatedEvent): string | undefined {
  const [one, many] = audience === 'faculty' ? ['staff', 'staff'] : audience === 'parents' ? ['family', 'families'] : ['student', 'students']
  const names = responsibleStaff.flatMap(({ name }) => name ?? [])
  const parts = [expectedHeadcount !== undefined && counted(expectedHeadcount, one!, many!), names.length > 0 && `${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''}`]
  return parts.filter(Boolean).join(' · ') || undefined
}

/** They run it, or it is for them: the whole staff's meeting, a teacher's own exams to hand in, their families' meetings. */
function isMine(event: DatedEvent, personas: readonly string[], staffId: string | undefined): boolean {
  if (isFamily(personas)) return false
  if (runs(event, staffId)) return true
  if (isDue(event) || event.eventType === 'conference_day') return personas.includes('teacher')
  return isMeeting(event) && event.audience === 'faculty' && !event.gradeLevelScope?.length
}

export interface EventViewer {
  personas: readonly string[]
  staffId?: string
  /** The grades the person teaches, is in or has a child in; null for whoever sees them all. */
  grades: readonly string[] | null
  /** A parent's children: with more than one, each row says whose it is. */
  children?: readonly { name: string; grade?: string }[]
}

/** "Ethan", "Ethan and Anna" or "Whole school"; nothing for a family with one child. */
function whoseOf({ gradeLevelScope }: DayEvent, children: EventViewer['children'] = []): string | undefined {
  if (children.length < 2) return undefined
  if (!gradeLevelScope?.length) return 'Whole school'
  const names = children.filter(({ grade }) => grade && gradeLevelScope.includes(grade)).map(({ name }) => name)
  return names.join(' and ') || undefined
}

export function dayEventItems(events: readonly DatedEvent[], { personas, staffId, grades, children }: EventViewer): CalendarItem[] {
  return events.flatMap((event, i): CalendarItem[] => {
    const { date, description, startTime, endTime, location, notes, unseenCount } = event
    // An all-day one with no kind is the day's own name, which the year's blocks and closures give.
    if (!ON.has(event.eventType) || (event.isAllDay ? !addedAs(event) : !startTime) || !description || !isTheirs(event, personas, staffId) || isOtherGrades(event, personas, grades)) return []
    const short = shortOf(description)
    const who = whoOf(event)
    const whose = whoseOf(event, children)
    return [
      {
        id: `day-event:${date}:${event.eventKey ?? i}`,
        kind: kindOf(event, personas),
        title: description,
        ...(short && { short }),
        start: date.slice(0, 10),
        ...(!event.isAllDay && startTime && { startMinute: minutesOf(startTime), ...(endTime && { endMinute: minutesOf(endTime) }) }),
        ...(location && { where: location }),
        ...(who && { who }),
        ...(whose && { whose }),
        ...(notes && { say: notes }),
        ...(isMine(event, personas, staffId) && { mine: true }),
        // Only leaders and whoever runs it are told, so the word is for the person who can act.
        ...(unseenCount && { status: { word: unseenCount === 1 ? '1 hasn’t seen it' : `${unseenCount} haven’t seen it`, tone: 'warning' as const } }),
      },
    ]
  })
}
