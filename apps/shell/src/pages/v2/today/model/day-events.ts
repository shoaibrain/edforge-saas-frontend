/**
 * Today's school events on a leader's day (2.0.2 Today): each one still to
 * come before dismissal hangs off its hour, "Library · Monica Jenkins · 31
 * children". A staff duty in a break is said on the break's own line:
 * "30 minutes. Paul Rivera is on lunch duty." A meeting's agenda (#2547) and
 * how many parents haven't seen the notice about an event (#2479) come only
 * where the school's switch for each is on; otherwise they stay off.
 */
import { minutesOf } from '../../../../lib/teacher-day'
import type { SpineRow } from './day-spine'
import type { LeaderItem } from './leader-view'
import { andList, plural } from './words'

export interface TodayEvent {
  eventKey: string
  eventType: string
  description?: string
  isAllDay?: boolean
  startTime?: string
  endTime?: string
  audience?: string
  location?: string
  responsibleStaffIds?: readonly string[]
  expectedHeadcount?: number
  /** Only where its switch is on. */
  agenda?: string
  /** Parents told in the app who haven't seen it yet; only where its switch is on. */
  parentsNotSeen?: number
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

export function eventItems(o: {
  events: readonly TodayEvent[]
  spine: readonly SpineRow[]
  now: string
  /** Staff id -> their name. */
  names: ReadonlyMap<string, string>
}): { items: LeaderItem[]; breakLines: Record<string, string> } {
  const at = minutesOf(o.now)
  const timed = o.spine.filter((r) => r.st !== 'end')
  const close = timed.length ? minutesOf(timed[timed.length - 1].end) : Number.NaN
  const items: LeaderItem[] = []
  const breakLines: Record<string, string> = {}
  for (const e of o.events) {
    if (e.isAllDay || !e.startTime || !e.description || e.eventType === 'exam_window') continue
    const start = minutesOf(e.startTime), end = e.endTime ? minutesOf(e.endTime) : start
    if (end <= at || !(start < close)) continue
    const who = (e.responsibleStaffIds ?? []).flatMap((id) => (o.names.has(id) ? [o.names.get(id)!] : []))
    const brk = timed.find((r) => r.isBreak && minutesOf(r.start) <= start && start < minutesOf(r.end))
    if (brk && e.audience === 'faculty' && who.length) {
      const length = minutesOf(brk.end) - minutesOf(brk.start)
      breakLines[brk.name] = `${plural(length, 'minute')}. ${andList(who)} ${who.length === 1 ? 'is' : 'are'} on ${lowerFirst(e.description)}.`
      continue
    }
    const n = e.expectedHeadcount
    const count = n ? (e.audience === 'faculty' ? `${n} staff` : plural(n, 'child', 'children')) : undefined
    const told = e.parentsNotSeen === undefined ? undefined : e.parentsNotSeen > 0 ? `parents told in the app, ${e.parentsNotSeen} haven’t seen it` : 'parents told in the app'
    items.push({ key: `event-${e.eventKey}`, at: e.startTime.slice(0, 5), title: e.description, sub: [e.location, andList(who), count, told, e.agenda?.trim()].filter(Boolean).join(' · ') || undefined })
  }
  return { items, breakLines }
}
