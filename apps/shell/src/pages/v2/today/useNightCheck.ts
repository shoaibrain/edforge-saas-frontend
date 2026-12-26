/**
 * Tonight's and last night's attendance alerts, so a boarder missed last night
 * doesn't drop off Today at midnight. The read itself is asked, not the
 * wardens' message, which `acadRollCallAlerts` may leave unsent.
 */
import { useMemo } from 'react'
import { useNightAttendanceAlerts } from '@edforge/api-client/hooks'
import { nightCheck, type NightCheckItem } from './model/night-check'

export interface NightCheck {
  items: NightCheckItem[]
  /** Both nights have answered; until then nothing may say all is well. */
  settled: boolean
  /** Set when a night couldn't be read: silence must not read as everyone in. */
  retry?: () => void
  /** Which night to name as unread: last night's where both failed. */
  unread?: 'last night’s' | 'tonight’s'
}

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

export function useNightCheck(schoolId: string, today: string, { canRead }: { canRead: boolean }): NightCheck {
  const tonight = useNightAttendanceAlerts(schoolId, { date: today, session: 'night' }, { canRead })
  const lastNight = useNightAttendanceAlerts(schoolId, { date: dayBefore(today), session: 'night' }, { canRead })
  const items = useMemo(() => nightCheck(tonight.data, lastNight.data), [tonight.data, lastNight.data])
  // A 404 is not an answer either: the night was not checked.
  const unchecked = canRead ? [tonight, lastNight].filter((r) => r.state === 'failed' || r.state === 'missing' || r.stale) : []
  const settled = [tonight, lastNight].every((r) => r.state !== 'loading')
  const retry = unchecked.length ? () => unchecked.forEach((r) => r.refetch()) : undefined
  const unread = unchecked.length ? (unchecked.includes(lastNight) ? 'last night’s' as const : 'tonight’s' as const) : undefined
  return { items, retry, unread, settled }
}
