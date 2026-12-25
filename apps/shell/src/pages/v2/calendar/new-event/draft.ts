/** What a new event holds while it is being written, and what the form says about it. Nothing here touches the server. */
import { addIsoDays } from '@edforge/date-utils'
import type { BellPeriod, CalendarItem } from '@edforge/ui'
import type { AddKind, NewEvent } from '../../../../components/calendar'
import type { V2Role } from '../../../../config/nav-v2'
import { clockWords } from '../dates'
import type { SchoolClock } from '../useSchoolClock'
import { leads } from '../views'
import { ADD_WORDS } from './words'

const LEADERS_ADD: readonly AddKind[] = ['school', 'club', 'drill', 'meeting', 'deadline', 'holiday']

/** Each role adds only the kinds it owns; a role with none gets no Add. A teacher's, a nurse's and a counselor's wait on the server (edforge #2529). */
export function addKinds(role: V2Role): readonly AddKind[] {
  if (leads(role)) return LEADERS_ADD
  return role === 'accountant' ? ['fees'] : []
}

export interface Draft {
  kind: AddKind
  title: string
  date: string
  allDay: boolean
  /** Minutes from midnight. */
  start: number
  end: number
  where: string
  notes: string
  /** For the staff alone, not the whole school. */
  staff: boolean
  /** Off: the school's families don't see it. Only asked of a whole-school event. */
  families: boolean
}

const HALF_HOUR = 30
const LATEST = 23 * 60
const MORNING = 9 * 60
const nextHalfHour = (minute: number) => Math.ceil(minute / HALF_HOUR) * HALF_HOUR
const lastRing = (bell: readonly BellPeriod[]) => bell.reduce((last, period) => Math.max(last, period.end), 0)

/** Who a kind is for is its own: a staff meeting is the staff's, a day off and a fee date are everyone's. */
export const staffOnly = (kind: AddKind): boolean | undefined => (kind === 'meeting' ? true : kind === 'holiday' || kind === 'fees' ? false : undefined)

/** It starts out where most events go: after the day's last class. */
export function firstDraft(kinds: readonly AddKind[], day: string, clock: SchoolClock, bell: readonly BellPeriod[]): Draft {
  const kind = kinds[0]!
  const date = day < clock.date ? clock.date : day
  const start = Math.min(LATEST, nextHalfHour(Math.max(lastRing(bell) || MORNING, date === clock.date ? clock.minute : 0)))
  return { kind, title: '', date, allDay: kind === 'fees', start, end: start + HALF_HOUR, where: '', notes: '', staff: staffOnly(kind) ?? false, families: true }
}

export function withKind(draft: Draft, kind: AddKind): Draft {
  const staff = staffOnly(kind) ?? (staffOnly(draft.kind) === undefined ? draft.staff : false)
  const families = staffOnly(kind) === false ? true : draft.families
  return { ...draft, kind, allDay: kind === 'holiday' || (draft.kind === 'holiday' ? false : draft.allDay), staff, families }
}

/** Moving the start keeps how long it lasts. */
export function startingAt(draft: Draft, start: number): Draft {
  return { ...draft, start, end: Math.min(24 * 60 - 1, start + Math.max(draft.end - draft.start, HALF_HOUR)) }
}

export const endsTooSoon = (draft: Draft) => !draft.allDay && draft.end <= draft.start
export const isReady = (draft: Draft) => draft.title.trim() !== '' && !endsTooSoon(draft)

/** Where its start falls in the school's day. */
export function whenItFalls(draft: Draft, bell: readonly BellPeriod[]): string | undefined {
  if (draft.allDay || bell.length === 0) return undefined
  const last = lastRing(bell)
  if (draft.start >= last) return ADD_WORDS.afterClasses(clockWords(last))
  return bell.find((period) => period.start <= draft.start && draft.start < period.end)?.name ?? (draft.start < Math.min(...bell.map((period) => period.start)) ? ADD_WORDS.beforeSchool : undefined)
}

export interface Clash {
  item: CalendarItem
  /** The first half hour the place is free again. */
  free?: number
}

const wordsOf = (place: string) => place.toLocaleLowerCase('en-US').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const holdsPlace = (item: CalendarItem, place: readonly string[]) => {
  const there = wordsOf(item.where ?? '')
  return place.length > 0 && place.every((word) => there.includes(word))
}

/** Something else already in the same place at the same time. */
export function clashOf(draft: Draft, items: readonly CalendarItem[]): Clash | undefined {
  if (draft.allDay || endsTooSoon(draft)) return undefined
  const place = wordsOf(draft.where)
  const there = items.filter((item) => item.start === draft.date && item.startMinute !== undefined && item.endMinute !== undefined && holdsPlace(item, place))
  const inWayAt = (start: number, end: number) => there.find((item) => item.startMinute! < end && start < item.endMinute!)
  const item = inWayAt(draft.start, draft.end)
  if (!item) return undefined
  const lasts = draft.end - draft.start
  for (let start = nextHalfHour(item.endMinute!); start <= LATEST; start += HALF_HOUR) if (!inWayAt(start, start + lasts)) return { item, free: start }
  return { item }
}

export const DRAFT_ID = 'new-event'

/** The draft as an item, for the week behind the form and the day beside it. */
export function draftItem(draft: Draft): CalendarItem | undefined {
  const title = draft.title.trim()
  if (!title || draft.kind === 'holiday' || endsTooSoon(draft)) return undefined
  return { id: DRAFT_ID, kind: draft.kind, title, start: draft.date, ...(!draft.allDay && { startMinute: draft.start, endMinute: draft.end }), ...(draft.where.trim() && { where: draft.where.trim() }), draft: true }
}

/** What stands around it that day: the one before, the draft, the one after; the one in its way first. */
export function around(draft: Draft, items: readonly CalendarItem[], clash?: Clash): CalendarItem[] {
  const mine = draftItem(draft)
  if (!mine || draft.allDay) return []
  const day = [...items.filter((item) => item.start === draft.date && item.startMinute !== undefined), mine].sort((a, b) => a.startMinute! - b.startMinute!)
  const at = day.indexOf(mine)
  const hit = clash ? day.findIndex((item) => item.id === clash.item.id) : -1
  return hit >= 0 ? day.filter((_, i) => i === hit || i === at || i === at + 1) : day.slice(Math.max(0, at - 1), at + 2)
}

const hhmm = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

/** `canHide`: this school may keep a whole-school event from its families. */
export function newEventOf({ kind, title, date, allDay, start, end, where, notes, staff, families }: Draft, canHide: boolean): NewEvent {
  return {
    kind,
    title: title.trim(),
    date,
    isAllDay: allDay,
    ...(!allDay && { startTime: hhmm(start), endTime: hhmm(end) }),
    ...(where.trim() && kind !== 'fees' && kind !== 'holiday' && { location: where.trim() }),
    ...(notes.trim() && { notes: notes.trim() }),
    audience: staff ? 'staff' : 'whole_school',
    ...(canHide && !staff && !families && kind !== 'holiday' && kind !== 'fees' && { familiesSee: false }),
  }
}

/** A day this far off is named with its date. */
export const isNear = (date: string, today: string) => date >= today && date < addIsoDays(today, 7)
