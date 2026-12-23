/**
 * Live golden page (S1-layouts): the Live kit as the locked
 * `people/transport/driver-trip` and `people/transport/parent-bus` frames draw
 * it, Bus 2 on the Mill Creek route at Alder Ridge School on Wed Feb 10, 2027.
 * `?view=drive` (default) is Robert Turner's drive mode; `?view=bus` is Ethan's
 * bus as his parent sees it. `?state=` picks the frame.
 */
import { useEffect, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { Bus, CalendarOff, CircleCheck, Clock, Navigation, Phone, Route, School, UserCheck } from 'lucide-react'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import {
  EmptyState,
  LiveNotice,
  LiveActions,
  LiveCard,
  LiveCrew,
  LiveDay,
  LiveHeadline,
  LiveLinks,
  LiveLockScreen,
  LiveSection,
  LiveSign,
  LiveSkeleton,
  LiveSplit,
  LiveStops,
  LiveSwitch,
  OfflineLine,
  showHigToast,
  useIsPhone,
} from '@edforge/ui'
import { ANNA, BEFORE, BUS_STATES, DRIVE_STATES, ETHAN, MAYA, ROBERT, STOP_PHOTO, WALTER, ethan, morning, type BusState, type DriveState } from './trip'

// touch: is emitted after phone:, so the phone values are chosen in code.
const padFor = (phone: boolean) => (phone ? 'px-4 pt-2' : 'px-8 pt-2 touch:px-6')
const nothing = () => undefined

function Head({ title, sub }: { title: string; sub: string }) {
  const phone = useIsPhone()
  return (
    <header className="mb-5">
      <h1 className={phone ? 'm-0' : 'm-0 touch:text-2xl'}>{title}</h1>
      <p className={phone ? 'm-0 mt-3.5 text-phone-subhead leading-5.5' : 'm-0 mt-1 text-sm leading-5'}>{sub}</p>
    </header>
  )
}

function Drive({ state }: { state: DriveState }) {
  const phone = useIsPhone()
  const pad = padFor(phone)
  const moving = !['before', 'done', 'empty'].includes(state)
  useEffect(() => {
    if (!phone || !moving) return
    const handle = publishPhoneChrome({ title: 'Morning trip', hideTabBar: true })
    return () => handle.release()
  }, [phone, moving])
  useEffect(() => {
    if (state === 'done') showHigToast({ message: 'Trip done at 8:56 AM. Walter checked the bus empty.' })
  }, [state])

  if (state === 'loading') {
    return (
      <div className={pad} aria-busy="true">
        <Head title="Morning trip" sub="Bus 2 · Mill Creek · Walter helps" />
        <LiveSkeleton />
      </div>
    )
  }
  if (state === 'done') {
    return (
      <div className={pad}>
        <Head title="Morning trip" sub="Bus 2 · Mill Creek · Walter helps" />
        <EmptyState size="card" icon={<CircleCheck aria-hidden="true" />} title="Everyone is at school" description="The afternoon trip leaves the east gate at 4:10 PM. Location is off until then." className="max-w-160" />
      </div>
    )
  }
  if (state === 'empty') {
    return (
      <div className={pad}>
        <Head title="Trip" sub="Bus 2 · Mill Creek" />
        <h2 className="ef-display m-0 mb-5 text-2xl leading-8 font-[650]">School is closed today for snow, so Bus 2 doesn’t run.</h2>
        <LiveSection title="Next trip" footnote="Location stays off until that trip starts.">
          <LiveLinks links={[{ key: 'next', icon: <Route aria-hidden="true" />, title: 'Thu, Feb 11 · 7:45 AM', sub: 'Mill Creek route · first stop Mill Creek bus stop', href: '#route' }]} />
        </LiveSection>
      </div>
    )
  }
  if (state === 'before') {
    const main = (
      <>
        <LiveCrew faces={[ROBERT, WALTER]} title="You drive, Walter helps" plate="SBX 4417" className="mb-4" />
        <LiveSign kicker="Walter checked the bus at 7:40 AM" title="Leave 7:45 AM" meta="Mill Creek bus stop · 6 stops · 29 children" />
        <button type="button" className="ef-btn filled touch mt-4 min-h-16 w-full text-phone-title3">
          <Navigation aria-hidden="true" />
          Start trip
        </button>
        <p className="m-0 mt-1.5 text-center text-xs leading-4 text-[rgb(var(--text-tertiary))]">Your location is sent only during the trip.</p>
      </>
    )
    return (
      <div className={pad}>
        <Head title="Morning trip" sub="Bus 2 · Mill Creek · Walter helps" />
        <LiveSplit
          main={main}
          sideOnPhone={false}
          side={
            <LiveSection title="This morning’s stops">
              <LiveStops card label="This morning’s stops" stops={BEFORE} />
            </LiveSection>
          }
        />
      </div>
    )
  }

  const stopped = state === 'stopped'
  const stand = state === 'stand-in'
  const landmark = 'In front of the Grace Church, by the cell tower. Children wait on the church steps.'
  const main = (
    <>
      {state === 'offline' && <LiveNotice>Your phone lost signal. Walter’s phone is sending the location.</LiveNotice>}
      {state === 'error' && <LiveNotice tone="error">Location isn’t sending from either phone. Stop taps save and close the trip later.</LiveNotice>}
      {stand && <LiveNotice tone="note" icon={<Route aria-hidden="true" />}>You’re standing in on Bus 2 today. Each stop shows its landmark and photo.</LiveNotice>}
      <LiveSign
        kicker={stopped ? 'Stopped · Walter is boarding' : 'Next stop'}
        title="Mill Creek plaza"
        meta={stopped ? '2 still to get on · then Cedar, 8:33 AM' : '1.3 mi · about 8:24 AM'}
        then={['Then Cedar, 8:33 AM', 'Then Dogwood Drive, 8:44 AM']}
        picture={stand && phone ? STOP_PHOTO : undefined}
        note={
          stopped
            ? { text: 'Bus stopped. Walter taps each child on.', icon: <CircleCheck aria-hidden="true" /> }
            : { text: 'Moving. Taps come back when the bus stops.' }
        }
      >
        {stand && phone && <p className="m-0 mt-3.5 text-phone-body leading-6">{landmark}</p>}
      </LiveSign>
      <LiveActions
        quiet={{ label: 'Delay', icon: <Clock aria-hidden="true" />, onPress: nothing }}
        main={{ label: 'Help', icon: <Phone aria-hidden="true" />, onPress: nothing }}
      />
    </>
  )
  const side = (
    <>
      {stand && (
        <LiveSection title="Mill Creek plaza stop">
          <img src={STOP_PHOTO.src} alt={STOP_PHOTO.alt} className="mb-3 block h-37.5 w-full rounded-[var(--radius-md)] object-cover" />
          <p className="m-0 text-phone-body leading-6 text-[rgb(var(--text-primary))]">{landmark}</p>
        </LiveSection>
      )}
      <LiveSection title="This morning" end="12 min late" footnote="Times are learned from your last ten trips on this road.">
        <LiveStops card label="This morning’s stops" stops={morning(stopped)} />
      </LiveSection>
    </>
  )
  return (
    <div className={pad}>
      <Head title="Morning trip" sub="Bus 2 · Mill Creek · Walter helps" />
      <LiveSplit main={main} side={side} sideOnPhone={false} />
    </div>
  )
}

function ChildBus({ state }: { state: BusState }) {
  const phone = useIsPhone()
  const pad = padFor(phone)
  const [child, setChild] = useState('ethan')
  const head = <Head title="Ethan’s bus" sub="Bus 2 · Mill Creek plaza stop" />
  if (state === 'loading') {
    return (
      <div className={pad} aria-busy="true">
        {head}
        <LiveSkeleton />
      </div>
    )
  }
  if (state === 'no-bus') {
    return (
      <div className={pad}>
        {head}
        <EmptyState
          size="card"
          icon={<Bus aria-hidden="true" />}
          title="Ethan doesn’t ride a school bus"
          description="To ask for one, message the school office. They’ll tell you the nearest stop and the fee."
          action={<button type="button" className="ef-btn filled">Message the office</button>}
          className="max-w-160"
        />
      </div>
    )
  }
  const pm = state === 'afternoon'
  const on = state === 'on-board'
  const late = state === 'late'
  const lost = state === 'error'
  const big = pm ? 'Ethan is with Maya' : on ? 'On the bus' : late ? 'About 20 minutes' : 'About 8 minutes'
  const line = pm
    ? 'Handed to his aunt at Cedar, 4:42 PM. Walter tapped her face.'
    : on
      ? 'Ethan got on at 8:12 AM. School about 8:44 AM.'
      : late
        ? '12 minutes late: traffic at Maple Avenue. Bus 2 now reaches your stop at 8:24 AM.'
        : lost
          ? 'Last update at Maple Avenue, 8:03 AM. Hill roads often lose signal here.'
          : 'Bus 2 reaches Mill Creek plaza at 8:12 AM'
  const fresh = lost || state === 'offline' ? undefined : `As of ${pm ? '4:42 PM' : on ? '8:13 AM' : '8:04 AM'}`
  const top = (
    <>
      {state === 'two-children' && (
        <LiveSwitch
          label="Child"
          value={child}
          onChange={setChild}
          options={[
            { key: 'ethan', face: ETHAN, label: 'Ethan · Bus 2' },
            { key: 'anna', face: ANNA, label: 'Anna · Bus 1' },
          ]}
        />
      )}
      {state === 'offline' && <OfflineLine offline asOf="8:03 AM" className="mb-2" />}
      <LiveHeadline big={big} line={line} fresh={fresh} stale={lost} />
    </>
  )
  const stops = pm ? null : <LiveStops label="Bus 2 stops this morning" stops={ethan(state)} />
  const crew = <LiveCrew faces={[ROBERT, WALTER]} title="Robert drives, Walter helps" plate="SBX 4417" rest="yellow bus" />
  const links = (
    <LiveLinks
      footnote={<a href="#map" className="font-medium text-[rgb(var(--tint))] no-underline">Show the bus on a map</a>}
      links={[
        ...(lost ? [{ key: 'call', icon: <Phone aria-hidden="true" />, title: 'Call the school office', sub: 'They can reach Walter on the bus', href: '#call' }] : []),
        { key: 'not', icon: <CalendarOff aria-hidden="true" />, title: 'Not riding', sub: 'This morning, this afternoon, or some days', onPress: nothing },
        { key: 'else', icon: <UserCheck aria-hidden="true" />, title: 'Someone else collects', sub: 'From Ethan’s list, or a new person with a photo', href: '#someone-else' },
      ]}
    />
  )
  const day = [
    { key: 'on', time: '8:12 AM', title: 'Got on Bus 2 at Mill Creek plaza', detail: 'Seen by Walter', face: WALTER },
    { key: 'school', time: '8:56 AM', title: 'At school', detail: 'The bus was checked empty at 8:58 AM', icon: <School aria-hidden="true" /> },
    { key: 'class', time: '10:02 AM', title: 'Present in Grade 8 B', detail: 'Bus and class agree', icon: <CircleCheck aria-hidden="true" /> },
    { key: 'maya', time: '4:42 PM', title: 'Handed to Maya at Cedar', detail: 'You added her for today at 11:02 AM', face: MAYA },
  ]
  const lock = (
    <LiveSection title="On your lock screen" footnote="From 10 minutes before your stop until Ethan is handed on.">
      <LiveLockScreen app="EdForge · Bus 2" corner="Ethan" title="8 min to Mill Creek plaza" time="8:12" track={{ count: 5, at: 1.5, mine: 3 }} />
    </LiveSection>
  )
  const soFar = (
    <LiveSection title="Today so far">
      <LiveDay label="Today so far" moments={day.slice(0, 1)} />
    </LiveSection>
  )

  if (pm) {
    const wed = (
      <LiveSection title="Ethan’s Wednesday">
        <LiveDay label="Ethan’s Wednesday" moments={day} />
      </LiveSection>
    )
    return (
      <div className={pad}>
        {head}
        {top}
        <LiveSplit
          main={wed}
          side={
            phone ? (
              crew
            ) : (
              <>
                <LiveSection title="On your lock screen">
                  <LiveLockScreen app="EdForge · Bus 2" corner="4:42 PM" title="Ethan is with Maya at Cedar" />
                </LiveSection>
                <LiveSection title="This afternoon’s crew">{crew}</LiveSection>
                {links}
              </>
            )
          }
        />
      </div>
    )
  }
  if (phone) {
    return (
      <div className={pad}>
        {head}
        {top}
        {stops}
        <div className="mt-4">{crew}</div>
        {on && soFar}
        {links}
      </div>
    )
  }
  return (
    <div className={pad}>
      {head}
      <LiveSplit
        main={
          <LiveCard>
            {top}
            {stops}
          </LiveCard>
        }
        side={
          <>
            <LiveSection title="Today’s crew">{crew}</LiveSection>
            {links}
            {on ? soFar : lock}
          </>
        }
      />
    </div>
  )
}

export default function LiveGolden() {
  const search = useRouterState({ select: (s) => s.location.search as Record<string, unknown> })
  const raw = String(search.state ?? 'default')
  if (search.view === 'bus') {
    const state = (BUS_STATES as readonly string[]).includes(raw) ? (raw as BusState) : 'default'
    return <ChildBus state={state} />
  }
  const state = (DRIVE_STATES as readonly string[]).includes(raw) ? (raw as DriveState) : 'default'
  return <Drive state={state} />
}
