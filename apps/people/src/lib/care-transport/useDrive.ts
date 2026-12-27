/**
 * Drive mode's state: the routes this driver drives, the trip running now,
 * the agreement to share the bus's place, and the positions sent while the
 * trip runs. Location is read and sent only between start and end (TR-1):
 * nothing watches the position before Start trip or after End trip, and a trip
 * picked up after a reload or from another phone waits for Keep sharing.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { UserResponseDto } from '@aibrains/shared-types'
import { ABACContext, rolesAtSchool } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { readApiError } from '@edforge/api-client/errors'
import { useBuses, useEndTrip, useLiveTrips, useMyTrips, useRoutes, useStartTrip } from '@edforge/api-client/hooks'
import {
  assignedRoutes,
  crewRoutes,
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
import { consentKey, getConsent, grantConsent, sendEmptyCheck, sendFixes, sendHelp } from './drive-api'

export type Place = 'unknown' | 'asking' | 'denied' | 'unavailable'
export type Notice = 'not-driver' | 'running' | 'aide-needed' | 'start-failed' | 'offline' | null

/** The server calls a bus stale once its last fix is this old, so no warning comes sooner. */
const FIRST_FIX_DUE_MS = 2 * 60 * 1000

/** The server names the riders still marked on when it asks for the check. */
function stillOnBoard(error: unknown): boolean {
  const ids = (readApiError(error).payload.meta as { studentIds?: unknown } | undefined)?.studentIds
  return Array.isArray(ids) && ids.length > 0
}

/** Below this the bus counts as stopped, read from the phone's own speed. */
const STOPPED_KMH = 3

