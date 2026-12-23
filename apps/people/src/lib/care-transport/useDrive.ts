/**
 * Drive mode's state: the routes this driver drives, the trip running now,
 * the agreement to share the bus's place, and the positions sent while the
 * trip runs. Location is read and sent only between start and end (TR-1):
 * nothing watches the position before Start trip or after End trip.
 */
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { UserResponseDto } from '@aibrains/shared-types'
import { ABACContext } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { useBuses, useEndTrip, useLiveTrips, useRoutes, useStartTrip } from '@edforge/api-client/hooks'
import {
  assignedRoutes,
  classifyFailure,
  fixFromPosition,
  pushFix,
  readStoredRun,
  RUN_STORAGE_KEY,
  SEND_EVERY_MS,
  takeBatch,
  type Direction,
  type DriveFix,
  type DriveRun,
} from './drive-model'
import { consentKey, getConsent, grantConsent, sendFixes } from './drive-api'

export type Place = 'unknown' | 'asking' | 'denied' | 'unavailable'
export type Notice = 'not-driver' | 'running' | 'start-failed' | 'offline' | null

/** Below this the bus counts as stopped, read from the phone's own speed. */
const STOPPED_KMH = 3

export function useDrive(schoolId: string | null) {
  const client = useQueryClient()
  const userId = useContext(ABACContext)?.user?.id
  const profile = useQuery({
    queryKey: ['user', userId],
    queryFn: () => apiGet<UserResponseDto>(`/users/${userId}`),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  })
  const routes = useRoutes(schoolId)
  const buses = useBuses(schoolId)
  const live = useLiveTrips(schoolId)

  const mine = assignedRoutes(routes.data?.items ?? [], buses.data?.items ?? [], profile.data?.staffId)
  const route = mine[0] ?? null
  const consent = useQuery({
    queryKey: consentKey(schoolId ?? ''),
    queryFn: () => getConsent(schoolId!),
    enabled: !!schoolId && !!route,
    retry: false,
  })
  const startWrite = useStartTrip(schoolId, route?.routeId)
  const endWrite = useEndTrip(schoolId, route?.routeId)

  const [run, setRun] = useState<DriveRun | null>(null)
  const [endedAt, setEndedAt] = useState<string | null>(null)
  const [place, setPlace] = useState<Place>('unknown')
  const [notice, setNotice] = useState<Notice>(null)
  // Moving only once the phone reports a speed: a phone that reports none can still end the trip.
  const [moving, setMoving] = useState(false)
  const [busy, setBusy] = useState(false)

  const queue = useRef<DriveFix[]>([])
  const sending = useRef(false)
  const resumed = useRef(false)

  const stopRun = useCallback(() => {
    sessionStorage.removeItem(RUN_STORAGE_KEY)
    queue.current = []
    setRun(null)
  }, [])

  // A reload, or the driver's other phone, picks up the trip the server shows running on their own
  // route; a stored trip the server no longer shows is dropped.
  useEffect(() => {
    if (resumed.current || !live.data || !route) return
    resumed.current = true
    const stored = readStoredRun(sessionStorage)
    if (stored && !live.data.items.some((trip) => trip.tripId === stored.tripId && trip.routeId === stored.routeId)) sessionStorage.removeItem(RUN_STORAGE_KEY)
    const running = live.data.items.find((trip) => trip.routeId === route.routeId)
    if (running) setRun({ routeId: running.routeId, tripId: running.tripId, direction: running.direction, startedAt: running.startedAt })
  }, [live.data, route])

  const flush = useCallback(async () => {
    if (!run || !schoolId || sending.current || queue.current.length === 0) return
    sending.current = true
    const { batch, rest } = takeBatch(queue.current)
    try {
      await sendFixes(schoolId, run.routeId, run.tripId, batch)
      queue.current = rest(batch)
      setNotice((n) => (n === 'offline' ? null : n))
    } catch (error) {
      const failure = classifyFailure(error)
      if (failure === 'ended' || failure === 'not-driver') {
        stopRun()
        setEndedAt(new Date().toISOString())
      } else setNotice('offline')
    } finally {
      sending.current = false
    }
  }, [run, schoolId, stopRun])

  // While a trip runs: watch the position, send what was gathered, keep the screen on.
  useEffect(() => {
    if (!run) return
    let wake: WakeLockSentinel | null = null
    const keepAwake = async () => {
      try {
        wake = (await navigator.wakeLock?.request('screen')) ?? null
      } catch {
        wake = null
      }
    }
    void keepAwake()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void keepAwake()
        void flush()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        setPlace('unknown')
        const fix = fixFromPosition(position)
        if (fix.speedKmh !== undefined) setMoving(fix.speedKmh >= STOPPED_KMH)
        queue.current = pushFix(queue.current, fix)
      },
      (error) => setPlace(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    )
    const timer = window.setInterval(() => void flush(), SEND_EVERY_MS)
    return () => {
      navigator.geolocation.clearWatch(watch)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      void wake?.release().catch(() => undefined)
    }
  }, [run, flush])

  const granted = consent.data?.consent?.status === 'granted' && consent.data.consent.consentVersion === consent.data.consentVersion

  const agree = useCallback(async () => {
    if (!schoolId) return
    await grantConsent(schoolId)
    await client.invalidateQueries({ queryKey: consentKey(schoolId) })
  }, [schoolId, client])

  const start = useCallback(
    async (direction: Direction) => {
      if (!schoolId || !route || busy) return
      setBusy(true)
      setNotice(null)
      setEndedAt(null)
      setPlace('asking')
      try {
        const first = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 }),
        )
        queue.current = pushFix([], fixFromPosition(first))
        setPlace('unknown')
      } catch (error) {
        setPlace((error as GeolocationPositionError).code === 1 ? 'denied' : 'unavailable')
        setBusy(false)
        return
      }
      try {
        const trip = await startWrite.mutateAsync({ direction })
        const next: DriveRun = { routeId: route.routeId, tripId: trip.tripId, direction, startedAt: trip.startedAt }
        sessionStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(next))
        setMoving(false)
        setRun(next)
      } catch (error) {
        const failure = classifyFailure(error)
        queue.current = []
        if (failure === 'consent') await client.invalidateQueries({ queryKey: consentKey(schoolId) })
        else setNotice(failure === 'not-driver' ? 'not-driver' : failure === 'running' ? 'running' : failure === 'offline' ? 'offline' : 'start-failed')
      } finally {
        setBusy(false)
      }
    },
    [schoolId, route, busy, startWrite, client],
  )

  const finish = useCallback(async () => {
    if (!run || !schoolId || busy) return
    setBusy(true)
    try {
      await endWrite.mutateAsync(run.tripId)
      stopRun()
      setEndedAt(new Date().toISOString())
    } catch (error) {
      const failure = classifyFailure(error)
      if (failure === 'ended' || failure === 'not-driver') {
        stopRun()
        setEndedAt(new Date().toISOString())
      } else setNotice('offline')
    } finally {
      setBusy(false)
    }
  }, [run, schoolId, busy, endWrite, stopRun])

  const reads = [routes, buses, live]
  const liveTrip = run ? live.data?.items.find((t) => t.tripId === run.tripId) : undefined
  return {
    /** `off`: a transport switch is off at this school; the page says so and sends nothing. */
    off: reads.some((r) => r.state === 'off'),
    refused: reads.some((r) => r.state === 'refused'),
    loading: profile.isLoading || reads.some((r) => r.state === 'loading') || consent.isLoading,
    failed: profile.isError || reads.some((r) => r.state === 'failed') || consent.isError,
    route,
    /** The driver's own face for the crew line. */
    me: profile.data ? { id: profile.data.staffId ?? profile.data.userId, name: [profile.data.firstName, profile.data.lastName].filter(Boolean).join(' '), photoUrl: profile.data.photoUrl } : null,
    granted,
    run,
    /** The server has no fix from this trip in the last two minutes. */
    stale: liveTrip?.stale ?? false,
    endedAt,
    place,
    notice,
    moving,
    busy,
    agree,
    start,
    finish,
    retry: () => {
      void client.invalidateQueries({ queryKey: ['transport-routes'] })
      void client.invalidateQueries({ queryKey: ['transport-vehicles'] })
      void client.invalidateQueries({ queryKey: ['transport-live'] })
      void profile.refetch()
      void consent.refetch()
    },
  }
}
