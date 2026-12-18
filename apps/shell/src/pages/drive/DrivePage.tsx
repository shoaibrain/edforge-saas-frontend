/**
 * `/drive` (#1370): the school bus driver's page, inside the app shell. One
 * lead: the trip about to leave or running. The route and the direction come
 * from the driver's assignment and the time of day; changing either is a quiet
 * text action. Coordinates are never shown or logged here.
 */
import { useEffect, useState } from 'react'
import { LocateOff, Lock, Navigation, Phone } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, buttonVariants, RadioGroup, Sheet } from '@edforge/ui'
import { useActiveSchool } from '../../lib/shell-context'
import { defaultDirection, type AssignedRoute, type Direction } from './drive-model'
import { useDrive } from './useDrive'

const QUIET = 'text-[rgb(var(--text-secondary))]'
const SIGN = '[&_p]:text-inherit rounded-2xl bg-[rgb(var(--text-primary))] p-5 text-[rgb(var(--background-primary))]'
const TEXT_ACTION = `inline-flex h-11 items-center text-base font-medium ${QUIET}`

function clock(value: string | number | undefined, language: string): string {
  if (value === undefined) return ''
  const date = typeof value === 'number' ? new Date(value) : new Date(`1970-01-01T${value}:00`)
  return new Intl.DateTimeFormat(language.startsWith('ne') ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(date)
}

function useMinutesSince(startedAt: string | undefined): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!startedAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [startedAt])
  return startedAt ? Math.max(0, Math.floor((now - Date.parse(startedAt)) / 60_000)) : 0
}

