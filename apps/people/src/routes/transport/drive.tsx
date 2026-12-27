/**
 * Drive mode (people/transport/driver-trip, design 2.0.1) on the Live layout:
 * the driver's dark sign, two big buttons, and the route's stops beside it.
 *
 * Approved difference until the server sends stop events and learned times
 * (edforge #2436, switch acadTransportStopTimes) and trip events (#2435,
 * acadTransportTripEvents): the sign says when the trip started instead of
 * the next stop and its minutes, the stops show their timetable times with
 * none marked passed (TR-3), Delay is left out, and End trip takes the quiet
 * button while the bus is stopped. Help calls the school.
 *
 * Added to the drawing: a line for each child whose family said they are not
 * riding this trip (#2432), so the driver does not wait for them.
 */
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CircleCheck, Navigation, Phone, Square, UserX } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolSettings } from '@edforge/date-utils'
import { useAcadFlag, usePersonas } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { apiGet } from '@edforge/api-client'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { useFramePage } from '@edforge/config/dock-place'
import { GoHome } from '../../components/care-transport/GoHome'
import { useMyTrips } from '@edforge/api-client/hooks'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import {
  ConfirmSheet,
  EmptyState,
  ErrorState,
  LiveActions,
  LiveCrew,
  LiveNotice,
  LiveSection,
  LiveSign,
  LiveSkeleton,
  LiveSplit,
  LiveStops,
  NoAccess,
  showHigToast,
  useIsPhone,
  PageSchoolLine,
  type LiveStop,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess } from '../../lib/care-transport/access'
import { defaultDirection, type Direction } from '../../lib/care-transport/drive-model'
import { schoolPhone, type SchoolPhones } from '../../lib/care-transport/drive-sign'
import { notRiding, schoolDay, type Rider } from '../../lib/care-transport/helper-model'
import { useDrive } from '../../lib/care-transport/useDrive'

const REFRESH_MS = 15_000

function Head({ title, sub }: { title: string; sub?: string }) {
  const phone = useIsPhone()
  return (
    <header className="mb-5">
      <h1 className={phone ? 'm-0' : 'm-0 touch:text-2xl touch:leading-tight'}>{title}</h1>
      <PageSchoolLine className="[&>button]:mt-2.75" />
      {sub && <p className="m-0 mt-1 text-phone-subhead leading-5.5">{sub}</p>}
    </header>
  )
}

