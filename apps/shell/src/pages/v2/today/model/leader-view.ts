/**
 * The leader's day as the Overview kit draws it: the hung spine in, rows in
 * the school's words out ("10:15 AM", "Period 2", "Periods 4 to 6",
 * "Dismissal"), each item with its words and at most one action. The page
 * turns each action into the shared button it names (P-2: one filled).
 */
import { clock, QUIET_FOLD } from './words'
import type { DayItem, HungDay } from './hang'

type ActionLook = 'filled' | 'tonal'

export interface ItemAction {
  label: string
  look: ActionLook
  /** Where it opens (TD-1: exactly what it names, narrowed). */
  to: string
  params?: Readonly<Record<string, string>>
}

export interface LeaderItem extends DayItem {
  title: string
  sub?: string
  action?: ItemAction
  /** Student leave, decided on the row itself. */
  asks?: boolean
}

export interface LeaderRowView {
  key: string
  time: string
  name: string
  st: 'past' | 'now' | 'next' | 'brk' | 'later' | 'end'
  p?: number
  now?: { time: string; bell: string }
  quiet?: string
  items: Array<Pick<LeaderItem, 'key' | 'title' | 'sub' | 'tone' | 'action' | 'asks'> & { at?: string }>
}

/** "Period 4".."Period 6" → "Periods 4 to 6"; other runs keep both names. */
export function runName(from: string, through: string): string {
  const a = /^Period (\d+)$/.exec(from), b = /^Period (\d+)$/.exec(through)
  return a && b ? `Periods ${a[1]} to ${b[1]}` : `${from} to ${through}`
}

/** `quiet`: by row key, what a row with nothing on it says instead (its reads found nothing). */
export function leaderRows(day: HungDay<LeaderItem>, now: string, breakLines: Readonly<Record<string, string>> = {}, quiet: Readonly<Record<string, string>> = {}, timeless = false): LeaderRowView[] {
  return day.rows.map((r) => {
    const isNow = r.st === 'now'
    const timedItems = r.items.map((it) => {
      // An item shows its own time only on a row that isn't already that time.
      const own = !timeless && it.at && it.at !== r.start && r.st !== 'end' && !it.periodId ? clock(it.at) : undefined
      return { key: it.key, title: it.title, sub: it.sub, tone: it.tone, action: it.action, asks: it.asks, at: own }
    })
    return {
      key: r.key,
      time: timeless ? '' : clock(r.start),
      name: r.st === 'end' ? 'Dismissal' : r.through ? runName(r.name, r.through) : r.name,
      st: r.st,
      p: r.p,
      now: !timeless && isNow && r.bellIn != null ? { time: clock(now), bell: `Bell in ${r.bellIn} min` } : undefined,
      quiet: r.items.length ? undefined : r.isBreak ? breakLines[r.name] : r.through ? QUIET_FOLD : quiet[r.key],
      items: timedItems,
    }
  })
}
