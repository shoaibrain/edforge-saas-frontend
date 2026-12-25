/**
 * Trips today for the transport office (people/transport/transport-overview, design 2.0.7): each
 * route's trip in one row, and what needs a person now.
 *
 * Differences from the drawing, until the server has the data: no rider counts, delays, Missing
 * ladder, papers or map, and no call button (no crew phone in these reads). A child never marked
 * off takes a "Needs you now" row (errata E-31); "checked" and "not checked" wait for the empty-bus
 * check to be recorded.
 */
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate } from '@tanstack/react-router'
import { Bus, TriangleAlert } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolSettings } from '@edforge/date-utils'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useBuses, useLiveTrips, useRoutes, useStudentRecord } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { EmptyState, ErrorState, LiveSection, LiveSkeleton, LiveTrack, NoAccess } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { schoolDay } from '../../lib/care-transport/helper-model'
import { tripRows, type TripCheck, type TripRow } from '../../lib/care-transport/trips-model'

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

function TripsPage() {
  const { t, i18n } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const client = useQueryClient()
  const personas = usePersonas()
  const allowed = rtAccess('trips-today/overview', personas) !== 'none'
  useFramePage()
  const routes = useRoutes(schoolId, { canRead: allowed })
  const buses = useBuses(schoolId, { canRead: allowed })
  const live = useLiveTrips(schoolId, { canRead: allowed })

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

  const { isOn } = useFeatureSwitches()
  const office = rtAccess('add-route/add', personas) === 'act'
  const jobs: ReadonlyArray<readonly [to: string, label: string, search?: { view: string }]> = [
    ['/transport/buses', 'buses.title'],
    ...(office ? [['/transport/routes/new', 'addRoute.title']] : []),
    ...(office && isOn('acadTransportGateBoarding') ? [['/transport', 'gate.title', { view: 'gate' }]] : []),
  ]

  const head = (sub?: string) => (
    <header className="mb-4">
      <h1 className="m-0">{t('trips.title')}</h1>
      {sub && <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{sub}</p>}
      {allowed && (
        <nav aria-label={t('trips.title')} className="mt-2 flex flex-wrap gap-2">
          {jobs.map(([to, label, search]) => (
            <Link key={label} to={to as never} search={search as never} className="ef-btn plain touch">
              {t(label)}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )

  if (!schoolId) return null
  if (!allowed || routes.state === 'off' || routes.state === 'refused') return <NoAccess page={t('trips.title')} title={t('trips.noAccess')} who={t('trips.noAccessWho')} />
  if (routes.state === 'loading') {
    return (
      <div aria-busy="true">
        {head()}
        <LiveSkeleton />
      </div>
    )
  }
  if (routes.state === 'failed') {
    return (
      <div>
        {head()}
        <ErrorState size="card" title={t('trips.error')} onRetry={routes.refetch} />
      </div>
    )
  }
  if (!rows.length) {
    return (
      <div>
        {head()}
        <EmptyState size="card" icon={<Bus aria-hidden="true" />} title={t('trips.empty')} description={t('trips.emptyLine')} className="max-w-160" />
      </div>
    )
  }

  const word = (row: TripRow) => {
    if (row.trip) return t(row.trip.stale ? 'trips.noSignal' : 'trips.onRoad')
    if (row.last) return t(row.last.direction === 'to_school' ? 'trips.atSchool' : 'trips.done')
    return t('trips.noTrip')
  }
  const ended = (check: TripCheck) => {
    const trip = t(check.direction === 'from_school' ? 'trips.afternoon' : 'trips.morning')
    return check.endedAt ? t('trips.ended', { trip, time: at(check.endedAt) }) : t('trips.started', { trip, time: at(check.startedAt) })
  }
  const lead = onBoard ? t('trips.leadMarked', { count: onBoard }) : running.length ? t('trips.leadRunning', { count: running.length }) : t('trips.leadQuiet')

  return (
    <div>
      {head(t('trips.sub', { count: rows.length }))}
      <h2 className="m-0 mb-4 text-xl font-semibold">{lead}</h2>
      {marked.length > 0 && (
        <LiveSection title={t('trips.needs')}>
          <ul className={`${card} m-0 list-none`} role="list">
            {marked.map(({ bus, check }) => (
              <MarkedRow key={check.tripId} schoolId={schoolId} bus={bus} check={check} ended={ended(check)} />
            ))}
          </ul>
        </LiveSection>
      )}
      <LiveSection title={t('trips.all')}>
        <ul className={`${card} m-0 list-none`} role="list">
          {rows.map((row) => (
            <li key={row.routeId} className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 md:grid-cols-[1fr_1fr_auto]" aria-label={row.name}>
              <b className="text-base">{row.name}</b>
              <span className="order-last col-span-2 md:order-none md:col-span-1">
                {row.at !== null && row.stops > 1 && <LiveTrack count={row.stops} at={row.at} label={t('trips.atStop', { n: row.at + 1, total: row.stops })} />}
              </span>
              <span className={`text-right text-sm ${quiet}`}>{word(row)}</span>
            </li>
          ))}
        </ul>
      </LiveSection>
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function TripsRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <TripsPage />
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to={"/home" as never} replace />
}
