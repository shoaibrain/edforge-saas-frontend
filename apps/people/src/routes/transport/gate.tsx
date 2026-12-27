/**
 * Boarding at the gate (people/transport/gate-boarding): the transport office taps each child
 * onto their afternoon bus. The server takes only "got on" and its undo from the office, and only
 * once the driver has started the trip (edforge #2642, switch acadTransportGateBoarding).
 *
 * Differences from the drawing, until the server has the data: no card scan
 * (so no wrong-bus stop), no photos and no "Choose a bus aide".
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Bus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolSettings } from '@edforge/date-utils'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useLiveTrips, useRouteRiders, useRoutes, useStudentList } from '@edforge/api-client/hooks'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { EmptyState, ErrorState, LiveNotice, LiveSkeleton, NoAccess, Seats, useIsPhone } from '@edforge/ui'
import type { TransportRouteResponseDto, TripViewDto } from '@aibrains/shared-types'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { schoolDay } from '../../lib/care-transport/helper-model'
import { useScanQueue } from '../../lib/care-transport/useScanQueue'
import type { TripCheck } from '../../lib/care-transport/trips-model'
import { clock } from './parts'
import { GoHome } from '../../components/care-transport/GoHome'
import { PhoneRoot } from '../../components/care-transport/PhoneRoot'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4'
const quiet = 'text-[rgb(var(--text-secondary))]'

type Names = Map<string, string>

/** Every student's name: the riders read carries ids only. */
function useNames(schoolId: string | null, canRead: boolean): Names {
  const list = useStudentList(schoolId, { limit: 200 }, { canRead, role: 'Staff' })
  const { hasMore, loadingMore, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore) loadMore()
  }, [hasMore, loadingMore, loadMore])
  return useMemo(() => new Map(list.rows.map((s) => [s.studentId, `${s.firstName} ${s.lastName}`])), [list.rows])
}

function useAfternoonRiders(schoolId: string, routeId: string, today: string) {
  const { isOn } = useFeatureSwitches()
  const days = isOn('acadTransportRiderDays')
  const read = useRouteRiders(schoolId, routeId, days ? { direction: 'from_school', date: today } : {})
  const riders = (read.data?.items ?? []).filter((r) => !r.directions || r.directions.includes('from_school'))
  const excused = (r: (typeof riders)[number]) => (r as Rider).notRiding?.find((n) => n.date === today && n.direction === 'from_school')
  return { read, riders, excused }
}

type Rider = {
  studentId: string
  notRiding?: { date: string; direction: string; by: { name: string } }[]
  otherCollector?: { date: string; name: string }[]
}

/** How many are still to board, when the bus's riders are known. */
type Left = number | 'loading' | 'failed'

interface BayProps {
  /** Whether the live trips have answered. */
  liveState: string
  retry: () => void
  schoolId: string
  route: TransportRouteResponseDto
  trip: TripViewDto | undefined
  today: string
  names: Names
  /** On board by the server's last answer. */
  seen: readonly string[]
  onLeft: (routeId: string, left: Left) => void
  /** The bus on this route, and its aide's first name. */
  bus?: string
  aide?: string
}