function DrivePage() {
  const { t, i18n } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const drive = useDrive(schoolId)
  const personas = usePersonas({ driver: !!drive.route })
  const phone = useIsPhone()
  useFramePage()

  // Instants read on the school's clock; timetable times ("07:45") are already school wall times.
  const timeZone = useSchoolSettings()?.timezone || undefined
  const clock = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' }), [i18n.language])
  const instant = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }), [i18n.language, timeZone])
  const atClock = (hhmm?: string) => {
    if (!hhmm) return undefined
    const [h, m] = hhmm.split(':').map(Number)
    return clock.format(new Date(2000, 0, 1, h, m))
  }

  // The school's helper rule comes on the crew's own read; the driver's yes stays on this phone.
  const trips = useMyTrips(schoolId)
  const [aboard, setAboard] = useState<string | null>(null)
  // A family's "not riding" reaches an open page without a reload.
  const client = useQueryClient()
  useEffect(() => {
    const timer = window.setInterval(() => void client.invalidateQueries({ queryKey: ['transport-live'] }), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [client])
  const { isOn } = useFeatureSwitches()
  const profile = useQuery({
    queryKey: schoolProfileKey(schoolId),
    queryFn: () => apiGet<SchoolPhones>(`/schools/${schoolId}`),
    // Also before the trip when no helper is assigned: the desk is the one thing to do then.
    enabled: !!schoolId && (!!drive.run || (trips.state === 'ready' && !!trips.data?.items?.some((r) => (r as { aideMissing?: boolean }).aideMissing))),
    staleTime: 5 * 60 * 1000,
  })
  const help = schoolPhone(profile.data)

  const direction = useMemo<Direction>(() => defaultDirection(new Date(), timeZone), [timeZone])
  const [asking, setAsking] = useState(false)
  const [agreeFailed, setAgreeFailed] = useState(false)
  const runDirection = drive.run?.direction ?? direction
  const title = runDirection === 'to_school' ? t('drive.morning') : t('drive.afternoon')
  const route = drive.route
  const sub = route ? [route.vehicle?.label, route.name].filter(Boolean).join(' · ') : undefined
  const running = !!drive.run

  useEffect(() => {
    if (!phone || !running) return
    const handle = publishPhoneChrome({ title, hideTabBar: true })
    return () => handle.release()
  }, [phone, running, title])

  useEffect(() => {
    if (drive.endedAt) showHigToast({ message: t('drive.doneToast', { time: instant.format(new Date(drive.endedAt)) }) })
  }, [drive.endedAt, instant, t])

  if (!schoolId) return null
  if (drive.loading) {
    return (
      <div aria-busy="true">
        <Head title={title} />
        <LiveSkeleton />
      </div>
    )
  }
  if (drive.failed && !route) {
    return (
      <div>
        <Head title={title} />
        <ErrorState size="card" title={t('drive.error')} onRetry={drive.retry} />
      </div>
    )
  }
  if (drive.off || drive.refused || rtAccess('drive-mode/drive', personas) !== 'act' || !route) {
    return <NoAccess page={t('drive.title')} title={t('drive.noAccess')} who={t('drive.noAccessWho')} />
  }

  // The afternoon trip runs the route backwards, from school, on the drop times.
  const stopList = route.stopList ?? []
  // The afternoon runs its own order: by drop time when every stop has one.
  const ordered =
    runDirection === 'to_school'
      ? stopList
      : stopList.every((s) => s.dropTime)
        ? [...stopList].sort((a, b) => a.dropTime!.localeCompare(b.dropTime!))
        : [...stopList].reverse()
  const timeAt = (stop: (typeof ordered)[number]) => atClock(runDirection === 'to_school' ? stop.pickupTime : stop.dropTime)
  // The stop line writes times bare ("8:12"), as the frame does.
  const bare = (time?: string) => time && clock.formatToParts(new Date(`2000-01-01T${time}`)).filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim()
  const stops: LiveStop[] = ordered.map((stop) => ({
    key: stop.stopId,
    name: stop.name,
    time: bare(runDirection === 'to_school' ? stop.pickupTime : stop.dropTime),
    state: 'next',
  }))
  const stopsLabel = runDirection === 'to_school' ? t('drive.stopsMorning') : t('drive.stopsAfternoon')
  const side = (
    <LiveSection title={stopsLabel} footnote={t('drive.timetable')}>
      <LiveStops card label={stopsLabel} stops={stops} />
    </LiveSection>
  )

  // Who not to wait for, from the families' notices for today's trip this way.
  const today = schoolDay(new Date(), timeZone)
  const riders = (trips.state === 'ready' ? trips.data?.items?.find((r) => r.routeId === route.routeId)?.riders : undefined) as Rider[] | undefined
  const excused = (
    <>
      {trips.state === 'failed' && isOn('acadTransportPlanChanges') && <LiveNotice tone="error">{t('drive.notRidingUnread')}</LiveNotice>}
      {riders?.filter((r) => notRiding(r, runDirection, today)).map((r) => (
        <LiveNotice key={r.studentId} tone="note" icon={<UserX aria-hidden="true" />}>
          {runDirection === 'to_school'
            ? t('drive.notRidingAt', { name: r.name, stop: stopList.find((s) => s.stopId === r.pickupStopId)?.name })
            : t('drive.notRidingHome', { name: r.name })}
        </LiveNotice>
      ))}
    </>
  )

  if (!running && drive.endedAt) {
    return (
      <div>
        <Head title={title} sub={sub} />
        <EmptyState size="card" icon={<CircleCheck aria-hidden="true" />} title={t('drive.doneTitle')} description={t('drive.doneLine')} className="max-w-160" />
      </div>
    )
  }

  const placeLine =
    drive.place === 'denied' ? t('drive.placeDenied') : drive.place === 'unavailable' ? t('drive.placeUnavailable') : null
  const notice =
    drive.notice === 'not-driver'
      ? t('drive.notDriver')
      : drive.notice === 'running'
        ? t('drive.alreadyRunning')
        : drive.notice === 'aide-needed'
          ? t('drive.aideNeeded')
          : drive.notice === 'start-failed'
            ? t('drive.startFailed')
            : null

  if (!running) {
    const first = ordered[0]
    const leaves = ordered.map(timeAt).find(Boolean)
    const crew = trips.state === 'ready' ? trips.data?.items?.find((r) => r.routeId === route.routeId) : undefined
    const { rules, aideMissing, aideFirstName: helper } = (crew ?? {}) as { rules?: { busAideRequired?: boolean }; aideMissing?: boolean; aideFirstName?: string }
    const noHelper = !!rules?.busAideRequired && !!aideMissing
    const askHelper = !!rules?.busAideRequired && !aideMissing && aboard !== route.routeId
    const held = noHelper || askHelper || trips.state === 'loading'
    const meta = [first?.name, t('drive.stops', { count: route.stops }), t('drive.children', { count: route.riders })]
    const start = () => {
      if (held) return
      setAgreeFailed(false)
      if (!drive.granted) setAsking(true)
      else void drive.start(direction)
    }
    const main = (
      <>
        {placeLine && <LiveNotice tone="error">{placeLine}</LiveNotice>}
        {notice && <LiveNotice tone="error">{notice}</LiveNotice>}
        {agreeFailed && <LiveNotice tone="error">{t('drive.consentFailed')}</LiveNotice>}
        {drive.notice === 'offline' && <LiveNotice>{t('drive.offlineStart')}</LiveNotice>}
        {excused}
        {route.vehicle && <LiveCrew faces={drive.me ? [drive.me] : []} title={t('drive.youDrive')} plate={route.vehicle.registrationNumber} className="mb-4" />}
        <LiveSign
          kicker={noHelper ? t('drive.cantLeave', { bus: route.vehicle?.label ?? route.name }) : undefined}
          title={noHelper ? t('drive.noHelper') : leaves ? t('drive.leave', { time: leaves }) : title}
          meta={(noHelper ? [leaves && t('drive.dueAt', { time: leaves }), ...meta.slice(1)] : meta).filter(Boolean).join(' · ')}
        />
        {noHelper && <LiveNotice tone="error">{t('drive.noHelperWhy', { bus: route.vehicle?.label ?? route.name })}</LiveNotice>}
        {askHelper && (
          <button type="button" className="ef-btn filled touch mt-4 min-h-16 w-full text-phone-title3" onClick={() => setAboard(route.routeId)}>
            <Check aria-hidden="true" />
            {helper ? t('drive.onBoardYes', { name: helper }) : t('drive.onBoardYesHelper')}
          </button>
        )}
        {noHelper && help && (
          <a className="ef-btn filled touch mt-4 min-h-16 w-full text-phone-title3" href={`tel:${help}`}>
            <Phone aria-hidden="true" />
            {t('drive.callDesk')}
          </a>
        )}
        <button type="button" className={`ef-btn ${noHelper || askHelper ? 'gray' : 'filled'} touch mt-4 min-h-16 w-full text-phone-title3`} onClick={start} disabled={noHelper || askHelper} aria-disabled={drive.busy || held || undefined}>
          <Navigation aria-hidden="true" />
          {t('drive.start')}
        </button>
        <p className="m-0 mt-1.5 text-center text-xs leading-4 text-[rgb(var(--text-tertiary))]">{noHelper ? t('drive.startNeedsHelper') : askHelper ? (helper ? t('drive.startNeedsName', { name: helper }) : t('drive.startNeedsAboard')) : t('drive.onlyDuring')}</p>
        <ConfirmSheet
          open={asking}
          presentation="auto"
          title={t('drive.consentTitle')}
          body={t('drive.consentBody')}
          confirmLabel={t('drive.consentYes')}
          busy={drive.busy}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            void drive
              .agree()
              .then(() => {
                setAsking(false)
                void drive.start(direction)
              })
              .catch(() => {
                setAsking(false)
                setAgreeFailed(true)
              })
          }}
        />
      </>
    )
    return (
      <div>
        <Head title={title} sub={sub} />
        <LiveSplit main={main} side={side} sideOnPhone={false} />
      </div>
    )
  }

  const started = instant.format(new Date(drive.run!.startedAt))
  // No time on the sign while the trip runs: the server has no live times yet, and a timetable time there would read as one.
  const last = ordered.at(-1)
  const end = { label: t('drive.end'), icon: <Square aria-hidden="true" />, onPress: () => void drive.finish(), disabled: drive.busy }
  // Picked up after a reload or from another phone: nothing is shared until the driver says so.
  const resume = (
    <>
      {drive.notice === 'offline' && <LiveNotice>{t('drive.offline')}</LiveNotice>}
      {drive.check === 'on-board' && <LiveNotice tone="error">{t('drive.onBoard')}</LiveNotice>}
      {excused}
      <LiveSign kicker={t('drive.startedKicker')} title={started} meta={t('drive.stillRunning')} />
      <LiveActions quiet={end} main={{ label: t('drive.keepSharing'), icon: <Navigation aria-hidden="true" />, onPress: drive.keepSharing }} />
      {help && (
        <a className="ef-btn touch mt-2 w-full" href={`tel:${help}`} onClick={drive.askHelp}>
          <Phone aria-hidden="true" />
          {t('drive.help')}
        </a>
      )}
    </>
  )
  const main = !drive.sharing ? (
    resume
  ) : (
    <>
      {drive.notice === 'offline' && <LiveNotice>{t('drive.offline')}</LiveNotice>}
      {drive.check === 'on-board' && <LiveNotice tone="error">{t('drive.onBoard')}</LiveNotice>}
      {placeLine && <LiveNotice tone="error">{placeLine}</LiveNotice>}
      {!placeLine && drive.stale && drive.notice !== 'offline' && <LiveNotice tone="error">{t('drive.stale')}</LiveNotice>}
      {excused}
      <LiveSign
        kicker={t('drive.startedKicker')}
        title={started}
        meta={last ? t('drive.lastStop', { stop: last.name }) : undefined}
        note={drive.moving ? { text: t('drive.moving') } : { text: t('drive.stoppedNote'), icon: <CircleCheck aria-hidden="true" /> }}
      />
      <LiveActions
        quiet={drive.moving ? undefined : end}
        main={{ label: t('drive.help'), icon: <Phone aria-hidden="true" />, href: help ? `tel:${help}` : undefined, onPress: drive.askHelp, disabled: !help }}
      />
    </>
  )
  return (
    <div>
      <Head title={title} sub={sub} />
      <LiveSplit main={main} side={side} sideOnPhone={false} />
      <ConfirmSheet
        open={drive.check === 'needed'}
        presentation="auto"
        title={t('drive.checkTitle')}
        body={t('drive.checkBody')}
        confirmLabel={t('drive.checkYes')}
        busy={drive.busy}
        onCancel={drive.dismissCheck}
        onConfirm={() => void drive.confirmEmpty()}
      />
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function DriveRoute() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  if (on) return <DrivePage />
  // The school's switches are still on their way: a deep link waits for the answer.
  return status === 'loading' ? <LiveSkeleton /> : <GoHome />
}
