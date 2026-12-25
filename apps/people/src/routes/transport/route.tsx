/**
 * A route (people/transport/route-detail): who gets on where, in which order, morning and
 * afternoon.
 *
 * Differences from the drawing, until the server has the data: no landmark under a stop, no bus
 * aide or stand-ins, no faces (names), and no line about today's trip.
 */
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from '@tanstack/react-router'
import { MapPin } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useRoute, useRouteRiders, useStudentList } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { EmptyState, ErrorState, LiveSkeleton, NoAccess } from '@edforge/ui'
import { useStaffDetail } from '../../hooks/useStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { routeStops, ridersThisWay, type Direction } from '../../lib/care-transport/route'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4'
const quiet = 'text-[rgb(var(--text-secondary))]'

function Driver({ staffId }: { staffId: string }) {
  const { data } = useStaffDetail(staffId)
  return <span data-clarity-mask="true">{data ? `${data.firstName} ${data.lastSurname}` : ''}</span>
}

/** Names for the riders: the riders read carries ids only. */
function useNames(schoolId: string | null, canRead: boolean) {
  const list = useStudentList(schoolId, { limit: 200 }, { canRead, role: 'Staff' })
  const { hasMore, loadingMore, loadMore } = list
  useEffect(() => {
    if (hasMore && !loadingMore) loadMore()
  }, [hasMore, loadingMore, loadMore])
  return new Map(list.rows.map((s) => [s.studentId, `${s.firstName} ${s.lastName}`]))
}

function clock(time: string) {
  const [h, m] = time.split(':').map(Number)
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m))
}

function RoutePage() {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const allowed = rtAccess('trips-today/overview', personas) !== 'none'
  useFramePage()
  const { routeId } = useParams({ strict: false }) as { routeId?: string }
  const [direction, setDirection] = useState<Direction>('morning')
  const route = useRoute(schoolId, routeId, { canRead: allowed })
  const riders = useRouteRiders(schoolId, routeId, { canRead: allowed })
  const buses = useBuses(schoolId, { canRead: allowed })
  const names = useNames(schoolId, allowed)

  if (!schoolId) return null
  if (!allowed || route.state === 'off' || route.state === 'refused') return <NoAccess page={t('route.page')} title={t('route.noAccess')} who={t('buses.noAccessWho')} />
  if (route.state === 'loading') return <LiveSkeleton />
  if (route.state === 'failed' || !route.data) return <ErrorState size="card" title={t('route.error')} onRetry={route.refetch} />

  const r = route.data
  const bus = buses.data?.items.find((b) => b.vehicleId === r.vehicleId)
  const all = riders.data?.items ?? []
  const lines = routeStops(r.stops, all, direction)
  const driver = r.driverStaffId ?? bus?.driverStaffId
  const free = bus ? bus.seats - ridersThisWay(lines) : undefined
  const tab = (d: Direction) => (
    <button type="button" role="radio" aria-checked={direction === d} className={`ef-btn touch ${direction === d ? 'filled' : 'plain'}`} onClick={() => setDirection(d)}>
      {/* No count until the riders are read: a zero would claim an empty bus. */}
      {riders.state === 'ready' ? t(`route.${d}`, { count: ridersThisWay(routeStops(r.stops, all, d)) }) : t(`route.${d}Only`)}
    </button>
  )

  return (
    <div className="max-w-160">
      <header className="mb-4">
        <Link to={'/transport' as never} className="ef-btn plain touch -ms-3">
          {t('trips.title')}
        </Link>
        <h1 className="m-0">{bus ? `${bus.label} · ${r.name}` : r.name}</h1>
        <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>
          {[t('route.stops', { count: r.stops.length }), bus ? t('buses.seats', { count: bus.seats }) : t('route.noBus')].join(' · ')}
        </p>
        {free !== undefined && riders.state === 'ready' && (
          <p className={`m-0 text-sm ${quiet}`}>{free < 0 ? t('route.over', { count: -free }) : t('route.free', { count: free })}</p>
        )}
        {driver && (
          <p className={`m-0 text-sm ${quiet}`}>
            <Driver staffId={driver} /> · {t('buses.driver')}
          </p>
        )}
      </header>
      {!r.stops.length ? (
        <EmptyState size="card" icon={<MapPin aria-hidden="true" />} title={t('route.empty')} description={t('route.emptyLine')} />
      ) : (
        <section>
          <div role="radiogroup" aria-label={t('route.direction')} className="mb-3 flex gap-2">
            {tab('morning')}
            {tab('afternoon')}
          </div>
          {riders.state === 'failed' && <ErrorState size="card" title={t('route.ridersError')} onRetry={riders.refetch} />}
          <ol className={`${card} m-0 list-none`}>
            {lines.map((line) => (
              <li key={line.stop.stopId} className="flex gap-3 py-3">
                <span className="w-18 flex-none text-sm tabular-nums">{line.due ? clock(line.due) : ''}</span>
                <span className="min-w-0 flex-1">
                  <b className="block text-base">{line.stop.name}</b>
                  {riders.state === 'ready' && (
                    <span className={`block text-sm ${quiet}`}>{t(direction === 'morning' ? 'route.getOn' : 'route.getOff', { count: line.riderIds.length })}</span>
                  )}
                  {line.riderIds.length > 0 && (
                    <span className="block text-sm" data-clarity-mask="true">
                      {line.riderIds.map((id) => names.get(id) ?? t('trips.aChild')).join(', ')}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function RouteRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <RoutePage />
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to={'/home' as never} replace />
}
