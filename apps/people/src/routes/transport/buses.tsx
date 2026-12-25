/**
 * Buses (people/transport/vehicles) and one bus read like a contact card (people/transport/bus),
 * both at `/people/transport/buses`; `?bus=` opens the card.
 *
 * Differences from the drawing, until the server has the data: no papers and so no renewals, and
 * no bus aide.
 */
import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { Bus, ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useCreateBus, useLiveTrips, useRoutes, useUpdateBus } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { EmptyState, ErrorState, LiveNotice, LiveSkeleton, NoAccess } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { TransportRouteResponseDto, TransportVehicleResponseDto, TripViewDto } from '@aibrains/shared-types'
import { useStaffDetail } from '../../hooks/useStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4'
const quiet = 'text-[rgb(var(--text-secondary))]'
const row = 'flex w-full items-center gap-3 py-3 text-start'

function DriverName({ staffId }: { staffId: string }) {
  const { data } = useStaffDetail(staffId)
  return <span data-clarity-mask="true">{data ? `${data.firstName} ${data.lastSurname}` : ''}</span>
}

interface CardProps {
  schoolId: string
  bus: TransportVehicleResponseDto
  route: TransportRouteResponseDto | undefined
  trip: TripViewDto | undefined
  /** The live read answered: without it, a bus with no trip is not known to be in. */
  liveKnown: boolean
  manage: boolean
  back: () => void
}

