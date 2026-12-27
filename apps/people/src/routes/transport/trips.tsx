/**
 * Trips today for the transport office (people/transport/transport-overview): each route's trip
 * in one row, what needs a person now, and what changes this afternoon.
 *
 * Differences from the drawing, until the server has the data: no count of children not at their
 * stop, no crew who are off today, no Missing ladder, no map and no call button. A child never
 * marked off takes a "Needs you now" row (errata E-31).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Bus, ChevronRight, Clock, FileText, Plus, Route as RouteIcon, TriangleAlert } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useLiveTrips, useRouteRiders, useRoutes, useStudentRecord } from '@edforge/api-client/hooks'
import { useDockOwnsSearch, useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { EmptyState, ErrorState, LiveSection, LiveSkeleton, LiveTrack, NoAccess, useIsPhone } from '@edforge/ui'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { schoolDay } from '../../lib/care-transport/helper-model'
import { tripRows, type TripCheck, type TripRow } from '../../lib/care-transport/trips-model'
import { duePaper } from '../../lib/care-transport/papers'
import BusPapers, { type PapersRead } from './BusPapers'
import { clock as timetable, usePaperWords } from './parts'
import { GoHome } from '../../components/care-transport/GoHome'
import { PhoneRoot } from '../../components/care-transport/PhoneRoot'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4'
const quiet = 'text-[rgb(var(--text-secondary))]'

function useChildName(schoolId: string, studentId: string) {
  const { t } = useTranslation('people')
  const read = useStudentRecord(schoolId, studentId, { role: 'Staff' })
  return read.data ? `${read.data.firstName} ${read.data.lastName}` : t('trips.aChild')
}

function ChildName({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  return <li data-clarity-mask="true">{useChildName(schoolId, studentId)}</li>
}

function MarkedRow({ schoolId, bus, check, ended }: { schoolId: string; bus: string; check: TripCheck; ended: string }) {
  const { t } = useTranslation('people')
  const [open, setOpen] = useState(false)
  const name = useChildName(schoolId, check.leftOnBoard[0]!)
  const more = check.leftOnBoard.length - 1
  const title = more ? t('trips.markedMore', { name, count: more, bus }) : t('trips.marked', { name, bus })
  return (
    <li className="flex items-start gap-3 py-3">
      <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--state-danger-fg))]" />
      <span className="min-w-0">
        {more ? (
          <button type="button" className="ef-btn plain touch -ms-3 h-auto text-left" aria-expanded={open} onClick={() => setOpen(!open)} data-clarity-mask="true">
            <b className="text-base">{title}</b>
          </button>
        ) : (
          <b className="block text-base" data-clarity-mask="true">{title}</b>
        )}
        <span className={`block text-sm ${quiet}`}>{ended}</span>
        {open && (
          <ul className="m-0 mt-2 list-none p-0 text-sm">
            {check.leftOnBoard.map((id) => (
              <ChildName key={id} schoolId={schoolId} studentId={id} />
            ))}
          </ul>
        )}
      </span>
    </li>
  )
}

interface Changes {
  state: string
  notRiding: number
  collected: number
}

/** Reads one route's riders and hands up what the families changed for this afternoon. */
function AfternoonChanges({ schoolId, routeId, today, onRead }: { schoolId: string; routeId: string; today: string; onRead: (id: string, changes: Changes) => void }) {
  const { data, state } = useRouteRiders(schoolId, routeId)
  useEffect(() => {
    onRead(routeId, {
      state,
      notRiding: data?.items.filter((r) => r.notRiding?.some((n) => n.date === today && n.direction === 'from_school')).length ?? 0,
      collected: data?.items.filter((r) => r.otherCollector?.some((o) => o.date === today)).length ?? 0,
    })
  }, [routeId, data, state, today, onRead])
  return null
}

const row = 'flex gap-3 border-0 border-t-[0.5px] border-solid border-separator py-3 first:border-t-0'
const heading = 'm-0 mb-2 text-base font-semibold'