export function DrivePage() {
  const { t, i18n } = useTranslation('common')
  const { activeSchool, activeSchoolId } = useActiveSchool()
  const drive = useDrive(activeSchoolId)
  const [routeId, setRouteId] = useState<string | null>(null)
  const [direction, setDirection] = useState<Direction>(() => defaultDirection(new Date()))
  const [changing, setChanging] = useState(false)
  const [asking, setAsking] = useState(false)
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const language = i18n.language || 'en'
  const minutes = useMinutesSince(drive.run?.startedAt)

  const directionName = (d: Direction) => (d === 'to_school' ? t('drive.toSchool', 'To school') : t('drive.fromSchool', 'From school'))
  const tripName = (d: Direction) => (d === 'to_school' ? t('drive.morningTrip', 'Morning trip') : t('drive.afternoonTrip', 'Afternoon trip'))
  const route: AssignedRoute | undefined = drive.mine.find((r) => r.routeId === (drive.run?.routeId ?? routeId)) ?? drive.mine[0]
  const shownDirection = drive.run?.direction ?? direction

  const head = (
    <header>
      <h1 className="large-title">{tripName(shownDirection)}</h1>
      {activeSchool?.name ? <p className={`mt-2 text-base ${QUIET}`}>{activeSchool.name}</p> : null}
      {route ? (
        <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-base ${QUIET}`}>
          <span>{[route.name, route.vehicle?.label].filter(Boolean).join(' · ')}</span>
          {route.vehicle ? (
            <span className="rounded-md border border-[rgb(var(--border-primary))] px-1.5 text-sm text-[rgb(var(--text-primary))]">
              {route.vehicle.registrationNumber}
            </span>
          ) : null}
        </p>
      ) : null}
    </header>
  )

  if (drive.switchesLoading || drive.loading) {
    return (
      <main id="main-content" className="mx-auto w-full max-w-md px-4 py-6">
        <p className={`text-base ${QUIET}`}>{t('drive.loading', 'Loading')}</p>
      </main>
    )
  }

  if (!drive.featuresOn || drive.refused || drive.failed || !route) {
    const [title, note] = !drive.featuresOn
      ? [t('drive.offTitle', 'Bus tracking is not on'), t('drive.offNote', 'Your school has not turned on bus tracking. Ask the school office.')]
      : drive.refused
        ? [t('drive.refusedTitle', 'This page is for bus drivers'), t('drive.refusedNote', 'Your account does not have access. Ask the school office.')]
        : drive.failed
          ? [t('drive.failedTitle', 'Could not load'), t('drive.failedNote', 'Check your connection and open this page again.')]
          : [t('drive.noRouteTitle', 'No route yet'), t('drive.noRouteNote', 'No bus route is assigned to you. Ask the school office.')]
    return (
      <main id="main-content" className="mx-auto w-full max-w-md px-4 py-6">
        <h1 className="large-title">{title}</h1>
        <p className={`mt-3 text-base ${QUIET}`}>{note}</p>
      </main>
    )
  }

  const onStart = () => (drive.granted ? void drive.start(route.routeId, direction) : setAsking(true))
  const phone = activeSchool?.phone

  const consent = (
    <Sheet
      open={asking}
      onClose={() => setAsking(false)}
      title={t('drive.consentTitle', 'Share your location during trips')}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            isLoading={drive.agreeing || drive.busy}
            onClick={async () => {
              await drive.agree()
              setAsking(false)
              void drive.start(route.routeId, direction)
            }}
          >
            {t('drive.agreeStart', 'Agree and start')}
          </Button>
          <Button variant="ghost" onClick={() => setAsking(false)}>
            {t('drive.notNow', 'Not now')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-base">
        <p>{t('drive.consent1', 'Families on your route and school staff see where the bus is while a trip runs.')}</p>
        <p>{t('drive.consent2', 'Only the latest position is kept, and it is deleted when the trip ends. You can stop sharing at any time.')}</p>
      </div>
    </Sheet>
  )

  const endedNote = drive.ended ? (
    <p className={`mt-4 text-base ${QUIET}`} role="status">
      {drive.ended === 'self'
        ? t('drive.endedSelf', 'Trip ended. Your location is no longer shared.')
        : drive.ended === 'withdrawn'
          ? t('drive.endedWithdrawn', 'Sharing is off and your trip has ended.')
          : t('drive.endedTaken', 'This trip has ended. Another driver may have taken over the route.')}
    </p>
  ) : null

  if (drive.run) {
    const warn =
      drive.place === 'denied'
        ? t('drive.placeDeniedRunning', 'Location is off for this page. Turn it on in your phone settings.')
        : drive.place === 'unavailable'
          ? t('drive.placeLost', 'Your phone cannot find its location right now.')
          : drive.notice === 'offline'
            ? t('drive.offline', 'No connection. Your location is held and sent when it returns.')
            : null
    return (
      <main id="main-content" className="mx-auto w-full max-w-md px-4 py-6" aria-live="polite">
        {head}
        {warn ? (
          <p className={`mt-4 flex items-start gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] p-3 text-base`}>
            <LocateOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {warn}
          </p>
        ) : null}
        <section className={`mt-4 ${SIGN}`}>
          <p className="text-sm opacity-80">{t('drive.running', 'Trip running')}</p>
          <p className="figure-hero mt-1">{directionName(drive.run.direction)}</p>
          <p className="mt-2 text-lg">{t('drive.runningFor', 'Running {{count}} min', { count: minutes })}</p>
          <p className="mt-6 flex items-start gap-2 text-sm opacity-80">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {drive.lastSentAt === null
              ? t('drive.sendingFirst', 'Sending your location. Sent only during the trip.')
              : t('drive.lastSent', 'Location sent at {{time}}. Sent only during the trip.', { time: clock(drive.lastSentAt, language) })}
          </p>
        </section>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button size="lg" variant="outline" isLoading={drive.busy} onClick={() => void drive.finish()}>
            {t('drive.end', 'End trip')}
          </Button>
          {phone ? (
            <a href={`tel:${phone}`} className={buttonVariants({ size: 'lg' })}>
              <Phone className="size-5" aria-hidden="true" />
              {t('drive.help', 'Call school')}
            </a>
          ) : null}
        </div>
        {consent}
      </main>
    )
  }

  const blocked =
    drive.place === 'denied'
      ? t('drive.placeDeniedShort', 'Turn on location for this page in your phone settings.')
      : drive.place === 'unavailable'
        ? t('drive.placeUnavailableShort', 'Your phone could not find its location. Go outside and try again.')
        : null

  return (
    <main id="main-content" className="mx-auto w-full max-w-md px-4 py-6">
      {head}
      {endedNote}
      {drive.notice && drive.notice !== 'offline' ? (
        <p className="mt-4 text-base text-[rgb(var(--state-danger-fg))]" role="alert">
          {drive.notice === 'not-driver'
            ? t('drive.noticeNotDriver', 'You are not the driver of this route.')
            : drive.notice === 'running'
              ? t('drive.noticeRunning', 'A trip is already running on this route.')
              : t('drive.noticeFailed', 'The trip did not start. Try again.')}
        </p>
      ) : null}
      {blocked ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] p-3 text-base" role="alert">
          <LocateOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('drive.placeBlocked', 'Location is off for this page.')}
        </p>
      ) : null}
      <section className={`mt-4 ${SIGN}`}>
        <p className="figure-hero">{route.leaves ? t('drive.leave', 'Leave {{time}}', { time: clock(route.leaves, language) }) : route.name}</p>
        <p className="mt-2 text-lg">{t('drive.routeFacts', '{{stops}} stops · {{riders}} children', { stops: route.stops, riders: route.riders })}</p>
      </section>
      <Button size="lg" className="mt-4 w-full" disabled={Boolean(blocked) || drive.busy} isLoading={drive.busy} onClick={onStart}>
        <Navigation className="size-5" aria-hidden="true" />
        {t('drive.start', 'Start trip')}
      </Button>
      <p className={`mt-2 text-center text-sm ${QUIET}`}>{blocked ?? t('drive.sentOnly', 'Your location is sent only during the trip.')}</p>

      <div className="mt-6 flex flex-col items-start">
        <button type="button" className={TEXT_ACTION} onClick={() => setDirection(direction === 'to_school' ? 'from_school' : 'to_school')}>
          {direction === 'to_school' ? t('drive.switchFrom', 'Going home instead') : t('drive.switchTo', 'Going to school instead')}
        </button>
        {drive.mine.length > 1 ? (
          <>
            <button type="button" className={TEXT_ACTION} onClick={() => setChanging((v) => !v)}>
              {t('drive.changeRoute', 'Change route')}
            </button>
            {changing ? (
              <RadioGroup
                aria-label={t('drive.route', 'Route')}
                options={drive.mine.map((r) => ({ value: r.routeId, label: r.name }))}
                value={route.routeId}
                onChange={(id) => {
                  setRouteId(id)
                  setChanging(false)
                }}
              />
            ) : null}
          </>
        ) : null}
        {drive.granted ? (
          confirmWithdraw ? (
            <div className="mt-2 space-y-1">
              <p className="text-base">{t('drive.withdrawConfirm', 'Stop sharing? A trip that is running ends at once.')}</p>
              <div className="flex gap-6">
                <button type="button" className={TEXT_ACTION} onClick={() => setConfirmWithdraw(false)}>
                  {t('drive.keepSharing', 'Keep sharing')}
                </button>
                <button
                  type="button"
                  disabled={drive.busy}
                  className="inline-flex h-11 items-center text-base font-medium text-[rgb(var(--state-danger-fg))]"
                  onClick={() => {
                    void drive.withdraw()
                    setConfirmWithdraw(false)
                  }}
                >
                  {t('drive.withdraw', 'Stop sharing')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className={TEXT_ACTION} onClick={() => setConfirmWithdraw(true)}>
              {t('drive.withdrawOpen', 'Stop sharing my location')}
            </button>
          )
        ) : null}
      </div>
      {consent}
    </main>
  )
}
