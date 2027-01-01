/**
 * The buses' two alerts for a leader's Today. Nothing is asked where the school
 * doesn't run them, and an open page asks again each minute.
 */
import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGet, readApiError } from '@edforge/api-client'
import { useLiveTrips, useRoutes } from '@edforge/api-client/hooks'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { addIsoDays } from '@edforge/date-utils'
import { busCheck, type BusCheckItem, type TripCheckRead } from './model/bus-check'

export interface BusCheck {
  items: BusCheckItem[]
  /** Both reads have answered; until then nothing may say all is well. */
  settled: boolean
  /** Set when a read failed: silence must not read as every bus in. */
  retry?: () => void
}

// The Trips page's own key, so the two share one answer.
function useTripChecks(schoolId: string, date: string, on: boolean) {
  return useQuery({
    queryKey: ['transport-live', schoolId, 'checks', date],
    queryFn: () => apiGet<{ items: TripCheckRead[] }>('/academics/transport/trip-checks', { schoolId, date }, { meta: { roleContext: 'Staff' as const, gracefulDegradation: true } }),
    enabled: on && !!schoolId,
    retry: false,
  })
}

/** A school or person the server doesn't answer this for has nothing to show. */
const nothingThere = (error: unknown) => {
  const { status, code } = readApiError(error)
  return status === 403 || status === 404 || !!code?.endsWith('_DISABLED')
}

export function useBusCheck(schoolId: string, today: string, { canRead, zone }: { canRead: boolean; zone?: string }): BusCheck {
  const { isOn } = useFeatureSwitches()
  const live = useLiveTrips(schoolId, { canRead })
  const checksOn = canRead && isOn('acadTransport') && isOn('acadTransportHandovers')
  const checks = useTripChecks(schoolId, today, checksOn)
  // A child left on yesterday's last trip is still there after midnight.
  const earlier = useTripChecks(schoolId, addIsoDays(today, -1), checksOn)
  const liveItems = live.data?.items
  const checkItems = checksOn ? checks.data?.items : undefined
  const earlierItems = checksOn ? earlier.data?.items : undefined
  const found = !!liveItems?.some((t) => t.help) || !!checkItems?.some((c) => c.status !== 'open' && c.leftOnBoard.length) || !!earlierItems?.some((c) => c.leftOnBoard.length)
  // Route names are read only when there is a bus to name.
  const routes = useRoutes(schoolId, { canRead: canRead && found })

  const running = live.state === 'ready' || live.state === 'failed'
  const { refetch: askLive } = live
  const { refetch: askChecks } = checks
  const { refetch: askEarlier } = earlier
  useEffect(() => {
    if (!running && !checksOn) return
    const timer = window.setInterval(() => {
      if (running) askLive()
      if (checksOn) { void askChecks(); void askEarlier() }
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [running, checksOn, askLive, askChecks, askEarlier])

  const items = useMemo(() => {
    const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone })
    return busCheck(liveItems ?? [], checkItems ?? [], earlierItems ?? [], (id) => routes.data?.items.find((r) => r.routeId === id)?.name, (iso) => clock.format(new Date(iso)))
  }, [liveItems, checkItems, earlierItems, routes.data, zone])

  const liveFailed = live.state === 'failed' || live.stale
  const failed = (read: typeof checks) => read.isError && !nothingThere(read.error)
  const checksFailed = checksOn && (failed(checks) || failed(earlier))
  const retry = liveFailed || checksFailed ? () => { if (liveFailed) askLive(); if (checksFailed) { void askChecks(); void askEarlier() } } : undefined
  const settled = live.state !== 'loading' && (!checksOn || ((!!checks.data || checks.isError) && (!!earlier.data || earlier.isError)))
  return { items, retry, settled }
}
