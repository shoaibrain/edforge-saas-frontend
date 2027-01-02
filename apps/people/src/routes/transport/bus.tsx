/**
 * One bus read like a contact card (people/transport/bus): what needs someone,
 * today's two trips, the crew, the papers, the bus.
 *
 * Differences from the drawing: a trip that has ended has no line about how it
 * went, so it reads its timetable; there is no screen to edit a bus yet; and a
 * paper's end date is typed, not read off the photo.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Archive, Camera } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useSchoolDocuments, useUpdateBus } from '@edforge/api-client/hooks'
import { useDockOwnsBack, useDockPlace } from '@edforge/config/dock-place'
import { Avatar, LiveNotice, RecordColumns, RecordGroup, RecordMore, RecordRow, useIsPhone } from '@edforge/ui'
import type { TransportRouteResponseDto, TransportVehicleResponseDto, TripViewDto } from '@aibrains/shared-types'
import { duePaper, paperLines, type PaperLine } from '../../lib/care-transport/papers'
import { useStaffDetail } from '../../hooks/useStaff'
import { clock, usePaperWords } from './parts'
import PaperSheet from './PaperSheet'
import { PhoneRoot } from '../../components/care-transport/PhoneRoot'

function CrewRow({ staffId, role }: { staffId: string; role: string }) {
  const { data } = useStaffDetail(staffId)
  const navigate = useNavigate()
  const name = data ? `${data.firstName} ${data.lastSurname}` : ''
  return (
    <RecordRow
      lead={<Avatar decorative name={name} size="md" />}
      title={<span data-clarity-mask="true">{name}</span>}
      sub={role}
      href={`/people/staff/${staffId}`}
      onPress={() => void navigate({ href: `/people/staff/${staffId}` })}
    />
  )
}

interface Props {
  schoolId: string
  bus: TransportVehicleResponseDto
  route: TransportRouteResponseDto | undefined
  trip: TripViewDto | undefined
  /** The live read answered: without it, a bus with no trip is not known to be in. */
  liveKnown: boolean
  manage: boolean
  back: () => void
}