function BusCard({ schoolId, bus, route, trip, liveKnown, manage, back }: CardProps) {
  const { t } = useTranslation('people')
  const update = useUpdateBus(schoolId, bus.vehicleId)
  const [asking, setAsking] = useState(false)
  const driver = route?.driverStaffId ?? bus.driverStaffId
  const retire = async () => {
    try {
      await update.mutateAsync({ isActive: false, version: bus.version })
      back()
    } catch {
      setAsking(false)
    }
  }
  const group = (title: string, lines: React.ReactNode[]) => (
    <section className="mb-5">
      <h2 className="m-0 mb-2 text-base font-semibold">{title}</h2>
      <ul className={`${card} m-0 list-none`} role="list">
        {lines.map((line, i) => (
          <li key={i} className={row}>
            {line}
          </li>
        ))}
      </ul>
    </section>
  )
  return (
    <div className="max-w-160">
      <header className="mb-4">
        <button type="button" className="ef-btn plain touch -ms-3" onClick={back}>
          {t('buses.title')}
        </button>
        <h1 className="m-0">{bus.label}</h1>
        <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{bus.registrationNumber}
          {route && (
            <>
              {' · '}
              <Link to={'/transport/routes/$routeId' as never} params={{ routeId: route.routeId } as never} className="underline">
                {route.name}
              </Link>
            </>
          )}
        </p>
      </header>
      {group(t('buses.today'), [trip ? t(trip.direction === 'to_school' ? 'buses.morningOn' : 'buses.afternoonOn') : liveKnown ? t('buses.notOut') : t('buses.liveUnknown')])}
      {group(t('buses.crew'), [
        driver ? (
          <>
            <span className="flex-1">
              <DriverName staffId={driver} />
            </span>
            <span className={`text-sm ${quiet}`}>{t('buses.driver')}</span>
          </>
        ) : (
          t('buses.noDriver')
        ),
      ])}
      {group(t('buses.theBus'), [t('buses.seats', { count: bus.seats })])}
      {update.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
      {manage && (
        <div className="flex flex-wrap gap-2">
          {asking ? (
            <>
              <p className="m-0 w-full text-sm">{t('buses.retireAsk', { bus: bus.label })}</p>
              <button type="button" className="ef-btn plain touch" disabled={update.isPending} onClick={() => void retire()}>
                {t('buses.retireYes', { bus: bus.label })}
              </button>
              <button type="button" className="ef-btn plain touch" onClick={() => setAsking(false)}>
                {t('buses.keep')}
              </button>
            </>
          ) : (
            <button type="button" className="ef-btn plain touch" onClick={() => setAsking(true)}>
              {t('buses.retire')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function AddBus({ schoolId, done }: { schoolId: string; done: () => void }) {
  const { t } = useTranslation('people')
  const create = useCreateBus(schoolId)
  const [form, setForm] = useState({ label: '', registrationNumber: '', seats: '' })
  const seats = Number(form.seats)
  const ready = !!form.label.trim() && form.registrationNumber.trim().length >= 2 && Number.isInteger(seats) && seats >= 1 && seats <= 120
  const field = (key: keyof typeof form, label: string, mode?: 'numeric') => (
    <Field label={label} controlId={`bus-${key}`} optionalText={null}>
      <Input id={`bus-${key}`} value={form[key]} inputMode={mode} autoComplete="off" onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  )
  const save = async () => {
    try {
      await create.mutateAsync({ label: form.label.trim(), registrationNumber: form.registrationNumber.trim(), seats })
      done()
    } catch {
      /* the failed line below says so; what was typed stays */
    }
  }
  return (
    <form
      className={`${card} mb-4 flex flex-col gap-3 py-4`}
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) void save()
      }}
    >
      {field('label', t('buses.name'))}
      {field('registrationNumber', t('buses.plate'))}
      {field('seats', t('buses.seatCount'), 'numeric')}
      {create.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
      <div className="flex gap-2">
        <button type="submit" className="ef-btn filled touch" disabled={!ready || create.isPending}>
          {t('buses.save')}
        </button>
        <button type="button" className="ef-btn plain touch" onClick={done}>
          {t('buses.cancel')}
        </button>
      </div>
    </form>
  )
}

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
  const [adding, setAdding] = useState(false)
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
  const routeOf = (b: TransportVehicleResponseDto) => routes.data?.items.find((r) => r.isActive && r.vehicleId === b.vehicleId)
  const chosen = items.find((b) => b.vehicleId === busId)
  if (chosen) {
    const route = routeOf(chosen)
    return <BusCard schoolId={schoolId} bus={chosen} route={route} trip={live.data?.items.find((x) => x.routeId === route?.routeId)} liveKnown={live.state === 'ready'} manage={manage} back={() => open()} />
  }

  return (
    <div className="max-w-160">
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <Link to={'/transport' as never} className="ef-btn plain touch -ms-3">
            {t('trips.title')}
          </Link>
          {title}
          {items.length > 0 && <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{t('buses.sub', { count: items.length })}</p>}
        </div>
        {manage && !adding && items.length > 0 && (
          <button type="button" className="ef-btn plain touch" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            {t('buses.add')}
          </button>
        )}
      </header>
      {adding && <AddBus schoolId={schoolId} done={() => setAdding(false)} />}
      {!items.length && !adding && (
        <EmptyState
          size="card"
          icon={<Bus aria-hidden="true" />}
          title={t('buses.empty')}
          description={t(manage ? 'buses.emptyLine' : 'buses.emptyRead')}
          action={
            manage ? (
              <button type="button" className="ef-btn filled touch" onClick={() => setAdding(true)}>
                {t('buses.add')}
              </button>
            ) : undefined
          }
        />
      )}
      {items.length > 0 && (
        <ul className={`${card} m-0 list-none`} role="list">
          {items.map((b) => (
            <li key={b.vehicleId}>
              <button type="button" className={`${row} touch border-0 bg-transparent`} onClick={() => open(b.vehicleId)}>
                <span className="min-w-0 flex-1">
                  <b className="block text-base">
                    {b.label} <span className={`font-normal ${quiet}`}>{b.registrationNumber}</span>
                  </b>
                  <span className={`block text-sm ${quiet}`}>{[t('buses.seats', { count: b.seats }), routeOf(b)?.name ?? t('buses.noRoute')].join(' · ')}</span>
                </span>
                <ChevronRight aria-hidden="true" className={`h-4 w-4 flex-none ${quiet}`} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function BusesRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <BusesPage />
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to={'/home' as never} replace />
}
