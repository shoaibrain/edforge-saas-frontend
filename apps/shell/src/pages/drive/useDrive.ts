import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useCurrentUserProfile } from '../../hooks/useCurrentUserAvatar'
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
  type DriveFailure,
  type DriveFix,
  type DriveRun,
} from './drive-model'
import { driveKeys, endTrip, getConsent, grantConsent, listLive, listRoutes, listVehicles, sendFixes, startTrip, withdrawConsent } from './drive-api'

/** Why the page shows the trip as over. */
export type EndedBecause = 'self' | 'taken' | 'withdrawn'
export type Place = 'unknown' | 'asking' | 'denied' | 'unavailable'
export type Notice = 'not-driver' | 'running' | 'start-failed' | 'offline' | null

export function useDrive(schoolId: string | null) {
  const client = useQueryClient()
  const switches = useFeatureSwitches()
  const featuresOn = switches.isOn('acadTransport') && switches.isOn('acadBusTracking')
  const enabled = Boolean(schoolId) && featuresOn

  const consent = useQuery({ queryKey: driveKeys.consent(schoolId ?? ''), queryFn: () => getConsent(schoolId!), enabled, retry: false })
  const routes = useQuery({ queryKey: driveKeys.routes(schoolId ?? ''), queryFn: () => listRoutes(schoolId!), enabled, retry: false })
  const vehicles = useQuery({ queryKey: driveKeys.vehicles(schoolId ?? ''), queryFn: () => listVehicles(schoolId!), enabled, retry: false })
  const profile = useCurrentUserProfile()
  const live = useQuery({ queryKey: driveKeys.live(schoolId ?? ''), queryFn: () => listLive(schoolId!), enabled, retry: false })

  const [run, setRun] = useState<DriveRun | null>(null)
  const [ended, setEnded] = useState<EndedBecause | null>(null)
  const [place, setPlace] = useState<Place>('unknown')
  const [notice, setNotice] = useState<Notice>(null)
  const [lastSentAt, setLastSentAt] = useState<number | null>(null)
  const [waiting, setWaiting] = useState(0)
  const [busy, setBusy] = useState(false)

  const queue = useRef<DriveFix[]>([])
  const sending = useRef(false)
  const resumed = useRef(false)

  const stopRun = useCallback((because: EndedBecause) => {
    sessionStorage.removeItem(RUN_STORAGE_KEY)
    queue.current = []
    setWaiting(0)
    setRun(null)
    setEnded(because)
  }, [])

  // A reload while a trip runs picks it up again, only when the server still shows that very trip.
  useEffect(() => {
    if (resumed.current || !live.data) return
    resumed.current = true
    const stored = readStoredRun(sessionStorage)
    if (!stored) return
    if (live.data.items.some((trip) => trip.tripId === stored.tripId && trip.routeId === stored.routeId)) setRun(stored)
    else sessionStorage.removeItem(RUN_STORAGE_KEY)
  }, [live.data])

  const flush = useCallback(async () => {
    if (!run || !schoolId || sending.current || queue.current.length === 0) return
    sending.current = true
    const { batch, rest } = takeBatch(queue.current)
    try {
      await sendFixes(schoolId, run.routeId, run.tripId, batch)
      queue.current = rest(batch)
      setWaiting(queue.current.length)
      setLastSentAt(Date.now())
      setNotice((n) => (n === 'offline' ? null : n))
    } catch (error) {
      const failure: DriveFailure = classifyFailure(error)
      if (failure === 'ended' || failure === 'not-driver') stopRun('taken')
      else setNotice('offline')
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
        queue.current = pushFix(queue.current, fixFromPosition(position))
        setWaiting(queue.current.length)
        if (lastSentAt === null) void flush()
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
    // lastSentAt only decides whether the first fix goes at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, flush])

  const agree = useMutation({
    mutationFn: () => grantConsent(schoolId!),
    onSuccess: () => client.invalidateQueries({ queryKey: driveKeys.consent(schoolId ?? '') }),
  })

  const start = useCallback(
    async (routeId: string, direction: Direction) => {
      if (!schoolId || busy) return
      setBusy(true)
      setNotice(null)
      setEnded(null)
      setPlace('asking')
      try {
        const first = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 }),
        )
        queue.current = pushFix([], fixFromPosition(first))
        setWaiting(1)
        setPlace('unknown')
      } catch (error) {
        const code = (error as GeolocationPositionError).code
        setPlace(code === 1 ? 'denied' : 'unavailable')
        setBusy(false)
        return
      }
      try {
        const trip = await startTrip(schoolId, routeId, direction)
        const next: DriveRun = { routeId, tripId: trip.tripId, direction, startedAt: trip.startedAt }
        sessionStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(next))
        setLastSentAt(null)
        setRun(next)
      } catch (error) {
        const failure = classifyFailure(error)
        queue.current = []
        setWaiting(0)
        if (failure === 'consent') await client.invalidateQueries({ queryKey: driveKeys.consent(schoolId) })
        else setNotice(failure === 'not-driver' ? 'not-driver' : failure === 'running' ? 'running' : failure === 'offline' ? 'offline' : 'start-failed')
      } finally {
        setBusy(false)
      }
    },
    [schoolId, busy, client],
  )

  const finish = useCallback(async () => {
    if (!run || !schoolId || busy) return
    setBusy(true)
    try {
      await endTrip(schoolId, run.routeId, run.tripId)
      stopRun('self')
    } catch (error) {
      const failure = classifyFailure(error)
      if (failure === 'ended' || failure === 'not-driver') stopRun('taken')
      else setNotice('offline')
    } finally {
      setBusy(false)
    }
  }, [run, schoolId, busy, stopRun])

  const withdraw = useCallback(async () => {
    if (!schoolId || busy) return
    setBusy(true)
    try {
      await withdrawConsent(schoolId)
      if (run) stopRun('withdrawn')
      await client.invalidateQueries({ queryKey: driveKeys.consent(schoolId) })
    } catch {
      setNotice('start-failed')
    } finally {
      setBusy(false)
    }
  }, [schoolId, busy, run, stopRun, client])

  const granted = consent.data?.consent?.status === 'granted' && consent.data.consent.consentVersion === consent.data.consentVersion

  return {
    featuresOn,
    switchesLoading: switches.status === 'loading',
    loading: enabled && (consent.isPending || routes.isPending || vehicles.isPending || profile.isPending),
    failed: enabled && (consent.isError || routes.isError || vehicles.isError || profile.isError),
    refused: enabled && [consent, routes, vehicles].some((q) => q.isError && (q.error as { response?: { status?: number } } | null)?.response?.status === 403),
    mine: assignedRoutes(routes.data?.items ?? [], vehicles.data?.items ?? [], profile.data?.staffId),
    granted,
    run,
    ended,
    place,
    notice,
    lastSentAt,
    waiting,
    busy,
    agree: () => agree.mutateAsync(),
    agreeing: agree.isPending,
    start,
    finish,
    withdraw,
    clearNotice: () => setNotice(null),
    clearEnded: () => setEnded(null),
  }
}
