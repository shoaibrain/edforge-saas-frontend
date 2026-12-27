/**
 * My child's bus (`/home/bus/$studentId`), the parent's page on the Live kit
 * (approved `people/transport/parent-bus`).
 *
 * Approved difference until the server sends stop times, trip events and the
 * crew (acadTransportStopTimes, acadTransportTripEvents): the headline says
 * "On the way, as of <the bus's last fix>" with no minutes, the stops show
 * their timetable times with none marked passed, "got on" and "got off" come
 * only from the bus card scans, and there is no crew, delay or lock screen.
 * A parent sees only their own child, and the bus only while its trip runs.
 */
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import CollectPage from './CollectPage'
import { NotRidingNotices, NotRidingSheet } from './NotRiding'
import { useQuery } from '@tanstack/react-query'
import { Bus, CalendarOff, Phone, UserCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useStudentBus } from '@edforge/api-client/hooks'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import {
  EmptyState,
  ErrorState,
  LiveCard,
  LiveCrew,
  LiveDay,
  LiveHeadline,
  LiveLinks,
  LiveSection,
  LiveSkeleton,
  LiveSplit,
  LiveStops,
  LiveSwitch,
  NoAccess,
  OfflineLine,
  useIsPhone,
  useOnlineStatus,
  PageSchoolLine,
  type LiveMoment,
  type LiveStop,
} from '@edforge/ui'
import { apiGet } from '../../lib/api'
import { useAppStore } from '../../stores/app.store'
import { useSettings } from '../../lib/shell-context'
import { useParentChildren } from '../../hooks/useParentChildren'
import { busPhase, busStops, directionOf, lateBy, minutesUntil } from '../../lib/child-bus/child-bus'
import type { BusView } from '../../lib/child-bus/bus-view'
import { schoolPhone, type SchoolPhones } from '../../lib/child-bus/school-phone'

const REFRESH_MS = 15_000

// touch: is emitted after phone:, so the phone values are chosen in code.

function Head({ title, sub }: { title: string; sub?: string }) {
  const phone = useIsPhone()
  return (
    <header className="mb-5">
      <h1 className={phone ? 'm-0' : 'm-0 touch:text-2xl touch:leading-tight'}>{title}</h1>
      <PageSchoolLine className="[&>button]:mt-2.75" />
      {sub && <p className={phone ? 'm-0 mt-3.5 text-phone-subhead leading-5.5' : 'm-0 mt-1 text-sm leading-5'}>{sub}</p>}
    </header>
  )
}

