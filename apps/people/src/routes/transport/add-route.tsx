/**
 * Add a route (people/transport/add-route), a guided task: the name, the stops
 * with their landmarks and morning times, the afternoon order, the bus and crew.
 *
 * Differences from the drawing, until the server has the data: no map; no start
 * date, so the button names the route alone; times are typed, not guessed; and
 * riders are picked by name, since nothing suggests them from admission. Stops
 * move with arrows, not by dragging. As drawn, each step opens once the one
 * before it has an answer.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, MapPin, Trash2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useCreateRoute, usePutOnRoute } from '@edforge/api-client/hooks'
import { useDockPlace } from '@edforge/config/dock-place'
import { LiveSkeleton, NativeSelect, showHigToast, NoAccess, PageHead, Segmented, TaskCommit, TaskHint, TaskLayout, TaskPage, TaskStep, useBreakpoint, useConfirm, useIsPhone, useMediaQuery, useTaskFrame } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { clock } from './parts'
import { GoHome } from '../../components/care-transport/GoHome'
import { WhoRides, type PickedRider } from '../../components/care-transport/WhoRides'

interface Stop {
  key: number
  name: string
  landmark: string
  pickup: string
  drop: string
}

const blank = (key: number): Stop => ({ key, name: '', landmark: '', pickup: '', drop: '' })
type Order = 'reverse' | 'own'

function AddRoutePage() {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const personas = usePersonas()
  const allowed = rtAccess('add-route/add', personas) === 'act'
  const phone = useIsPhone()
  const desktop = useMediaQuery('(hover: hover) and (pointer: fine)') && !phone
  const wide = useBreakpoint() === 'desktop' && desktop
  useTaskFrame({ title: t('addRoute.title') })
  useDockPlace({ shape: 'task', kind: 'Route' })
  const navigate = useNavigate()
  const { confirm, sheet } = useConfirm()
  const { isOn } = useFeatureSwitches()
  const aides = isOn('acadBusAides')
  const buses = useBuses(schoolId, { canRead: allowed })
  const staff = useAllStaff(schoolId, { canRead: allowed })
  const create = useCreateRoute(schoolId)
  const put = usePutOnRoute(schoolId)
  const [riders, setRiders] = useState<(Omit<PickedRider, 'stopId'> & { stopKey: number })[]>([])
  const [name, setName] = useState('')
  const [stops, setStops] = useState<Stop[]>([blank(1)])
  const [order, setOrder] = useState<Order>('reverse')
  const [vehicleId, setVehicleId] = useState('')
  const [driverStaffId, setDriver] = useState('')
  const [aideStaffId, setAide] = useState('')
  // The drawn trail (Transport › Add a route): the frame cannot name it from the path.
  const title = t('addRoute.title')
  const parent = t('addRoute.parent')
  useEffect(() => {
    const send = (items: { label: string; path?: string }[]) => window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: '/transport/routes/new', items } }))
    send([{ label: parent, path: '/people/transport' }, { label: title }])
    return () => void send([])
  }, [parent, title])

  if (!schoolId) return null
  if (!allowed) return <NoAccess page={t('addRoute.title')} title={t('addRoute.noAccess')} who={t('addRoute.noAccessWho')} />

  const named = stops.filter((s) => s.name.trim())
  const ready = !!name.trim() && named.length > 0
  const dirty = !!name.trim() || named.length > 0
  const change = (key: number, patch: Partial<Stop>) => setStops((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)))
  const move = (from: number, by: -1 | 1) =>
    setStops((all) => {
      const next = [...all]
      const [stop] = next.splice(from, 1)
      next.splice(from + by, 0, stop)
      return next
    })
  const leave = () => void navigate({ to: '/transport' as never })
  const cancel = async () => {
    if (!dirty || (await confirm({ tier: 2, title: t('addRoute.discard'), confirmLabel: t('addRoute.discardYes'), cancelLabel: t('buses.keep') }))) leave()
  }
  const save = async () => {
    try {
      const route = await create.mutateAsync({
        name: name.trim(),
        stops: named.map((s, i) => ({
          stopId: `stop-${i + 1}`,
          name: s.name.trim(),
          ...(s.landmark.trim() ? { landmark: s.landmark.trim() } : {}),
          ...(s.pickup ? { pickupTime: s.pickup } : {}),
          // With no drop times the server's order for the afternoon is the morning's, reversed.
          ...(order === 'own' && s.drop ? { dropTime: s.drop } : {}),
        })),
        ...(vehicleId ? { vehicleId } : {}),
        ...(driverStaffId ? { driverStaffId } : {}),
        ...(aides && aideStaffId ? { aideStaffId } : {}),
      })
      // The route is saved by now: a rider the server refuses is named, and added again from the route.
      const left: string[] = []
      for (const r of riders) {
        const at = named.findIndex((s) => s.key === r.stopKey)
        if (at < 0) continue
        try {
          await put.mutateAsync({ studentId: r.studentId, routeId: route.routeId, pickupStopId: `stop-${at + 1}` })
        } catch {
          left.push(r.name)
        }
      }
      if (left.length) showHigToast({ message: t('whoRides.notAdded', { names: left.join(', ') }) })
      void navigate({ to: '/transport/routes/$routeId' as never, params: { routeId: route.routeId } as never })
    } catch {
      /* the failed line beside the button says so; what was typed stays */
    }
  }
  const field = (id: string, label: string, value: string, onChange: (v: string) => void, type = 'text') => (
    <Field label={label} controlId={id} optionalText={null}>
      <Input id={id} type={type} value={value} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
  const people = [{ value: '', label: t('addRoute.noBus') }, ...staff.rows.map((s) => ({ value: s.staffId, label: `${s.firstName} ${s.lastSurname}` }))]
  const bus = buses.data?.items.find((b) => b.vehicleId === vehicleId)
  const summary = [name.trim(), t('route.stops', { count: named.length }), bus?.label].filter(Boolean).join(' · ')
  const afternoon = [...named].reverse()

  return (
    <TaskPage>
      {desktop && <PageHead title={title} sub={t('addRoute.sub')} />}
      <TaskLayout>
        <TaskStep id="route-name-step" n={1} done={!!name.trim()} title={t('addRoute.stepName')}>
          <Field label={t('addRoute.name')} controlId="route-name" optionalText={null}>
            <Input id="route-name" value={name} placeholder={t('addRoute.nameHint')} autoComplete="off" onChange={(e) => setName(e.target.value)} />
          </Field>
        </TaskStep>
        <TaskStep id="route-stops-step" n={2} done={named.length > 0} title={t('addRoute.stepStops')}>
          {name.trim() ? (
            <>
              <ol className="m-0 flex list-none flex-col p-0">
                {stops.map((s, i) => (
                  <li key={s.key} className="border-0 border-t-[0.5px] border-solid border-separator py-3 first:border-t-0 first:pt-0">
                    <div className="flex flex-col gap-2">
                      {field(`stop-${s.key}-name`, t('addRoute.stop', { number: i + 1 }), s.name, (v) => change(s.key, { name: v }))}
                      <div className="flex flex-wrap gap-3">
                        <div className="min-w-48 flex-1">{field(`stop-${s.key}-landmark`, t('addRoute.landmark'), s.landmark, (v) => change(s.key, { landmark: v }))}</div>
                        {field(`stop-${s.key}-pickup`, t('addRoute.pickup'), s.pickup, (v) => change(s.key, { pickup: v }), 'time')}
                      </div>
                    </div>
                    {stops.length > 1 && (
                      <div className="mt-1 flex gap-1">
                        <button type="button" className="ef-btn plain touch" disabled={i === 0} aria-label={t('addRoute.earlier', { number: i + 1 })} onClick={() => move(i, -1)}>
                          <ArrowUp aria-hidden="true" />
                        </button>
                        <button type="button" className="ef-btn plain touch" disabled={i === stops.length - 1} aria-label={t('addRoute.later', { number: i + 1 })} onClick={() => move(i, 1)}>
                          <ArrowDown aria-hidden="true" />
                        </button>
                        <button type="button" className="ef-btn plain touch" aria-label={t('addRoute.remove', { number: i + 1 })} onClick={() => setStops((all) => all.filter((x) => x.key !== s.key))}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="ef-btn plain touch"
                disabled={stops.length >= 60}
                onClick={() => setStops((all) => [...all, blank(Math.max(...all.map((s) => s.key)) + 1)])}
              >
                <MapPin aria-hidden="true" />
                {t('addRoute.another')}
              </button>
              <TaskHint>{t('addRoute.landmarkHint')}</TaskHint>
            </>
          ) : (
            <TaskHint>{t('addRoute.afterName')}</TaskHint>
          )}
        </TaskStep>
        <TaskStep id="route-order-step" n={3} done={named.length > 0} title={t('addRoute.stepOrder')}>
          {named.length > 0 ? (
            <>
              <Segmented<Order>
                aria-label={t('addRoute.stepOrder')}
                value={order}
                onChange={setOrder}
                options={[
                  { value: 'reverse', label: t('addRoute.reverse') },
                  { value: 'own', label: t('addRoute.own') },
                ]}
              />
              {order === 'own' ? (
                <div className="mt-3 flex flex-col gap-2">
                  {named.map((s) => (
                    <div key={s.key}>{field(`stop-${s.key}-drop`, t('addRoute.dropAt', { stop: s.name.trim() }), s.drop, (v) => change(s.key, { drop: v }), 'time')}</div>
                  ))}
                    </div>
              ) : (
                <p className="m-0 mt-2 text-sm text-text-secondary">
                  {afternoon.map((s) => (s.pickup ? `${s.name.trim()} (${clock(s.pickup)})` : s.name.trim())).join(' → ')}
                </p>
              )}
            </>
          ) : (
            <TaskHint>{t('addRoute.afterStops')}</TaskHint>
          )}
        </TaskStep>
        <TaskStep id="route-bus-step" n={4} done={!!vehicleId} title={t('addRoute.stepBus')}>
          {named.length > 0 ? (
            <>
              <div className="flex flex-col gap-3">
                <NativeSelect
                  label={t('addRoute.bus')}
                  optionalText={null}
                  options={[{ value: '', label: t('addRoute.noBus') }, ...(buses.data?.items ?? []).filter((b) => b.isActive).map((b) => ({ value: b.vehicleId, label: `${b.label} · ${t('buses.seats', { count: b.seats })}` }))]}
                  value={vehicleId}
                  onChange={(v) => setVehicleId(v ?? '')}
                />
                <NativeSelect label={t('buses.driver')} optionalText={null} options={people} value={driverStaffId} onChange={(v) => setDriver(v ?? '')} />
                {aides && <NativeSelect label={t('buses.aide')} optionalText={null} options={people} value={aideStaffId} onChange={(v) => setAide(v ?? '')} />}
              </div>
            </>
          ) : (
            <TaskHint>{t('addRoute.afterStops')}</TaskHint>
          )}
        </TaskStep>
        <TaskStep id="route-riders-step" n={5} done={riders.length > 0} title={t('addRoute.stepRiders')}>
          <WhoRides
            schoolId={schoolId}
            stops={named.map((s) => ({ stopId: String(s.key), name: s.name.trim() }))}
            riders={riders.filter((r) => named.some((s) => s.key === r.stopKey)).map((r) => ({ studentId: r.studentId, name: r.name, stopId: String(r.stopKey) }))}
            onAdd={(r) => setRiders((all) => [...all, { studentId: r.studentId, name: r.name, stopKey: Number(r.stopId) }])}
            onRemove={(r) => setRiders((all) => all.filter((x) => x.studentId !== r.studentId))}
          />
        </TaskStep>
      </TaskLayout>
      <TaskCommit
        outcome={ready ? summary : undefined}
        blocked={ready ? undefined : t(name.trim() ? 'addRoute.needStop' : 'addRoute.needName')}
        wayOut={{ label: t('buses.cancel'), onPress: () => void cancel() }}
        // The wide foot draws no way out of its own; the drawing has Cancel beside the button.
        quiet={wide ? { label: t('buses.cancel'), onPress: () => void cancel() } : undefined}
        commit={{ label: name.trim() ? t('addRoute.addNamed', { name: name.trim() }) : t('addRoute.save'), onPress: () => void save(), enabled: ready }}
        busy={create.isPending || put.isPending ? t('addRoute.saving') : undefined}
        failed={create.isError ? t('buses.saveFailed') : undefined}
      />
      {sheet}
    </TaskPage>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function AddRouteRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <AddRoutePage />
  return status === 'loading' ? <LiveSkeleton /> : <GoHome />
}