export default function BusCard({ schoolId, bus, route, trip, liveKnown, manage, back }: Props) {
  const { t } = useTranslation('people')
  const today = useSchoolToday()
  const date = useSchoolDate()
  const words = usePaperWords()
  const navigate = useNavigate()
  const inDock = useDockOwnsBack()
  const phone = useIsPhone()
  const update = useUpdateBus(schoolId, bus.vehicleId)
  const papers = useSchoolDocuments(schoolId, { vehicleId: bus.vehicleId })
  const [asking, setAsking] = useState(false)
  const [open, setOpen] = useState<PaperLine>()
  const [added, setAdded] = useState<string>()

  const lines = papers.state === 'ready' ? paperLines(papers.data?.items ?? [], today) : []
  const due = duePaper(lines)
  const next = manage && due ? () => setOpen(due) : undefined
  const more = manage ? [{ label: t('buses.retire'), icon: Archive, destructive: true, onPress: () => setAsking(true) }] : []
  useDockPlace({
    shape: 'record',
    kind: 'Bus',
    state: due ? 'inspection-due' : 'default',
    jobs: next ? { 'Add the new inspection': { onPress: next, label: t('papers.addNew', { paper: words.short(due!) }), icon: Camera } } : {},
    more,
    moreLook: 'record',
    back: { label: t('buses.crumb'), onPress: back },
  })

  // "Buses › Bus 2" on iPad and computer: the list and one bus share an address, so the page sends its own trail.
  const place = t('buses.crumb')
  useEffect(() => {
    const send = (detail: object) => window.dispatchEvent(new CustomEvent('edforge:trail', { detail }))
    send({ path: '/people/transport/buses', items: [{ label: place, path: '/people/transport/buses' }, { label: bus.label }] })
    return () => {
      send({})
    }
  }, [place, bus.label])

  const driver = route?.driverStaffId ?? bus.driverStaffId
  const aide = route?.aideStaffId ?? bus.aideStaffId
  const openRoute = route ? () => void navigate({ to: '/transport/routes/$routeId' as never, params: { routeId: route.routeId } as never }) : undefined
  const tripLine = (direction: TripViewDto['direction']) => {
    if (trip?.direction === direction) {
      return [t('buses.onRoad', { time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(trip.startedAt)) }), trip.lateMinutes && trip.lateMinutes > 0 ? t('buses.late', { count: trip.lateMinutes }) : ''].filter(Boolean).join(', ')
    }
    if (!liveKnown) return t('buses.liveUnknown')
    const times = (route?.stops ?? []).map((s) => (direction === 'to_school' ? s.pickupTime : s.dropTime)).filter(Boolean).sort() as string[]
    const riders = route?.ridersByDirection?.[direction] ?? route?.riderCount ?? 0
    return times.length ? t(direction === 'to_school' ? 'buses.leaves' : 'buses.leavesSchool', { time: clock(times[0]), count: riders }) : t('buses.notOut')
  }
  const retire = async () => {
    try {
      await update.mutateAsync({ isActive: false, version: bus.version })
      back()
    } catch {
      setAsking(false)
    }
  }

  const start = (
    <>
      {next && due && (
        <RecordGroup heading={t('buses.attention')} tone="now">
          <RecordRow
            title={due.state === 'expired' ? words.say(due) : t('papers.runsOut', { paper: words.name(due), date: date.format(due.doc!.expiresOn!, 'monthDay') })}
            sub={t(due.state === 'expired' ? 'papers.shouldNotRun' : 'papers.addWhenItComes', { count: due.days ?? 0 })}
            subTone={due.state === 'expired' ? 'danger' : 'warn'}
            onPress={next}
          />
        </RecordGroup>
      )}
      <RecordGroup heading={t('buses.today')}>
        {route ? (
          <>
            <RecordRow title={t('buses.morningTrip')} sub={tripLine('to_school')} onPress={openRoute} />
            <RecordRow title={t('buses.afternoonTrip')} sub={tripLine('from_school')} onPress={openRoute} />
          </>
        ) : (
          <RecordRow title={t('buses.noRoute')} />
        )}
      </RecordGroup>
      <RecordGroup heading={t('buses.crew')}>
        {driver ? <CrewRow staffId={driver} role={t('buses.driver')} /> : <RecordRow title={t('buses.noDriver')} />}
        {aide && <CrewRow staffId={aide} role={t('buses.aide')} />}
      </RecordGroup>
    </>
  )
  const end = (
    <>
      {papers.state !== 'off' && papers.state !== 'refused' && (
        <RecordGroup heading={t('papers.title')}>
          {papers.state === 'loading' && <RecordRow title={t('papers.loading')} />}
          {papers.state === 'failed' && <RecordRow title={t('papers.error')} sub={t('papers.retry')} onPress={papers.refetch} />}
          {lines.map((line) => (
            <RecordRow
              key={line.kind}
              title={words.name(line)}
              sub={line.state === 'soon' ? t('papers.runsOutLong', { date: date.format(line.doc!.expiresOn!, 'monthDay'), count: line.days ?? 0 }) : words.end(line)}
              subTone={line.state === 'soon' ? 'warn' : line.state === 'expired' ? 'danger' : undefined}
              onPress={line.doc || manage ? () => setOpen(line) : undefined}
            />
          ))}
        </RecordGroup>
      )}
      <RecordGroup heading={t('buses.theBus')} tone="quiet">
        <RecordRow
          title={[bus.busColour, t('buses.seats', { count: bus.seats })].filter(Boolean).join(', ')}
          sub={route?.stops.some((s) => s.pickupTime) && route.stops.some((s) => s.dropTime) ? t('buses.bothWays') : undefined}
        />
      </RecordGroup>
    </>
  )

  return (
    <PhoneRoot title={bus.label}>
    <div className="w-full">
      <header className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          {/* The phone's way back without the dock; wider screens have the trail. */}
          {!inDock && phone && (
            <button type="button" className="ef-btn plain touch -ms-3" onClick={back}>
              {t('buses.title')}
            </button>
          )}
          {!phone && <h1 className="m-0">{bus.label}</h1>}
          <p className="m-0 mt-1 text-phone-subhead leading-5.5 text-text-secondary">
            <span data-clarity-mask="true">{bus.registrationNumber}</span>
            {route && (
              <>
                {' · '}
                <a
                  href={`/people/transport/routes/${route.routeId}`}
                  className="text-tint-ink no-underline"
                  onClick={(e) => {
                    e.preventDefault()
                    openRoute?.()
                  }}
                >
                  {t('buses.routeLink', { route: route.name })}
                </a>
              </>
            )}
          </p>
        </div>
        {!inDock && (
          <div className="flex items-center gap-2">
            {next && due && (
              <button type="button" className="ef-btn filled" onClick={next}>
                <Camera aria-hidden="true" />
                {t('papers.addNew', { paper: words.short(due) })}
              </button>
            )}
            <RecordMore label={t('buses.more', { bus: bus.label })} items={more.map((m) => ({ label: m.label, destructive: true, onSelect: m.onPress }))} />
          </div>
        )}
      </header>
      {added && <LiveNotice tone="note">{t('papers.added', { date: date.format(added, 'medium') })}</LiveNotice>}
      {update.isError && <LiveNotice tone="error">{t('buses.saveFailed')}</LiveNotice>}
      {asking && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-background-secondary p-4">
          <p className="m-0 w-full text-sm">{t('buses.retireAsk', { bus: bus.label })}</p>
          <button type="button" className="ef-btn plain touch" disabled={update.isPending} onClick={() => void retire()}>
            {t('buses.retireYes', { bus: bus.label })}
          </button>
          <button type="button" className="ef-btn plain touch" onClick={() => setAsking(false)}>
            {t('buses.keep')}
          </button>
        </div>
      )}
      <RecordColumns start={start} end={end} />
      {open && (
        <PaperSheet
          schoolId={schoolId}
          vehicleId={bus.vehicleId}
          bus={bus.label}
          line={open}
          manage={manage}
          onClose={() => setOpen(undefined)}
          onAdded={(day) => {
            setAdded(day)
            setOpen(undefined)
          }}
        />
      )}
    </div>
    </PhoneRoot>
  )
}
