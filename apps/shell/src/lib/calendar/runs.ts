import { addIsoDays } from '@edforge/date-utils'
import type { LayeredEvent } from './source'

const endOf = (e: LayeredEvent) => (e.end && e.end > e.start ? e.end : e.start)

/**
 * Leave arrives one item per day; a person's leave that runs over several days
 * is one bar across them, never a repeat on each day. Consecutive days with the
 * same words join; other items pass through.
 */
export function joinLeaveRuns(events: readonly LayeredEvent[]): LayeredEvent[] {
  const leave = events.filter((e) => e.role === 'leave').sort((a, b) => a.start.localeCompare(b.start))
  const rest = events.filter((e) => e.role !== 'leave')
  const runs: LayeredEvent[] = []
  for (const e of leave) {
    const open = [...runs].reverse().find((r) => r.title === e.title && addIsoDays(endOf(r), 1) >= e.start)
    if (open) {
      const end = endOf(e) > endOf(open) ? endOf(e) : endOf(open)
      if (end > open.start) open.end = end
      continue
    }
    runs.push({ ...e })
  }
  return [...rest, ...runs]
}
