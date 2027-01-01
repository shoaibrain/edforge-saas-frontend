/**
 * The night attendance reads behind Today's alert: tonight, last night, and
 * further back while a residence has saved nothing since. The reads are asked,
 * not the wardens' message, which `acadRollCallAlerts` may leave unsent.
 */
import { useCallback, useEffect, useMemo } from 'react'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useNightAttendanceAlerts } from '@edforge/api-client/hooks'
import { needsOlderNight, nightCheck, type MissingGroup, type NotTaken } from './model/night-check'

export interface NightCheck {
  /** False where night attendance is off for this person or school: nothing is shown. */
  on: boolean
  missing: MissingGroup[]
  notTaken: NotTaken[]
  today: string
  lastNight: string
  /** Every night asked for has answered; until then nothing may say all is well. */
  settled: boolean
  /** Set when a night couldn't be read: silence must not read as everyone in. */
  retry?: () => void
}

const EVERY = 60_000

const daysBefore = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)

export function useNightCheck(schoolId: string, today: string, { canRead }: { canRead: boolean }): NightCheck {
  const { isOn } = useFeatureSwitches()
  const on = canRead && isOn('acadResidential') && isOn('acadRollCall')
  const night = (n: number) => ({ date: daysBefore(today, n), session: 'night' as const })

  // Seven nights at most, each older one asked only while a residence has nothing saved since.
  const r0 = useNightAttendanceAlerts(schoolId, night(0), { canRead: on })
  const r1 = useNightAttendanceAlerts(schoolId, night(1), { canRead: on })
  const more2 = on && needsOlderNight([r0.data, r1.data])
  const r2 = useNightAttendanceAlerts(schoolId, night(2), { canRead: more2 })
  const more3 = more2 && needsOlderNight([r0.data, r1.data, r2.data])
  const r3 = useNightAttendanceAlerts(schoolId, night(3), { canRead: more3 })
  const more4 = more3 && needsOlderNight([r0.data, r1.data, r2.data, r3.data])
  const r4 = useNightAttendanceAlerts(schoolId, night(4), { canRead: more4 })
  const more5 = more4 && needsOlderNight([r0.data, r1.data, r2.data, r3.data, r4.data])
  const r5 = useNightAttendanceAlerts(schoolId, night(5), { canRead: more5 })
  const more6 = more5 && needsOlderNight([r0.data, r1.data, r2.data, r3.data, r4.data, r5.data])
  const r6 = useNightAttendanceAlerts(schoolId, night(6), { canRead: more6 })

  const asked = [r0, r1, ...[r2, r3, r4, r5, r6].filter((_, i) => [more2, more3, more4, more5, more6][i])]
  const found = useMemo(() => nightCheck([r0.data, r1.data, r2.data, r3.data, r4.data, r5.data, r6.data]), [r0.data, r1.data, r2.data, r3.data, r4.data, r5.data, r6.data])
  // A 404 is not an answer either: the night was not checked.
  const unread = on ? asked.filter((r) => r.state === 'failed' || r.state === 'missing' || r.stale) : []
  const settled = !on || asked.every((r) => r.state !== 'loading')

  const { refetch: a } = r0
  const { refetch: b } = r1
  const again = useCallback(() => {
    a()
    b()
  }, [a, b])
  // Today is left open all evening: ask again each minute.
  useEffect(() => {
    if (!on) return
    const timer = window.setInterval(again, EVERY)
    return () => window.clearInterval(timer)
  }, [on, again])

  return {
    on,
    ...found,
    today,
    lastNight: daysBefore(today, 1),
    settled,
    retry: unread.length ? () => unread.forEach((r) => r.refetch()) : undefined,
  }
}