function Bay({ liveState, retry, schoolId, route, trip, today, names, seen, onLeft, bus, aide }: BayProps) {
  const { t } = useTranslation('people')
  const { read, riders, excused } = useAfternoonRiders(schoolId, route.routeId, today)
  const queue = useScanQueue(schoolId, route.routeId, trip?.tripId)
  // What this screen has tapped, held until the next read of the bus agrees.
  const [mine, setMine] = useState<Record<string, boolean>>({})

  const due = riders.filter((r) => !excused(r))
  const waiting = new Map(queue.taps.map((s) => [s.studentId, s.event === 'boarded']))
  const on = new Set(due.map((r) => r.studentId).filter((id) => waiting.get(id) ?? mine[id] ?? seen.includes(id)))
  const left: Left = read.state === 'ready' ? due.length - on.size : read.state === 'loading' ? 'loading' : 'failed'
  useEffect(() => onLeft(route.routeId, left), [onLeft, route.routeId, left])

  const nameOf = (id: string) => names.get(id) ?? t('trips.aChild')
  const press = (id: string) => {
    const boarding = !on.has(id)
    setMine((m) => ({ ...m, [id]: boarding }))
    void queue.tap([boarding ? { studentId: id, event: 'boarded' } : { studentId: id, event: 'undo', undoes: 'boarded' }])
  }
  useEffect(() => {
    if (queue.refused) setMine({})
  }, [queue.refused])

  const collected = due.flatMap((r) => {
    const other = (r as Rider).otherCollector?.find((o) => o.date === today)
    return other ? [{ id: r.studentId, adult: other.name }] : []
  })

  const leaves = route.stops.map((s) => s.dropTime).filter(Boolean).sort()[0]
  const name = [bus, route.name].filter(Boolean).join(' · ')

  return (
    <section className={card} aria-label={route.name}>
      <h2 className="m-0 flex items-baseline justify-between gap-3 text-base font-semibold">
        {name}
        {read.state === 'ready' && due.length > 0 && <small className={`font-normal ${quiet}`}>{t('gate.count', { on: on.size, total: due.length })}</small>}
      </h2>
      <p className={`m-0 mt-1 text-sm ${quiet}`}>{[leaves && t('gate.leaves', { time: clock(leaves) }), aide && t('trips.helps', { name: aide })].filter(Boolean).join(' · ')}</p>
      {!trip && liveState === 'ready' && <p className={`m-0 mt-1 text-sm ${quiet}`}>{t('gate.noTrip')}</p>}
      {liveState === 'failed' && (
        <p className={`m-0 mt-1 text-sm ${quiet}`}>
          {t('gate.liveUnknown')}{' '}
          <button type="button" className="ef-btn plain touch" onClick={retry}>
            {t('papers.retry')}
          </button>
        </p>
      )}
      {collected.map((c) => (
        <p key={c.id} className={`m-0 mt-1 text-sm ${quiet}`} data-clarity-mask="true">
          {t('gate.collects', { child: nameOf(c.id), adult: c.adult })}
        </p>
      ))}
      {queue.refused && <LiveNotice tone="error">{t('gate.refused')}</LiveNotice>}
      {read.state === 'loading' && <LiveSkeleton />}
      {read.state === 'failed' && <ErrorState size="card" title={t('gate.error')} onRetry={read.refetch} />}
      {due.length > 0 && (
        <div className="mt-3">
          <Seats
            label={t('gate.faces', { bus: route.name })}
            tap={!!trip}
            board
            tight
            people={due.map((r) => ({ personId: r.studentId, name: nameOf(r.studentId) }))}
            pressed={on}
            onPress={(p) => press(p.personId!)}
          />
        </div>
      )}
    </section>
  )
}

function NotByBus({ schoolId, routeId, today, names }: { schoolId: string; routeId: string; today: string; names: Names }) {
  const { t } = useTranslation('people')
  const { riders, excused } = useAfternoonRiders(schoolId, routeId, today)
  return (
    <>
      {riders.filter(excused).map((r) => (
        <li key={r.studentId} className="py-1 text-sm" data-clarity-mask="true">
          {t('gate.notRiding', { child: names.get(r.studentId) ?? t('trips.aChild'), by: excused(r)!.by.name })}
        </li>
      ))}
    </>
  )
}

