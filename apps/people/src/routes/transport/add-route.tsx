/**
 * Add a route (people/transport/add-route): a name, its stops with their times, and a bus.
 *
 * Differences from the drawing, until the server has the data: no map, no landmarks, no
 * suggested riders and no start date. Riders are added from a student's page.
 */
import { useState } from 'react'
import { Link, Navigate, useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useCreateRoute } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { LiveNotice, LiveSkeleton, NoAccess } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4'

interface Stop {
  key: number
  name: string
  pickup: string
  drop: string
}

const blank = (key: number): Stop => ({ key, name: '', pickup: '', drop: '' })

function AddRoutePage() {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const allowed = rtAccess('add-route/add', personas) === 'act'
  useFramePage()
  const navigate = useNavigate()
  const buses = useBuses(schoolId, { canRead: allowed })
  const create = useCreateRoute(schoolId)
  const [name, setName] = useState('')
  const [stops, setStops] = useState<Stop[]>([blank(1)])
  const [vehicleId, setVehicleId] = useState('')

  if (!schoolId) return null
  if (!allowed) return <NoAccess page={t('addRoute.title')} title={t('addRoute.noAccess')} who={t('addRoute.noAccessWho')} />

  const named = stops.filter((s) => s.name.trim())
  const ready = !!name.trim() && named.length > 0
  const change = (key: number, patch: Partial<Stop>) => setStops((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)))
  const save = async () => {
    try {
      const route = await create.mutateAsync({
        name: name.trim(),
        stops: named.map((s, i) => ({
          stopId: `stop-${i + 1}`,
          name: s.name.trim(),
          ...(s.pickup ? { pickupTime: s.pickup } : {}),
          ...(s.drop ? { dropTime: s.drop } : {}),
        })),
        ...(vehicleId ? { vehicleId } : {}),
      })
      void navigate({ to: '/transport/routes/$routeId' as never, params: { routeId: route.routeId } as never })
    } catch {
      /* the failed line below says so; what was typed stays */
    }
  }
  const field = (id: string, label: string, value: string, onChange: (v: string) => void, type = 'text') => (
    <Field label={label} controlId={id} optionalText={null}>
      <Input id={id} type={type} value={value} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
    </Field>
  )

  return (
    <form
      className="flex max-w-160 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) void save()
      }}
    >
      <header>
        <Link to={'/transport' as never} className="ef-btn plain touch -ms-3">
          {t('trips.title')}
        </Link>
        <h1 className="m-0">{t('addRoute.title')}</h1>
      </header>
      <div className={card}>{field('route-name', t('addRoute.name'), name, setName)}</div>
      {stops.map((s, i) => (
        <fieldset key={s.key} className={`${card} m-0 flex flex-col gap-3 border-0`}>
          <legend className="sr-only">{t('addRoute.stop', { number: i + 1 })}</legend>
          {field(`stop-${s.key}-name`, t('addRoute.stop', { number: i + 1 }), s.name, (v) => change(s.key, { name: v }))}
          <div className="flex flex-wrap gap-3">
            {field(`stop-${s.key}-pickup`, t('addRoute.pickup'), s.pickup, (v) => change(s.key, { pickup: v }), 'time')}
            {field(`stop-${s.key}-drop`, t('addRoute.drop'), s.drop, (v) => change(s.key, { drop: v }), 'time')}
          </div>
          {stops.length > 1 && (
            <button type="button" className="ef-btn plain touch self-start" onClick={() => setStops((all) => all.filter((x) => x.key !== s.key))}>
              {t('addRoute.remove', { number: i + 1 })}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="ef-btn plain touch self-start"
        disabled={stops.length >= 60}
        onClick={() => setStops((all) => [...all, blank(Math.max(...all.map((s) => s.key)) + 1)])}
      >
        {t('addRoute.another')}
      </button>
      <label className={`${card} flex items-center justify-between gap-3`}>
        {t('addRoute.bus')}
        <select className="touch" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
          <option value="">{t('addRoute.noBus')}</option>
          {(buses.data?.items ?? [])
            .filter((b) => b.isActive)
            .map((b) => (
              <option key={b.vehicleId} value={b.vehicleId}>
                {`${b.label} · ${t('buses.seats', { count: b.seats })}`}
              </option>
            ))}
        </select>
      </label>
      {create.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
      <button type="submit" className="ef-btn filled touch self-start" disabled={!ready || create.isPending}>
        {t('addRoute.save')}
      </button>
    </form>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function AddRouteRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <AddRoutePage />
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to={'/home' as never} replace />
}