function ChildBus() {
  const { t, i18n } = useTranslation('portal')
  const { studentId } = useParams({ strict: false }) as { studentId?: string }
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const family = useParentChildren()
  const own = family.children.find((c) => c.studentId === studentId)
  const read = useStudentBus(schoolId, own?.studentId, { canRead: family.isParent, role: 'Parent' })
  const online = useOnlineStatus()
  const phone = useIsPhone()
  const { isOn } = useFeatureSwitches()
  const pad = 'pt-2'
  const [sayingNotRiding, setSayingNotRiding] = useState(false)
  useFramePage()
  // A page reached from Today: the phone dock is Back and Search, no places.
  useDockPlace({ shape: 'record', kind: 'Student', back: { label: t('childBus.back'), href: '/home' } })

  const profile = useQuery({
    queryKey: schoolProfileKey(schoolId),
    queryFn: () => apiGet<SchoolPhones>(`/schools/${schoolId}`),
    enabled: !!schoolId && !!own,
    staleTime: 5 * 60 * 1000,
  })
  const call = schoolPhone(profile.data)

  // Instants read on the school's clock; timetable times ("08:12") are already school wall times.
  const timeZone = useSettings().timezone || undefined
  const clock = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' }), [i18n.language])
  const instant = useMemo(() => new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }), [i18n.language, timeZone])
  const at = (iso?: string) => (iso ? instant.format(new Date(iso)) : undefined)
  const atClock = (hhmm?: string) => {
    if (!hhmm) return undefined
    const [h, m] = hhmm.split(':').map(Number)
    return clock.format(new Date(2000, 0, 1, h, m))
  }

  // The stop line writes times bare ("8:12"), as the frame does.
  const stopClock = (hhmm?: string) => {
    if (!hhmm) return undefined
    const [h, m] = hhmm.split(':').map(Number)
    return clock
      .formatToParts(new Date(2000, 0, 1, h, m))
      .filter((p) => p.type !== 'dayPeriod')
      .map((p) => p.value)
      .join('')
      .trim()
  }

  const [readAt, setReadAt] = useState<Date>()
  useEffect(() => {
    if (read.data) setReadAt(new Date())
  }, [read.data])

  // A parent may sit on this page: read again, so got on, got off and the trip ending arrive.
  const { refetch } = read
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!own || !family.isParent) return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      setTick((n) => n + 1)
      refetch()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [own, family.isParent, refetch])

  const name = own?.firstName
  const title = name ? t('childBus.title', { name }) : t('childBus.titleNone')

  if (!schoolId) return null
  if (family.isLoading || (own && read.state === 'loading')) {
    return (
      <div className={pad} aria-busy="true">
        <Head title={title} />
        <LiveSkeleton />
      </div>
    )
  }
  if (!family.isParent || !own || read.state === 'off' || read.state === 'refused') {
    return <NoAccess page={t('childBus.titleNone')} title={t('childBus.noAccess')} who={t('childBus.noAccessWho')} />
  }
  if (read.state !== 'ready' || !read.data) {
    return (
      <div className={pad}>
        <Head title={title} />
        <ErrorState size="card" title={t('childBus.error')} onRetry={read.refetch} />
      </div>
    )
  }

  const bus = read.data.bus as BusView | null
  if (!bus) {
    return (
      <div className={pad}>
        <Head title={title} />
        <EmptyState
          size="card"
          icon={<Bus aria-hidden="true" />}
          title={t('childBus.noBus', { name })}
          description={t('childBus.noBusLine')}
          action={call ? <a href={`tel:${call}`} className="ef-btn filled">{t('childBus.noBusCall')}</a> : undefined}
          className="max-w-160"
        />
      </div>
    )
  }

  const now = new Date()
  const direction = directionOf(bus, now, timeZone)
  const rows = busStops(bus, direction)
  const myStop = rows.find((r) => r.mine)
  const started = bus.trip ? Date.parse(bus.trip.startedAt) : NaN
  const phase = busPhase(bus, !Number.isNaN(started) && now.getTime() >= started)
  const running = phase.kind === 'running'
  // The child's ride is over: the stop line has nothing left to say to the parent.
  const off = running && !!phase.droppedAt

  // Learned times and delay count only while the trip's position is fresh: an old one is never read as live.
  const live = running && !phase.stale && online
  const tripStop = (stopId: string) => (running ? bus.trip?.stops?.find((s) => s.stopId === stopId) : undefined)
  const myTripStop = myStop && tripStop(myStop.stopId)
  const minutes = live && !phase.boardedAt && !phase.droppedAt && !myTripStop?.reachedAt ? minutesUntil(myTripStop?.expectedAt, now) : undefined
  const late = live && !phase.droppedAt ? lateBy(bus.trip) : undefined
  const crew = running ? bus.crew : undefined
  const busLabel = crew?.busLabel ?? bus.bus?.label
  // An instant as the school's "HH:MM", the shape the timetable uses.
  function wallClock(iso: string) {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso))
  }

  const stopLine = myStop?.time
    ? t('childBus.atStop', { stop: myStop.name, time: atClock(myStop.time) })
    : myStop
      ? t('childBus.atStopNoTime', { stop: myStop.name })
      : undefined
  const line = !running
    ? stopLine
    : phase.droppedAt
      ? t('childBus.gotOff', { name, time: at(phase.droppedAt) })
      : phase.boardedAt
        ? t('childBus.gotOn', { name, time: at(phase.boardedAt) })
        : phase.stale
          ? phase.asOf
            ? t('childBus.lastUpdate', { time: at(phase.asOf) })
            : t('childBus.noFix')
          : stopLine
  const fresh = running && !phase.stale && online && phase.asOf ? t('childBus.asOf', { time: at(phase.asOf) }) : undefined

  const others = family.children.filter((c) => c.schoolId === schoolId || !c.schoolId)
  const top = (
    <>
      {others.length > 1 && (
        <LiveSwitch
          label={t('childBus.child')}
          value={own.studentId}
          onChange={(id) => navigate({ to: '/home/bus/$studentId', params: { studentId: id } })}
          options={others.map((c) => ({ key: c.studentId, face: { id: c.studentId, name: [c.firstName, c.lastName].filter(Boolean).join(' ') }, label: c.firstName }))}
        />
      )}
      {!online && readAt && <OfflineLine offline asOf={instant.format(readAt)} className="mb-2" />}
      <LiveHeadline big={off ? t('childBus.offBus') : minutes ? t('childBus.minutes', { count: minutes }) : running ? t('childBus.onTheWay') : t('childBus.idle')} line={late ? [t('childBus.late', { count: late }), line].filter(Boolean).join(' ') : line} fresh={fresh} stale={running && (phase.stale || !online)} />
    </>
  )

  const stopsLabel = direction === 'to_school' ? t('childBus.stopsMorning') : t('childBus.stopsAfternoon')
  const liveStops: LiveStop[] = rows.map((r) => {
    const passed = tripStop(r.stopId)
    const learned = passed?.reachedAt ?? passed?.expectedAt
    return {
      key: r.stopId,
      name: r.mine ? t('childBus.yourStop', { stop: r.name }) : r.name,
      time: stopClock(learned ? wallClock(learned) : r.time),
      state: passed?.reachedAt ? (passed.leftAt ? 'done' : 'bus') : r.mine ? 'mine' : 'next',
    }
  })
  const stops = <LiveStops label={stopsLabel} stops={liveStops} />
  const footnote = <p className="m-0 mt-2 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{t(rows.some((r) => tripStop(r.stopId)?.expectedAt) ? 'childBus.learned' : 'childBus.timetable')}</p>

  const pickup = bus.stops.find((s) => s.stopId === bus.pickupStopId)?.name ?? ''
  const drop = bus.stops.find((s) => s.stopId === bus.dropStopId)?.name ?? ''
  const moments: LiveMoment[] = running
    ? [
        ...(phase.boardedAt ? [{ key: 'on', time: at(phase.boardedAt)!, title: t('childBus.momentOn', { stop: pickup }), detail: t('childBus.momentDetail'), icon: <Bus aria-hidden="true" /> }] : []),
        ...(phase.droppedAt ? [{ key: 'off', time: at(phase.droppedAt)!, title: t('childBus.momentOff', { stop: drop }), detail: t('childBus.momentDetail'), icon: <Bus aria-hidden="true" /> }] : []),
      ]
    : []
  const soFar = moments.length > 0 && (
    <LiveSection title={t('childBus.soFar')}>
      <LiveDay label={t('childBus.soFar')} moments={moments} />
    </LiveSection>
  )
  const names = [crew?.driverFirstName, crew?.aideFirstName].filter((n): n is string => !!n)
  const crewLine = crew?.driverFirstName && !off && (
    <LiveCrew
      className="mt-4"
      faces={names.map((n) => ({ id: n, name: n }))}
      title={crew.aideFirstName ? t('childBus.crewBoth', { driver: crew.driverFirstName, aide: crew.aideFirstName }) : t('childBus.crewDriver', { driver: crew.driverFirstName })}
      plate={crew.plate}
      rest={crew.busColour ? t('childBus.colour', { colour: crew.busColour }) : undefined}
    />
  )
  const planChanges = isOn('acadTransportPlanChanges')
  // The driver reads the notice from the crew's own list, which this switch serves.
  const sayNotRiding = planChanges && isOn('acadBusAides')
  const collect = planChanges && isOn('acadCollectors')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const notRiding = planChanges && bus.notRiding && bus.notRiding.length > 0 && <NotRidingNotices schoolId={schoolId} studentId={own.studentId} name={own.firstName} entries={bus.notRiding} today={today} onChanged={refetch} />
  const sheet = sayNotRiding && (
    <NotRidingSheet key={own.studentId} open={sayingNotRiding} onClose={() => setSayingNotRiding(false)} schoolId={schoolId} studentId={own.studentId} name={own.firstName} today={today} morningStop={pickup} afternoonStop={drop} onSent={refetch} />
  )
  const linkList = [
    ...(sayNotRiding ? [{ key: 'not-riding', icon: <CalendarOff aria-hidden="true" />, title: t('notRiding.page'), sub: t('notRiding.linkSub'), onPress: () => setSayingNotRiding(true) }] : []),
    ...(collect ? [{ key: 'collect', icon: <UserCheck aria-hidden="true" />, title: t('collect.page'), sub: t('collect.linkSub'), onPress: () => void navigate({ to: '/home/bus/$studentId', params: { studentId: own.studentId }, search: { collect: true } }) }] : []),
    ...(running && phase.stale && call ? [{ key: 'call', icon: <Phone aria-hidden="true" />, title: t('childBus.call'), sub: t('childBus.callSub'), href: `tel:${call}` }] : []),
  ]
  const links = linkList.length > 0 && <LiveLinks links={linkList} />

  const myName = direction === 'to_school' ? pickup : drop
  const sub = myName ? [busLabel, t('childBus.sub', { stop: myName })].filter(Boolean).join(' · ') : busLabel
  const head = <Head title={title} sub={sub} />
  if (phone) {
    return (
      <div className={pad}>
        {head}
        {notRiding}
        {top}
        {!off && stops}
        {!off && footnote}
        {crewLine}
        {soFar && <div className="mt-4">{soFar}</div>}
        {links && <div className="mt-4">{links}</div>}
        {sheet}
      </div>
    )
  }
  const side = (!off && soFar) || links ? (
    <>
      {!off && soFar}
      {links}
    </>
  ) : undefined
  return (
    <div className={pad}>
      {head}
      {notRiding}
      <LiveSplit
        main={
          off ? (
            <>
              {top}
              {soFar}
            </>
          ) : (
            <LiveCard>
              {top}
              {stops}
              {footnote}
              {crewLine}
            </LiveCard>
          )
        }
        side={side}
      />
      {sheet}
    </div>
  )
}

/** Behind acadBusPages: switched off, the address goes home. */
export default function ChildBusPage() {
  const on = useAcadFlag('acadBusPages')
  const { status } = useFeatureSwitches()
  const { collect } = useSearch({ strict: false }) as { collect?: boolean }
  if (on) return collect ? <CollectPage /> : <ChildBus />
  // The school's switches are still on their way: a deep link waits for the answer.
  return status === 'loading' ? <LiveSkeleton /> : <Navigate to="/home" replace />
}