export function useDrive(schoolId: string | null) {
  const client = useQueryClient()
  const user = useContext(ABACContext)?.user
  const userId = user?.id
  // Transport crew hold no transport read: the server gives them their own buses, and nothing else.
  const crew = !!user && !!schoolId && (rolesAtSchool(user, schoolId) as string[]).includes('TransportCrew')
  const profile = useQuery({
    queryKey: ['user', userId],
    queryFn: () => apiGet<UserResponseDto>(`/users/${userId}`),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  })
  const routes = useRoutes(schoolId, { canRead: !crew })
  const buses = useBuses(schoolId, { canRead: !crew })
  const live = useLiveTrips(schoolId, { canRead: !crew })
  const own = useMyTrips(schoolId, { canRead: crew })

  const driven = useMemo(() => crewRoutes(own.data?.items), [own.data])
  const mine = crew ? driven.routes : assignedRoutes(routes.data?.items ?? [], buses.data?.items ?? [], profile.data?.staffId)
  const running = crew ? (own.data ? driven.running : undefined) : live.data?.items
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
  // What stands between the driver and End trip: the walk to the back, or riders not yet handed over.
  const [check, setCheck] = useState<'needed' | 'on-board' | null>(null)
  // When the driver last tapped to share from this phone. Null: nothing is read or sent here (ruling, 25 Dec).
  const [sharedSince, setSharedSince] = useState<number | null>(null)
  const [, setTick] = useState(0)

  const queue = useRef<DriveFix[]>([])
  const sending = useRef(false)
  const resumed = useRef(false)
  const seenLive = useRef<string | null>(null)

  const stopRun = useCallback(() => {
    sessionStorage.removeItem(RUN_STORAGE_KEY)
    queue.current = []
    setSharedSince(null)
    setCheck(null)
    setRun(null)
  }, [])

  // A reload, or the driver's other phone, picks up the trip the server shows running on their own
  // route; a stored trip the server no longer shows is dropped.
  useEffect(() => {
    if (resumed.current || !running || !route) return
    resumed.current = true
    const stored = readStoredRun(sessionStorage)
    if (stored && !running.some((trip) => trip.tripId === stored.tripId && trip.routeId === stored.routeId)) sessionStorage.removeItem(RUN_STORAGE_KEY)
    const current = running.find((trip) => trip.routeId === route.routeId)
    if (current) setRun({ routeId: current.routeId, tripId: current.tripId, direction: current.direction, startedAt: current.startedAt })
  }, [running, route])

  // While a trip is on screen, read it again: the server may have ended it, and `stale` moves.
  useEffect(() => {
    if (!run) return
    const timer = window.setInterval(() => {
      setTick((n) => n + 1)
      void client.invalidateQueries({ queryKey: ['transport-live'] })
    }, SEND_EVERY_MS)
    return () => window.clearInterval(timer)
  }, [run, client])

  // A trip the server showed and no longer does has ended. One it never showed yet was just started.
  useEffect(() => {
    if (!run || !running) return
    if (running.some((trip) => trip.tripId === run.tripId)) seenLive.current = run.tripId
    else if (seenLive.current === run.tripId) {
      stopRun()
      setEndedAt(new Date().toISOString())
    }
  }, [running, run, stopRun])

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

  // While the driver shares: watch the position, send what was gathered, keep the screen on.
  const sharing = sharedSince !== null
  useEffect(() => {
    if (!run || !sharing) return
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
  }, [run, sharing, flush])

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
        setSharedSince(Date.now())
        setRun(next)
      } catch (error) {
        const failure = classifyFailure(error)
        queue.current = []
        if (failure === 'consent') await client.invalidateQueries({ queryKey: consentKey(schoolId) })
        else setNotice(failure === 'not-driver' ? 'not-driver' : failure === 'running' ? 'running' : failure === 'aide-needed' ? 'aide-needed' : failure === 'offline' ? 'offline' : 'start-failed')
      } finally {
        setBusy(false)
      }
    },
    [schoolId, route, busy, startWrite, client],
  )

  const endRun = useCallback(
    async (checkFirst: boolean) => {
      if (!run || !schoolId || busy) return
      setBusy(true)
      try {
        if (checkFirst) await sendEmptyCheck(schoolId, run.routeId, run.tripId)
        await endWrite.mutateAsync(run.tripId)
        stopRun()
        setEndedAt(new Date().toISOString())
      } catch (error) {
        const failure = classifyFailure(error)
        if (failure === 'ended' || failure === 'not-driver') {
          stopRun()
          setEndedAt(new Date().toISOString())
        } else if (failure === 'check-needed') setCheck(stillOnBoard(error) ? 'on-board' : 'needed')
        else if (failure === 'on-board') setCheck('on-board')
        else setNotice('offline')
      } finally {
        setBusy(false)
      }
    },
    [run, schoolId, busy, endWrite, stopRun],
  )
  const finish = useCallback(() => endRun(false), [endRun])
  const confirmEmpty = useCallback(() => {
    setCheck(null)
    return endRun(true)
  }, [endRun])
  const dismissCheck = useCallback(() => setCheck(null), [])

  // The call to the school is the help itself; this only marks the trip, so a refusal stays quiet.
  const askHelp = useCallback(() => {
    if (run && schoolId) void sendHelp(schoolId, run.routeId, run.tripId).catch(() => undefined)
  }, [run, schoolId])

  const keepSharing = useCallback(() => {
    setPlace('unknown')
    setSharedSince(Date.now())
  }, [])

  const reads = crew ? [own] : [routes, buses, live]
  const liveTrip = run ? running?.find((t) => t.tripId === run.tripId) : undefined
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
    /** This phone is sharing, and the server has had no fix for two minutes. */
    stale: sharedSince !== null && Date.now() - sharedSince >= FIRST_FIX_DUE_MS && (liveTrip?.stale ?? false),
    sharing,
    keepSharing,
    askHelp,
    endedAt,
    place,
    notice,
    moving,
    busy,
    agree,
    start,
    finish,
    check,
    confirmEmpty,
    dismissCheck,
    retry: () => {
      void client.invalidateQueries({ queryKey: ['transport-routes'] })
      void client.invalidateQueries({ queryKey: ['transport-vehicles'] })
      void client.invalidateQueries({ queryKey: ['transport-live'] })
      void profile.refetch()
      void consent.refetch()
    },
  }
}
