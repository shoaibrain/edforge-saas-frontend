/**
 * A route (people/transport/route-detail): who gets on where, in which order, morning and
 * afternoon.
 *
 * Differences from the drawing, until the server has the data: the times are the
 * ones typed on the route, not learned from trips; a trip that has ended has no
 * line about how it went; there are no stand-ins and no map; and the only part of
 * a route that can be changed here is who rides.
 */
import { useEffect, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { BusFront, Clock, MapPin, Phone } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { isCode } from '@edforge/api-client/errors'
import { useBuses, useLiveTrips, useRoute, useRouteRiders, useStudentList, usePutOnRoute, useTakeOffRoute } from '@edforge/api-client/hooks'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { Avatar, EmptyState, ErrorState, LiveSkeleton, NoAccess, Segmented, useIsPhone } from '@edforge/ui'
import { useStaffDetail } from '../../hooks/useStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { routeStops, ridersThisWay, type Direction } from '../../lib/care-transport/route'
import { clock, Plate } from './parts'
import { GoHome } from '../../components/care-transport/GoHome'
import { WhoRides } from '../../components/care-transport/WhoRides'
import { PhoneRoot } from '../../components/care-transport/PhoneRoot'

const group = 'm-0 list-none rounded-xl bg-background-secondary px-4'
const line = 'flex gap-3 border-0 border-t-[0.5px] border-solid border-separator py-3 first:border-t-0'
const heading = 'm-0 mb-2 text-base font-semibold'
const FACES = 5
const NAMED = 3

function Crew({ staffId, role }: { staffId: string; role: 'drives' | 'helps' }) {
  const { t } = useTranslation('people')
  const { data } = useStaffDetail(staffId)
  const name = data ? `${data.firstName} ${data.lastSurname}` : ''
  const phone = (data as { telephones?: { telephoneNumber: string }[] } | undefined)?.telephones?.[0]?.telephoneNumber
  return (
    <li className={`${line} items-center`}>
      <Avatar decorative name={name} size="md" />
      <b className="min-w-0 flex-1 text-base" data-clarity-mask="true">
        {name ? t(`route.${role}`, { name }) : ''}
      </b>
      {phone && (
        <a className="ef-btn plain touch" href={`tel:${phone}`} aria-label={t('route.call', { name })}>
          <Phone aria-hidden="true" />
        </a>
      )}
    </li>
  )
}

/** Names for the riders: the riders read carries ids only. */
function useNames(schoolId: string | null, canRead: boolean) {
  const list = useStudentList(schoolId, { limit: 200 }, { canRead, role: 'Staff' })
  const { hasMore, loadingMore, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore) loadMore()
  }, [hasMore, loadingMore, loadMore])
  return new Map(list.rows.map((s) => [s.studentId, { first: s.firstName, full: `${s.firstName} ${s.lastName}` }]))
}

