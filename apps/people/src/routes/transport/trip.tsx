/**
 * Today's trip for the bus helper (people/transport/helper-trip, design 2.0.7): who gets on at
 * this stop, who takes each child off, and the walk to the back at the end.
 *
 * Differences from the drawing, until the server has the data: faces are initials, there is no
 * health line, the driver starts the trip and reports delays (so no Start button and no
 * "Something's wrong" sheet), and stop times and "snow day" are not known.
 */
import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Navigate } from '@tanstack/react-router'
import { ArrowRight, Ban, Bus, Check } from 'lucide-react'
import { formatGradeLabel, gradeSort } from '@edforge/types'
import type { BusTripDirection } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useSchoolSettings } from '@edforge/date-utils'
import { useAcadFlag } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useMyTrips } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { Avatar, ConfirmSheet, EmptyState, ErrorState, LiveNotice, LiveSkeleton, NoAccess, Seats, useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { sendEmptyCheck } from '../../lib/care-transport/drive-api'
import { defaultDirection } from '../../lib/care-transport/drive-model'
import {
  aboard,
  notRiding,
  ridersAt,
  schoolDay,
  settled,
  stopWaitSeconds,
  tripStops,
  withTaps,
  type Collector,
  type HelperTrip,
  type Ride,
  type Rider,
} from '../../lib/care-transport/helper-model'
import { useScanQueue } from '../../lib/care-transport/useScanQueue'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4'
const quiet = 'text-[rgb(var(--text-secondary))]'

const readList = (key: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** When the wait at this stop began, kept through a reload. It only ever counts for its own stop. */
function useStopWait(key: string | undefined) {
  const [, tick] = useState(0)
  const since = key ? Number(localStorage.getItem(key)) || null : null
  useEffect(() => {
    if (!since) return
    const timer = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [since])
  return {
    waited: since ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : null,
    begin: () => {
      if (!key || since) return
      localStorage.setItem(key, String(Date.now()))
      tick((n) => n + 1)
    },
  }
}

function HelperPage() {
  const { t, i18n } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const client = useQueryClient()
  const phone = useIsPhone()
  useFramePage()
  const read = useMyTrips(schoolId)
  const trips = (read.data?.items ?? []) as unknown as HelperTrip[]
  const mine = trips.filter((r) => r.crewRole === 'aide')
  const route = mine.find((r) => r.trip) ?? mine[0]
  const trip = route?.trip ?? undefined
  const queue = useScanQueue(schoolId, route?.routeId, trip?.tripId)

  const timeZone = useSchoolSettings()?.timezone || undefined
  const clock = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }), [i18n.language, timeZone])
  const at = (iso: string) => clock.format(new Date(iso))

  const direction: BusTripDirection = trip?.direction ?? defaultDirection(new Date(), timeZone)
  const today = schoolDay(new Date(), timeZone)
  const title = direction === 'to_school' ? t('drive.morning') : t('drive.afternoon')

  const leftKey = trip ? `edforge.helper.left.${trip.tripId}` : undefined
  const [left, setLeft] = useState<string[]>([])
  useEffect(() => setLeft(leftKey ? readList(leftKey) : []), [leftKey])

  const [staying, setStaying] = useState<Rider | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)

  // The crew, the families' changes and the driver's end of the trip arrive while the page is open.
  useEffect(() => {
    const timer = window.setInterval(() => void client.invalidateQueries({ queryKey: ['transport-live'] }), 15_000)
    return () => window.clearInterval(timer)
  }, [client])

  useEffect(() => {
    if (!phone || !trip) return
    const handle = publishPhoneChrome({ title, hideTabBar: true })
    return () => handle.release()
  }, [phone, title, trip])

  const rides = useMemo(
    () => (route && trip ? withTaps(route.rides, trip.tripId, queue.taps, route.riders) : new Map<string, Ride>()),
    [route, trip, queue.taps],
  )
  const stops = route ? tripStops(route, direction) : []
  const index = stops.findIndex((s) => !left.includes(s.stopId))
  const stop = trip && index >= 0 ? stops[index] : undefined
  // The server names collectors only while the school records handovers.
  const handovers = !!route?.riders.some((r) => r.collectors !== undefined)
  const excused = (r: Rider) => !!notRiding(r, direction, today)
  const here = stop && route ? ridersAt(route.riders, stop.stopId, direction) : []
  const waiting = here.filter((r) => !settled(rides.get(r.studentId), direction, excused(r)))

  const wait = useStopWait(trip && stop && direction === 'to_school' && handovers ? `edforge.helper.wait.${trip.tripId}.${stop.stopId}` : undefined)
  const waitSeconds = stopWaitSeconds(route?.rules?.stopWaitMinutes)
  const waitOver = wait.waited !== null && wait.waited >= waitSeconds
  const place = route?.rules?.noCollectPlace

  const head = (where: string, big: string, line?: string) => (
    <header className="mb-4">
      <p className={`m-0 text-phone-subhead leading-5.5 ${quiet}`}>{where}</p>
      <h1 className="m-0">{big}</h1>
      {line && <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{line}</p>}
    </header>
  )
  const sub = route ? [route.vehicle?.label, route.routeName, route.driverFirstName && t('helper.with', { name: route.driverFirstName })].filter(Boolean).join(' · ') : ''

  if (!schoolId) return null
  if (read.state === 'loading') {
    return (
      <div aria-busy="true">
        {head('', t('helper.title'))}
        <LiveSkeleton />
      </div>
    )
  }
  if (read.state === 'off' || read.state === 'refused') return <NoAccess page={t('helper.title')} title={t('helper.noAccess')} who={t('helper.noAccessWho')} />
  if (read.state === 'failed' && !route) {
    return (
      <div>
        {head('', t('helper.title'))}
        <ErrorState size="card" title={t('drive.error')} onRetry={read.refetch} />
      </div>
    )
  }
  const notices = (
    <>
      {queue.offline && <LiveNotice>{t('helper.offline', { count: queue.unsent })}</LiveNotice>}
      {queue.refused && <LiveNotice tone="error">{t(queue.walkHomeRefused ? 'helper.walkHomeRefused' : 'helper.refused')}</LiveNotice>}
    </>
  )
  if (!route) {
    return (
      <div>
        {head('', t('helper.title'))}
        <EmptyState size="card" icon={<Bus aria-hidden="true" />} title={t('helper.noRoute')} description={t('helper.noRouteLine')} className="max-w-160" />
      </div>
    )
  }

  const gradeOf = (r: Rider) => (r.gradeLevel ? t('helper.grade', { grade: r.gradeLevel }) : '')
  const changes = route.riders.flatMap((r) => {
    const out = notRiding(r, direction, today)
    const other = direction === 'from_school' ? r.otherCollector?.find((o) => o.date === today) : undefined
    return [
      ...(out ? [{ rider: r, line: t('helper.notRidingBy', { name: r.name, by: out.by.name }) }] : []),
      ...(other ? [{ rider: r, line: t('helper.collects', { name: r.name, adult: other.name }) }] : []),
    ]
  })
  const changeList = changes.length > 0 && (
    <section className="mt-6" aria-labelledby="helper-changes">
      <h2 id="helper-changes" className="m-0 mb-2 text-lg font-semibold">
        {t('helper.changes')}
      </h2>
      <ul className={`${card} m-0 flex list-none flex-col gap-3`}>
        {changes.map((c) => (
          <li key={c.line} className="flex items-center gap-3 text-sm">
            <Avatar decorative name={c.rider.name} data-clarity-mask="true" />
            {c.line}
          </li>
        ))}
      </ul>
    </section>
  )

  if (!trip) {
    const riding = route.riders.filter((r) => !excused(r)).length
    return (
      <div>
        {notices}
        {head(sub, title)}
        <h2 className="m-0 text-xl font-semibold">{t('helper.before', { count: riding, stops: stops.length })}</h2>
        <p className={`m-0 mt-1 text-phone-subhead ${quiet}`}>{t('helper.driverStarts')}</p>
        {route.lastEmptyCheck && (
          <p className={`m-0 mt-3 text-sm ${quiet}`}>
            {route.lastEmptyCheck.byFirstName
              ? t('helper.checkedBy', { time: at(route.lastEmptyCheck.checkedAt), name: route.lastEmptyCheck.byFirstName })
              : t('helper.checked', { time: at(route.lastEmptyCheck.checkedAt) })}
          </p>
        )}
        {changeList}
      </div>
    )
  }

  const onBoard = aboard(rides)

  if (!stop) {
    const finish = async () => {
      setChecking(true)
      setCheckFailed(false)
      const stay = onBoard.filter((id) => rides.get(id)?.staysOnBusAt)
      const off = direction === 'to_school' ? onBoard : stay
      const sent = await queue.tap(off.map((studentId) => ({ studentId, event: 'dropped' as const, ...(stay.includes(studentId) && { handedTo: 'school' as const }) })))
      try {
        if (!sent) throw new Error('unsent taps')
        if (handovers) await sendEmptyCheck(schoolId, route.routeId, trip.tripId)
        await client.invalidateQueries({ queryKey: ['transport-live'] })
      } catch {
        setCheckFailed(true)
      } finally {
        setChecking(false)
      }
    }
    const checked = trip.emptyCheckedAt
    return (
      <div className="max-w-160">
        {notices}
        {head(sub, checked ? t('helper.done') : t('helper.backSeats'), checked ? t('helper.checked', { time: at(checked) }) : t('helper.backSeatsLine'))}
        {checkFailed && <LiveNotice tone="error">{t('helper.checkFailed')}</LiveNotice>}
        {!checked && handovers && (
          <div className={`${card} text-center`}>
            <p className="m-0 mb-4">{t('helper.cannotEnd')}</p>
            <button type="button" className="ef-btn filled touch min-h-16 w-full text-phone-title3" onClick={() => void finish()} disabled={checking}>
              <Check aria-hidden="true" />
              {t('helper.noOne')}
            </button>
          </div>
        )}
        {!checked && !handovers && direction === 'to_school' && onBoard.length > 0 && (
          <button type="button" className="ef-btn filled touch min-h-16 w-full" onClick={() => void finish()} disabled={checking}>
            <Check aria-hidden="true" />
            {t('helper.allOff', { count: onBoard.length })}
          </button>
        )}
      </div>
    )
  }

  const leave = () => {
    const next = [...left, stop.stopId]
    localStorage.setItem(leftKey!, JSON.stringify(next))
    setLeft(next)
  }
  const pickup = direction === 'to_school'
  const coming = here.filter((r) => !excused(r))
  // Without handovers there is no "not at the stop" to record, so the bus may leave when the helper says.
  const blocked = waiting.length > 0 && (handovers || !pickup)

  const person = (r: Rider) => ({ personId: r.studentId, name: r.name })
  const pressed = new Set(coming.filter((r) => rides.get(r.studentId)?.boardedAt).map((r) => r.studentId))

  const dropCard = (r: Rider) => {
    const ride = rides.get(r.studentId)
    const other = r.otherCollector?.find((o) => o.date === today)
    const collectors: (Collector & { today?: boolean })[] = [
      ...(other ? [{ collectorId: other.collectorId, name: other.name, relationship: other.relationship, today: true }] : []),
      ...(r.collectors ?? []).filter((c) => c.collectorId !== other?.collectorId),
    ]
    const done = ride?.droppedAt
      ? ride.handover?.to === 'collector' && ride.handover.name
        ? t('helper.handedTo', { adult: ride.handover.name, time: at(ride.droppedAt) })
        : t('helper.gotOff', { time: at(ride.droppedAt) })
      : ride?.staysOnBusAt
        ? t('helper.stays')
        : undefined
    // Only grades with a known place in the order: a local code says nothing either way.
    const walkFrom = route?.rules?.walkHomeFromGrade
    const young = !!walkFrom && !!r.gradeLevel && [walkFrom, r.gradeLevel].every((g) => /^(pk|k|\d+)$/i.test(g)) && gradeSort(r.gradeLevel, walkFrom) < 0
    return (
      <li key={r.studentId} className={card} aria-label={r.name}>
        <div className="flex items-center gap-3">
          <Avatar decorative name={r.name} data-clarity-mask="true" />
          <span className="min-w-0 flex-1">
            <b className="block text-base">{[r.name, gradeOf(r)].filter(Boolean).join(' · ')}</b>
            <span className={`text-sm ${quiet}`}>{done ?? (r.mayWalkHome ? t('helper.walks') : young ? t('helper.walkFrom', { grade: formatGradeLabel(walkFrom!) }) : t('helper.toHand'))}</span>
          </span>
          {done ? (
            <button type="button" className="ef-btn plain touch" onClick={() => void queue.tap([{ studentId: r.studentId, event: 'undo', undoes: ride!.droppedAt ? 'dropped' : 'staysOnBus' }])}>
              {t('helper.undo')}
            </button>
          ) : (
            (r.mayWalkHome || !handovers) && (
              <button type="button" className="ef-btn plain touch" onClick={() => void queue.tap([{ studentId: r.studentId, event: 'dropped', ...(handovers && { handedTo: 'alone' as const }) }])}>
                <Check aria-hidden="true" />
                {t('helper.off')}
              </button>
            )
          )}
        </div>
        {!done && handovers && (
          <>
            {collectors.length > 0 && (
              <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
                {collectors.map((c) => (
                  <li key={c.collectorId}>
                    <button
                      type="button"
                      className="ef-btn plain touch h-auto flex-col gap-1 py-2"
                      data-clarity-mask="true"
                      onClick={() => void queue.tap([{ studentId: r.studentId, event: 'dropped', handedToCollectorId: c.collectorId }])}
                    >
                      <Avatar decorative name={c.name} />
                      <b>{c.name}</b>
                      <small className={quiet}>{[c.relationship, c.today && t('helper.today')].filter(Boolean).join(' · ')}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="ef-btn plain touch mt-3" onClick={() => setStaying(r)}>
              <Bus aria-hidden="true" />
              {t('helper.stays')}
            </button>
          </>
        )}
        {!done && young && other && <p className={`m-0 mt-2 text-sm ${quiet}`}>{t('helper.handInstead', { name: r.name, adult: other.name })}</p>}
        {!!r.neverHandTo?.length && (
          <p className="m-0 mt-3 flex items-center gap-2 text-sm font-semibold text-[rgb(var(--state-danger-fg))]" data-clarity-mask="true">
            <Ban aria-hidden="true" className="h-4 w-4 flex-none" />
            {t('helper.never', { names: r.neverHandTo.map((n) => n.name).join(', ') })}
          </p>
        )}
      </li>
    )
  }

  const next = waiting[0]
  return (
    <div className="max-w-160">
      {notices}
      {head(
        t(pickup ? 'helper.pickingUp' : 'helper.droppingOff', { n: index + 1, total: stops.length }),
        stop.name,
        pickup ? t('helper.onBoard', { count: onBoard.length, left: waiting.length }) : onBoard.length ? t('helper.offHere', { count: coming.length, left: onBoard.length }) : t('helper.offOnly', { count: coming.length }),
      )}
      {pickup ? (
        <>
          <Seats
            label={t('helper.atStop')}
            tap
            board
            people={coming.map(person)}
            pressed={pressed}
            onPress={(p) => {
              const id = p.personId!
              if (pressed.has(id)) void queue.tap([{ studentId: id, event: 'undo', undoes: 'boarded' }])
              else {
                wait.begin()
                void queue.tap([{ studentId: id, event: 'boarded' }])
              }
            }}
          />
          {here.filter(excused).map((r) => (
            <p key={r.studentId} className={`m-0 mt-3 text-sm ${quiet}`}>
              {t('helper.notRidingBy', { name: r.name, by: notRiding(r, direction, today)!.by.name })}
            </p>
          ))}
          {here.filter((r) => rides.get(r.studentId)?.notAtStopAt).map((r) => (
            <p key={r.studentId} className="m-0 mt-3 text-sm">
              {t('helper.notAtStop', { name: r.name, time: at(rides.get(r.studentId)!.notAtStopAt!) })}
            </p>
          ))}
          {handovers && waiting.length > 0 && (
            <div className={`${card} mt-4`} role="timer">
              {wait.waited === null ? (
                <button type="button" className="ef-btn plain touch" onClick={wait.begin}>
                  {t('helper.startWait')}
                </button>
              ) : (
                <>
                  <b className="block text-base tabular-nums">
                    {t('helper.waiting', { time: `${Math.floor(Math.max(0, waitSeconds - wait.waited) / 60)}:${String(Math.max(0, waitSeconds - wait.waited) % 60).padStart(2, '0')}` })}
                  </b>
                  <span className={`block text-sm ${quiet}`}>{waitOver ? t('helper.sayWho') : t('helper.thenSay', { names: waiting.map((r) => r.name).join(', ') })}</span>
                  {waitOver &&
                    waiting.map((r) => (
                      <button
                        key={r.studentId}
                        type="button"
                        className="ef-btn plain touch me-2 mt-2"
                        data-clarity-mask="true"
                        onClick={() => void queue.tap([{ studentId: r.studentId, event: 'notAtStop', waitedSeconds: wait.waited! }])}
                      >
                        {t('helper.isNotHere', { name: r.name })}
                      </button>
                    ))}
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">{coming.map(dropCard)}</ul>
      )}
      <div className="mt-6 flex items-center gap-3">
        <span className="min-w-0 flex-1 text-sm" aria-live="polite">
          <b className="block">
            {next ? t(pickup ? 'helper.toGetOn' : 'helper.toHandOn', { name: next.name, count: waiting.length }) : t('helper.allSet')}
          </b>
          {queue.offline && <span className={quiet}>{t('helper.saves')}</span>}
        </span>
        <button type="button" className="ef-btn filled touch" onClick={leave} disabled={blocked}>
          {pickup ? t('helper.leave') : t('helper.next')}
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <ConfirmSheet
        open={!!staying}
        presentation="auto"
        title={t('helper.noOneCame', { name: staying?.name })}
        body={place ? t('helper.noOneCameBodyPlace', { place }) : t('helper.noOneCameBody')}
        confirmLabel={t('helper.keep', { name: staying?.name })}
        cancelLabel={t('helper.waitMore')}
        onCancel={() => setStaying(null)}
        onConfirm={() => {
          void queue.tap([{ studentId: staying!.studentId, event: 'staysOnBus' }])
          setStaying(null)
        }}
      />
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function HelperRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <HelperPage />
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to={"/home" as never} replace />
}