function GatePage() {
  const { t, i18n } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const allowed = rtAccess('trips-today/gate', personas) !== 'none'
  useFramePage({ wide: true })
  const phone = useIsPhone()
  const navigate = useNavigate()
  useDockPlace({ shape: 'record', kind: 'Route', back: { label: t('trips.title'), onPress: () => void navigate({ to: '/transport' as never }) } })
  const routes = useRoutes(schoolId, { canRead: allowed })
  const live = useLiveTrips(schoolId, { canRead: allowed })
  const names = useNames(schoolId, allowed)
  const buses = useBuses(schoolId, { canRead: allowed })
  const staff = useAllStaff(schoolId, { canRead: allowed })
  // Sends what any bus has saved, also once its trip is over.
  const saved = useScanQueue(schoolId, undefined, undefined)
  const timeZone = useSchoolSettings()?.timezone || undefined
  const today = schoolDay(new Date(), timeZone)

  // Without the handover switch the server has no list of who is on: only this screen's taps show.
  const checks = useQuery({
    queryKey: ['transport-live', schoolId, 'checks', today],
    queryFn: () => apiGet<{ items: TripCheck[] }>('/academics/transport/trip-checks', { schoolId, date: today }, { meta: { roleContext: 'Staff' as const, gracefulDegradation: true } }),
    enabled: !!schoolId && allowed,
    retry: false,
    refetchInterval: 30_000,
  })

  const [leftBy, setLeftBy] = useState<Record<string, Left>>({})
  const onLeft = useCallback((routeId: string, left: Left) => setLeftBy((all) => (all[routeId] === left ? all : { ...all, [routeId]: left })), [])

  const title = phone ? null : <h1 className="m-0">{t('gate.title')}</h1>
  const active = (routes.data?.items ?? []).filter((r) => r.isActive)

  if (!schoolId) return null
  if (!allowed || routes.state === 'off' || routes.state === 'refused') return <NoAccess page={t('gate.title')} title={t('gate.noAccess')} who={t('gate.noAccessWho')} />
  if (routes.state === 'loading') {
    return (
      <PhoneRoot title={t('gate.title')}>
        <div aria-busy="true">
          {title}
        <LiveSkeleton />
        </div>
      </PhoneRoot>
    )
  }
  if (routes.state === 'failed') {
    return (
      <PhoneRoot title={t('gate.title')}>
        <div>
          {title}
        <ErrorState size="card" title={t('gate.error')} onRetry={routes.refetch} />
        </div>
      </PhoneRoot>
    )
  }
  if (!active.length) {
    return (
      <PhoneRoot title={t('gate.title')}>
        <div>
          {title}
        <EmptyState size="card" icon={<Bus aria-hidden="true" />} title={t('gate.empty')} description={t('gate.emptyLine')} className="max-w-160" />
        </div>
      </PhoneRoot>
    )
  }

  // Nobody is said to be on board until every bus's riders are read.
  const counts = active.map((r) => leftBy[r.routeId] ?? 'loading')
  const known = counts.every((n) => typeof n === 'number')
  const left = counts.reduce<number>((n, c) => n + (typeof c === 'number' ? c : 0), 0)
  // No count is claimed until the trips and who is already on have answered too. A 404 is the
  // handover switch being off (or not released), not a failed read.
  const noChecks = (checks.error as { response?: { status?: number } } | null)?.response?.status === 404
  const failed = counts.includes('failed') || live.state === 'failed' || (checks.isError && !noChecks)
  const headline = failed ? t('gate.unknown') : known && live.state === 'ready' && !checks.isLoading ? (left ? t('gate.left', { count: left }) : t('gate.allOn')) : undefined
  const date = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'short', day: 'numeric', timeZone }).format(new Date())
  return (
    <PhoneRoot title={t('gate.title')}>
    <div>
      <header className="mb-4">
        {title}
        <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{t('gate.sub', { date, count: active.length })}</p>
      </header>
      {headline && <h2 className="ef-display m-0 mb-4 text-2xl font-semibold leading-8 phone:text-lg phone:leading-6">{headline}</h2>}
      {saved.unsent > 0 && saved.offline && <LiveNotice>{t('gate.offline', { count: saved.unsent })}</LiveNotice>}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {active.map((route) => {
          const trip = live.data?.items.find((x) => x.routeId === route.routeId && x.direction === 'from_school')
          const bus = buses.data?.items.find((b) => b.vehicleId === route.vehicleId)
          return (
            <Bay
              liveState={live.state}
              retry={live.refetch}
              bus={bus?.label}
              aide={staff.rows.find((s) => s.staffId === (route.aideStaffId ?? bus?.aideStaffId))?.firstName}
              key={route.routeId}
              schoolId={schoolId}
              route={route}
              trip={trip}
              today={today}
              names={names}
              seen={checks.data?.items?.find((c) => c.tripId === trip?.tripId)?.leftOnBoard ?? []}
              onLeft={onLeft}
            />
          )
        })}
        <section className={card} aria-label={t('gate.notByBus')}>
          <h2 className="m-0 mb-1 text-base font-semibold">{t('gate.notByBus')}</h2>
          <ul className="m-0 list-none p-0 [&:empty+p]:block">
            {active.map((r) => (
              <NotByBus key={r.routeId} schoolId={schoolId} routeId={r.routeId} today={today} names={names} />
            ))}
          </ul>
          {known && <p className={`m-0 hidden text-sm ${quiet}`}>{t('gate.allByBus')}</p>}
        </section>
      </div>
      <p className={`m-0 mt-4 text-sm ${quiet}`}>{t('gate.hint')}</p>
    </div>
    </PhoneRoot>
  )
}

/** Behind acadBusPages and the school's gate switch: switched off, the address goes home. */
export default function GateRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status, isOn } = useFeatureSwitches()
  if (status === 'loading') return <LiveSkeleton />
  if (on && isOn('acadTransportGateBoarding')) return <GatePage />
  return <GoHome />
}