function RoutePage() {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const allowed = rtAccess('trips-today/overview', personas) !== 'none'
  useFramePage({ wide: true })
  useDockPlace({ shape: 'record', kind: 'Route', moreLook: 'record' })
  const phone = useIsPhone()
  const { routeId } = useParams({ strict: false }) as { routeId?: string }
  const [direction, setDirection] = useState<Direction>('morning')
  const route = useRoute(schoolId, routeId, { canRead: allowed })
  const riders = useRouteRiders(schoolId, routeId, { canRead: allowed })
  const buses = useBuses(schoolId, { canRead: allowed })
  const live = useLiveTrips(schoolId, { canRead: allowed })
  const names = useNames(schoolId, allowed)
  const put = usePutOnRoute(schoolId)
  const takeOff = useTakeOffRoute(schoolId)
  const [editing, setEditing] = useState(false)

  // The shell's trail names the route rather than "Details".
  const routeName = route.data?.name
  useEffect(() => {
    if (routeId && routeName) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: routeId, label: routeName } }))
  }, [routeId, routeName])

  if (!schoolId) return null
  if (!allowed || route.state === 'off' || route.state === 'refused') return <NoAccess page={t('route.page')} title={t('route.noAccess')} who={t('buses.noAccessWho')} />
  if (route.state === 'loading') return <LiveSkeleton />
  if (route.state === 'failed' || !route.data) return <ErrorState size="card" title={t('route.error')} onRetry={route.refetch} />

  const r = route.data
  const bus = buses.data?.items.find((b) => b.vehicleId === r.vehicleId)
  const name = bus ? `${bus.label} · ${r.name}` : r.name
  const all = riders.data?.items ?? []
  const known = riders.state === 'ready'
  const lines = routeStops(r.stops, all, direction)
  const morning = ridersThisWay(routeStops(r.stops, all, 'morning'))
  const afternoon = ridersThisWay(routeStops(r.stops, all, 'afternoon'))
  const driver = r.driverStaffId ?? bus?.driverStaffId
  const aide = r.aideStaffId ?? bus?.aideStaffId
  const free = bus ? bus.seats - Math.max(morning, afternoon) : undefined
  const way = direction === 'morning' ? 'to_school' : 'from_school'
  const trip = live.data?.items.find((x) => x.routeId === r.routeId && x.direction === way)
  const late = trip?.delay?.minutes ?? (trip?.lateMinutes && trip.lateMinutes > 0 ? trip.lateMinutes : 0)
  const away = all.flatMap((rider) => (rider.notRiding ?? []).filter((n) => n.direction === way).map((n) => ({ id: rider.studentId, by: n.by })))
  const nameOf = (id: string) => names.get(id)?.first ?? t('trips.aChild')
  const faces = (ids: string[]) => (
    <span className="flex gap-1">
      {ids.slice(0, FACES).map((id) => (
        <Avatar key={id} decorative name={names.get(id)?.full ?? ''} size="sm" />
      ))}
    </span>
  )
  const riderNames = (ids: string[]) => {
    const shown = ids.slice(0, NAMED).map(nameOf).join(', ')
    return ids.length > NAMED ? t('route.andMore', { names: shown, count: ids.length - NAMED }) : shown
  }

  const today = (trip || away.length > 0) && (
    <section className="mb-5">
      <h2 className={heading}>{t(direction === 'morning' ? 'route.thisMorning' : 'route.thisAfternoon')}</h2>
      <ul className={group} role="list">
        {trip && (
          <li className={line}>
            <Clock aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-text-secondary" />
            <span>
              <b className="block text-base">{late ? t('buses.late', { count: late }) : t('buses.onRoad', { time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(trip.startedAt)) })}</b>
              {trip.delay?.reason && <span className="block text-sm text-text-secondary">{trip.delay.reason}</span>}
            </span>
          </li>
        )}
        {away.length > 0 && (
          <li className={line}>
            {faces(away.map((a) => a.id))}
            <span className="min-w-0 flex-1" data-clarity-mask="true">
              <b className="block text-base">{t('route.notRiding', { count: away.length })}</b>
              <span className="block text-sm text-text-secondary">{away.map((a) => t('route.told', { child: nameOf(a.id), who: a.by.name })).join(' ')}</span>
            </span>
          </li>
        )}
      </ul>
    </section>
  )

  const crew = (bus || driver || aide) && (
    <section className="mb-5">
      <h2 className={heading}>{t('route.crew')}</h2>
      <ul className={group} role="list">
        {bus && (
          <li className={`${line} items-center`}>
            <BusFront aria-hidden="true" className="h-6 w-6 flex-none text-text-secondary" />
            <span className="min-w-0 flex-1">
              <span className="block text-base">
                <Plate>{bus.registrationNumber}</Plate> {[bus.busColour, t('buses.seats', { count: bus.seats })].filter(Boolean).join(' · ')}
              </span>
              {known && free !== undefined && (
                <span className="block text-sm text-text-secondary">
                  {t('route.seatsLine', { morning, afternoon })} · {free < 0 ? t('route.over', { count: -free }) : t('route.free', { count: free })}
                </span>
              )}
            </span>
          </li>
        )}
        {driver && <Crew staffId={driver} role="drives" />}
        {aide && <Crew staffId={aide} role="helps" />}
      </ul>
    </section>
  )

  // Putting children on a route is the office's, like adding one.
  const who = rtAccess('add-route/add', personas) === 'act' && known && r.stops.length > 0 && (
    <section className="mb-5">
      {editing ? (
        <>
          <h2 className={heading}>{t('addRoute.stepRiders')}</h2>
          <div className="rounded-xl bg-background-secondary p-4">
            <WhoRides
              schoolId={schoolId}
              routeId={r.routeId}
              stops={r.stops}
              riders={all.map((x) => ({ studentId: x.studentId, name: names.get(x.studentId)?.full ?? t('trips.aChild'), stopId: x.pickupStopId }))}
              onAdd={(x) => put.mutate({ studentId: x.studentId, routeId: r.routeId, pickupStopId: x.stopId })}
              onRemove={(x) => {
                put.reset()
                takeOff.mutate(x.studentId)
              }}
              busy={put.isPending || takeOff.isPending}
              failed={put.isError || takeOff.isError ? t(isCode(put.error, 'TRANSPORT_ROUTE_FULL') ? 'whoRides.full' : 'buses.saveFailed') : undefined}
            />
          </div>
          <button type="button" className="ef-btn plain touch mt-2" onClick={() => setEditing(false)}>
            {t('whoRides.done')}
          </button>
        </>
      ) : (
        <button type="button" className="ef-btn plain touch" onClick={() => setEditing(true)}>
          {t('addRoute.stepRiders')}
        </button>
      )}
    </section>
  )

  const stops = !r.stops.length ? (
    <EmptyState size="card" icon={<MapPin aria-hidden="true" />} title={t('route.empty')} description={t('route.emptyLine')} />
  ) : (
    <section className="mb-5">
      <h2 className={heading}>{t('route.inOrder')}</h2>
      <Segmented<Direction>
        aria-label={t('route.direction')}
        value={direction}
        onChange={setDirection}
        className="mb-3"
        // No count until the riders are read: a zero would claim an empty bus.
        options={[
          { value: 'morning', label: known ? t('route.morning', { count: morning }) : t('route.morningOnly') },
          { value: 'afternoon', label: known ? t('route.afternoon', { count: afternoon }) : t('route.afternoonOnly') },
        ]}
      />
      {riders.state === 'failed' && <ErrorState size="card" title={t('route.ridersError')} onRetry={riders.refetch} />}
      <ol className={group}>
        {lines.map(({ stop, due, riderIds }, i) => (
          <li key={stop.stopId} className={line}>
            <span className="w-16 flex-none text-sm tabular-nums">{due ? clock(due, true) : ''}</span>
            <span className="min-w-0 flex-1">
              <b className="block text-base">{stop.name}</b>
              {stop.landmark && <span className="block text-sm text-text-secondary">{stop.landmark}</span>}
              {riderIds.length > 0 && (
                <span className="mt-1 flex flex-wrap items-center gap-2 text-sm" data-clarity-mask="true">
                  {faces(riderIds)}
                  <span>{riderNames(riderIds)}</span>
                </span>
              )}
            </span>
            {known && (
              <span className="flex-none text-sm">
                {!riderIds.length && i === (direction === 'morning' ? lines.length - 1 : 0)
                  ? t(direction === 'morning' ? 'route.allOff' : 'route.allOn')
                  : t(direction === 'morning' ? 'route.getOn' : 'route.getOff', { count: riderIds.length })}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )

  return (
    <PhoneRoot title={name}>
    <div className="w-full">
      <header className="mb-4">
        {!phone && <h1 className="m-0">{name}</h1>}
        <p className="m-0 mt-1 text-phone-subhead leading-5.5 text-text-secondary">
          {[t('route.stops', { count: r.stops.length }), t('route.riders', { count: r.riderCount }), bus ? t('buses.seats', { count: bus.seats }) : t('route.noBus')].join(' · ')}
        </p>
      </header>
      {/* Phone: today, the stops, then who drives. Wider: the stops beside today and the crew. */}
      <div className="grid items-start gap-x-6 [grid-template-columns:3fr_2fr] phone:flex phone:flex-col phone:items-stretch">
        <div className="min-w-0 phone:order-2">
          {stops}
          {who}
        </div>
        <div className="min-w-0 phone:contents">
          <div className="phone:order-1">{today}</div>
          <div className="phone:order-3">{crew}</div>
        </div>
      </div>
    </div>
    </PhoneRoot>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function RouteRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <RoutePage />
  return status === 'loading' ? <LiveSkeleton /> : <GoHome />
}
