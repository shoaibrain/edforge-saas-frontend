/**
 * Buses (people/transport/vehicles) and one bus (people/transport/bus), both at
 * `/people/transport/buses`; `?bus=` opens the bus.
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useLiveTrips, useRoutes } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { ErrorState, LiveSkeleton, NoAccess } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import Vehicles from './vehicles'
import BusCard from './bus'
import { GoHome } from '../../components/care-transport/GoHome'

function BusesPage() {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const access = rtAccess('buses/vehicles', personas)
  const allowed = access !== 'none'
  const manage = access === 'act'
  useFramePage()
  const navigate = useNavigate()
  const { bus: busId } = useSearch({ strict: false }) as { bus?: string }
  const buses = useBuses(schoolId, { canRead: allowed })
  const routes = useRoutes(schoolId, { canRead: allowed })
  const live = useLiveTrips(schoolId, { canRead: allowed })

  const open = (vehicleId?: string) => void navigate({ to: '/transport/buses' as never, search: (vehicleId ? { bus: vehicleId } : {}) as never })
  const title = <h1 className="m-0">{t('buses.title')}</h1>
  if (!schoolId) return null
  if (!allowed || buses.state === 'off' || buses.state === 'refused') return <NoAccess page={t('buses.title')} title={t('buses.noAccess')} who={t('buses.noAccessWho')} />
  if (buses.state === 'loading') {
    return (
      <div aria-busy="true">
        {title}
        <LiveSkeleton />
      </div>
    )
  }
  if (buses.state === 'failed') {
    return (
      <div>
        {title}
        <ErrorState size="card" title={t('buses.error')} onRetry={buses.refetch} />
      </div>
    )
  }

  const items = (buses.data?.items ?? []).filter((b) => b.isActive)
  const chosen = items.find((b) => b.vehicleId === busId)
  if (chosen) {
    const route = routes.data?.items.find((r) => r.isActive && r.vehicleId === chosen.vehicleId)
    return <BusCard key={chosen.vehicleId} schoolId={schoolId} bus={chosen} route={route} trip={live.data?.items.find((x) => x.routeId === route?.routeId)} liveKnown={live.state === 'ready'} manage={manage} back={() => open()} />
  }
  return <Vehicles schoolId={schoolId} buses={items} routes={routes.data?.items ?? []} manage={manage} />
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function BusesRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <BusesPage />
  return status === 'loading' ? <LiveSkeleton /> : <GoHome />
}