function TripsPage() {
  const { t, i18n } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const client = useQueryClient()
  const personas = usePersonas()
  const allowed = rtAccess('trips-today/overview', personas) !== 'none'
  useFramePage({ wide: true })
  const phone = useIsPhone()
  const navigate = useNavigate()
  const inDock = useDockOwnsSearch()
  const office = rtAccess('add-route/add', personas) === 'act'
  const addRoute = () => void navigate({ to: '/transport/routes/new' as never })
  const routes = useRoutes(schoolId, { canRead: allowed })
  // A phone's dock offers Add only before the first route; after that it holds the places.
  const offer = office && !(phone && routes.data?.items.some((r) => r.isActive))
  useDockPlace({ shape: 'list', kind: 'Route', jobs: offer ? { 'Add a route': { onPress: addRoute, label: t('addRoute.title'), icon: Plus } } : {} })
  const buses = useBuses(schoolId, { canRead: allowed })
  const live = useLiveTrips(schoolId, { canRead: allowed })
  const staff = useAllStaff(schoolId, { canRead: allowed })
  const words = usePaperWords()
  const date = useSchoolDate()
  const day = useSchoolToday()
  const [papers, setPapers] = useState<Record<string, PapersRead>>({})
  const onPapers = useCallback((id: string, read: PapersRead) => setPapers((all) => ({ ...all, [id]: read })), [])
  const [changes, setChanges] = useState<Record<string, Changes>>({})
  const onChanges = useCallback((id: string, next: Changes) => setChanges((all) => (all[id]?.state === next.state && all[id]?.notRiding === next.notRiding && all[id]?.collected === next.collected ? all : { ...all, [id]: next })), [])

  const timeZone = useSchoolSettings()?.timezone || undefined
  const clock = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }), [i18n.language, timeZone])
  const at = (iso: string) => clock.format(new Date(iso))
  const today = schoolDay(new Date(), timeZone)

  // A server without the handover switch has no checks to report: the page simply leaves them out.
  const checks = useQuery({
    queryKey: ['transport-live', schoolId, 'checks', today],
    queryFn: () => apiGet<{ items: TripCheck[] }>('/academics/transport/trip-checks', { schoolId, date: today }, { meta: { roleContext: 'Staff' as const, gracefulDegradation: true } }),
    enabled: !!schoolId && allowed,
    retry: false,
  })

  useEffect(() => {
    const timer = window.setInterval(() => void client.invalidateQueries({ queryKey: ['transport-live'] }), 30_000)
    return () => window.clearInterval(timer)
  }, [client])

  const rows = tripRows(routes.data?.items ?? [], buses.data?.items ?? [], live.data?.items ?? [], checks.data?.items ?? [])
  const marked = rows.flatMap((r) => r.marked.map((check) => ({ bus: r.bus, check })))
  const onBoard = marked.reduce((n, m) => n + m.check.leftOnBoard.length, 0)
  const running = rows.filter((r) => r.trip)
  const asked = running.filter((r) => r.trip?.help)
  const lateOf = (r: TripRow) => Math.max(0, r.trip?.delay?.minutes ?? r.trip?.lateMinutes ?? 0)
  const late = running.filter((r) => lateOf(r) > 0)
  const routeList = (routes.data?.items ?? []).filter((r) => r.isActive)
  const vehicles = (buses.data?.items ?? []).filter((b) => b.isActive)
  const due = office
    ? vehicles.flatMap((bus) => {
        const line = duePaper(papers[bus.vehicleId]?.lines ?? [])
        return line?.doc?.expiresOn ? [{ bus, line }] : []
      })
    : []

  const { isOn } = useFeatureSwitches()
  const gate = office && isOn('acadTransportGateBoarding')
  const afternoon = running.some((r) => r.trip?.direction === 'from_school')
  const starts = routeList.flatMap((r) => r.stops.map((s) => s.dropTime)).filter(Boolean).sort()[0]
  const changed = Object.values(changes).reduce((all, c) => ({ notRiding: all.notRiding + c.notRiding, collected: all.collected + c.collected }), { notRiding: 0, collected: 0 })
  const changesRead = routeList.map((r) => changes[r.routeId]?.state)
  const changesLine = changesRead.includes('failed')
    ? t('trips.changesUnknown')
    : changesRead.every((s) => s === 'ready')
      ? [changed.notRiding ? t('trips.notRidingCount', { count: changed.notRiding }) : '', changed.collected ? t('trips.collectedCount', { count: changed.collected }) : ''].filter(Boolean).join(' · ') || t('trips.noChanges')
      : t('trips.changesChecking')
  const unread = office ? vehicles.filter((b) => papers[b.vehicleId]?.state === 'failed') : []
  // Nothing is said about who is out until the live trips have answered.
  const liveKnown = live.state === 'ready'
  const liveFailed = live.state === 'failed'
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(new Date()))
  const title = t(hour < 12 ? 'trips.titleMorning' : 'trips.titleAfternoon')

  const toBuses = () => void navigate({ to: '/transport/buses' as never })
  const head = (sub?: string) => (
    <header className="mb-4 flex flex-wrap items-start gap-3 phone:flex-col phone:gap-1">
      <div className="min-w-0 flex-1">
        {!phone && <h1 className="m-0">{title}</h1>}
        {sub && <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{sub}</p>}
      </div>
      {allowed && (
        <button type="button" className="ef-btn plain touch" onClick={toBuses}>
          <RouteIcon aria-hidden="true" />
          {t('trips.routesAndBuses')}
        </button>
      )}
      {office && !inDock && (
        <button type="button" className="ef-btn plain touch" onClick={addRoute}>
          <Plus aria-hidden="true" />
          {t('addRoute.title')}
        </button>
      )}
    </header>
  )

  if (!schoolId) return null
  if (!allowed || routes.state === 'off' || routes.state === 'refused') return <NoAccess page={t('trips.title')} title={t('trips.noAccess')} who={t('trips.noAccessWho')} />
  if (routes.state === 'loading') {
    return (
      <PhoneRoot title={title}>
        <div aria-busy="true">
          {head()}
        <LiveSkeleton />
        </div>
      </PhoneRoot>
    )
  }
  if (routes.state === 'failed') {
    return (
      <PhoneRoot title={title}>
        <div>
          {head()}
        <ErrorState size="card" title={t('trips.error')} onRetry={routes.refetch} />
        </div>
      </PhoneRoot>
    )
  }
  if (!rows.length) {
    return (
      <PhoneRoot title={title}>
        {head()}
        <EmptyState size="card" icon={<Bus aria-hidden="true" />} title={t('trips.empty')} description={t('trips.emptyLine')} className="max-w-160" />
      </PhoneRoot>
    )
  }

  const checkOf = (tripId: string | undefined) => checks.data?.items?.find((c) => c.tripId === tripId)
  const word = (r: TripRow) => {
    if (r.trip) {
      if (r.trip.help) return t('trips.askedHelp')
      if (r.trip.stale) return t('trips.noSignal')
      if (lateOf(r)) return t('trips.minLate', { count: lateOf(r) })
      return t(r.trip.lateMinutes === undefined ? 'trips.onRoad' : 'trips.onTime')
    }
    if (r.last?.direction === 'to_school') return r.last.endedAt ? t('trips.atSchoolAt', { time: at(r.last.endedAt) }) : t('trips.atSchool')
    if (r.last) return t('trips.done')
    if (liveFailed) return t('trips.notKnown')
    return liveKnown ? t('trips.noTrip') : ''
  }
  const ended = (check: TripCheck) => {
    const trip = t(check.direction === 'from_school' ? 'trips.afternoon' : 'trips.morning')
    return check.endedAt ? t('trips.ended', { trip, time: at(check.endedAt) }) : t('trips.started', { trip, time: at(check.startedAt) })
  }
  const first = (id: string | undefined) => staff.rows.find((s) => s.staffId === id)?.firstName
  const crew = (routeId: string) => {
    const route = routeList.find((r) => r.routeId === routeId)
    const bus = vehicles.find((b) => b.vehicleId === route?.vehicleId)
    const driver = first(route?.driverStaffId ?? bus?.driverStaffId)
    const aide = first(route?.aideStaffId ?? bus?.aideStaffId)
    return [driver && t('trips.drives', { name: driver }), aide && t('trips.helps', { name: aide })].filter(Boolean).join(', ')
  }
  /** Who is on the bus now, known only while a trip runs and the server keeps handovers. */
  const aboard = (r: TripRow) => {
    const check = r.trip && checkOf(r.trip.tripId)
    const route = routeList.find((x) => x.routeId === r.routeId)
    if (!r.trip || !check || !route) return undefined
    return { on: check.leftOnBoard.length, of: route.ridersByDirection?.[r.trip.direction] ?? route.riderCount }
  }
  const one = late.length === 1 ? late[0] : undefined
  const lead = asked.length
    ? t('trips.leadHelp', { count: asked.length, bus: asked[0]!.bus })
    : onBoard
    ? t('trips.leadMarked', { count: onBoard })
    : one
      ? [t('trips.leadLate', { bus: one.bus, count: lateOf(one) }), running.length > 1 ? t('trips.restOnTime') : ''].filter(Boolean).join(' ')
      : late.length
        ? t('trips.leadSeveralLate', { count: late.length })
        : running.length
          ? t('trips.leadRunning', { count: running.length })
          : liveKnown
            ? t('trips.leadQuiet')
            : liveFailed
              ? t('trips.liveUnknown')
              : ''
  const riders = routeList.reduce((n, r) => n + r.riderCount, 0)
  const dateLine = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'short', day: 'numeric', timeZone }).format(new Date())

  const needs = (asked.length > 0 || marked.length > 0 || due.length > 0 || unread.length > 0) && (
    <LiveSection title={t('trips.needs')}>
      <ul className={`${card} m-0 list-none`} role="list">
        {asked.map((r) => (
          <li key={r.routeId} className={row}>
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--state-danger-fg))]" />
            <span className="min-w-0">
              <b className="block text-base">{t('trips.help', { bus: r.bus })}</b>
              <span className={`block text-sm ${quiet}`}>{t('trips.helpAt', { time: at(r.trip!.help!.at) })}</span>
            </span>
          </li>
        ))}
        {marked.map(({ bus, check }) => (
          <MarkedRow key={check.tripId} schoolId={schoolId} bus={bus} check={check} ended={ended(check)} />
        ))}
        {due.map(({ bus, line }) => (
          <li key={bus.vehicleId} className={row}>
            <FileText aria-hidden="true" className={`mt-0.5 h-5 w-5 flex-none ${quiet}`} />
            <span className="min-w-0">
              <b className="block text-base">
                {t(line.state === 'expired' ? 'trips.paperEnded' : 'trips.paperEnds', { bus: bus.label, paper: words.short(line), date: date.format(line.doc!.expiresOn!, 'monthDay') })}
              </b>
              <button type="button" className="ef-btn plain touch -ms-3" onClick={() => void navigate({ to: '/transport/buses' as never, search: { bus: bus.vehicleId } as never })}>
                {t('trips.openPapers', { bus: bus.label })}
              </button>
            </span>
          </li>
        ))}
        {unread.map((bus) => (
          <li key={bus.vehicleId} className={row}>
            <FileText aria-hidden="true" className={`mt-0.5 h-5 w-5 flex-none ${quiet}`} />
            <span className="min-w-0">
              <b className="block text-base">{t('trips.papersUnread', { bus: bus.label })}</b>
              <button type="button" className="ef-btn plain touch -ms-3" onClick={papers[bus.vehicleId]!.refetch}>
                {t('papers.retry')}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </LiveSection>
  )

  return (
    <PhoneRoot title={title}>
    <div className="w-full">
      {office && vehicles.map((b) => <BusPapers key={b.vehicleId} schoolId={schoolId} vehicleId={b.vehicleId} today={day} onRead={onPapers} />)}
      {!afternoon && routeList.map((r) => <AfternoonChanges key={r.routeId} schoolId={schoolId} routeId={r.routeId} today={day} onRead={onChanges} />)}
      {head([t('buses.sub', { count: vehicles.length }), t('route.riders', { count: riders }), dateLine].join(' · '))}
      <div className="grid items-start gap-x-6 [grid-template-columns:3fr_2fr] phone:block">
        <div className="min-w-0">
          <h2 className="ef-display m-0 mb-2 text-2xl font-semibold leading-8 phone:text-lg phone:leading-6">{lead}</h2>
          {liveFailed && (
            <button type="button" className="ef-btn plain touch -ms-3" onClick={live.refetch}>
              {t('papers.retry')}
            </button>
          )}
          {live.data && <p className={`m-0 mb-4 text-xs ${quiet}`}>{t('trips.asOf', { time: at(new Date().toISOString()) })}</p>}
        </div>
        <div className="min-w-0">{needs}</div>
      </div>
      <LiveSection title={t('trips.all')}>
        <ul className={`${card} m-0 list-none`} role="list">
          {rows.map((r) => {
            const count = aboard(r)
            const stop = r.at ?? (!r.trip && r.last ? r.stops - 1 : null)
            return (
              <li key={r.routeId} className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-0 border-t-[0.5px] border-solid border-separator py-3 first:border-t-0 md:grid-cols-[2fr_3fr_6rem_6rem]" aria-label={r.name}>
                <span className="min-w-0">
                  <b className="block text-base">{r.name}</b>
                  <span className={`block text-sm ${quiet}`} data-clarity-mask="true">
                    {crew(r.routeId)}
                  </span>
                </span>
                <span className="order-last col-span-2 md:order-none md:col-span-1">
                  {stop !== null && r.stops > 1 && <LiveTrack count={r.stops} at={stop} label={t('trips.atStop', { n: stop + 1, total: r.stops })} />}
                </span>
                <span className="hidden text-right md:block">
                  {count && (
                    <>
                      <b className="block text-base tabular-nums">{count.on}</b>
                      <span className={`block text-sm ${quiet}`}>{t('trips.ofOnBoard', { count: count.of })}</span>
                    </>
                  )}
                </span>
                <span className={`text-right text-sm ${lateOf(r) ? 'font-semibold text-state-warning-fg' : quiet}`}>{word(r)}</span>
              </li>
            )
          })}
        </ul>
      </LiveSection>
      {!afternoon && starts && (
        <section className="mt-5">
          <h2 className={heading}>{t('trips.thisAfternoon')}</h2>
          <ul className={`${card} m-0 list-none`} role="list">
            <li>
              <button
                type="button"
                className="touch flex w-full items-center gap-3 border-0 bg-transparent py-3 text-start font-sans text-inherit"
                disabled={!gate}
                onClick={() => void navigate({ to: '/transport' as never, search: { view: 'gate' } as never })}
              >
                <Clock aria-hidden="true" className={`h-5 w-5 flex-none ${quiet}`} />
                <span className="min-w-0 flex-1">
                  <b className="block text-base">{t('trips.startAt', { time: timetable(starts) })}</b>
                  <span className={`block text-sm ${quiet}`}>
                    {changesLine}
                  </span>
                </span>
                {gate && <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />}
              </button>
            </li>
          </ul>
        </section>
      )}
    </div>
    </PhoneRoot>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function TripsRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <TripsPage />
  return status === 'loading' ? <LiveSkeleton /> : <GoHome />
}
