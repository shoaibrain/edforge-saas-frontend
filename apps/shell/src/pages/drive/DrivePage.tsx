/**
 * `/drive` (#1370): the school bus driver's phone page. One idea: the trip.
 * Consent, start, keep sending, end. It stands outside the app shell, so it
 * has no dock or sidebar. Coordinates are never shown or logged here; the page
 * says only that the position is going out and when it last did.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button, RadioGroup } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { defaultDirection, type Direction } from './drive-model'
import { useDrive } from './useDrive'

const PAGE = 'mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[rgb(var(--background-primary))] px-6 pb-10 pt-16 text-[rgb(var(--text-primary))]'
const QUIET = 'text-[rgb(var(--text-secondary))]'
const WARN = 'text-[rgb(var(--state-warning-fg))]'
const TEXT_ACTION = 'inline-flex h-11 items-center text-base font-medium'
const BAD = 'text-[rgb(var(--state-danger-fg))]'

function timeOf(at: number | null, language: string): string {
  if (at === null) return ''
  return new Intl.DateTimeFormat(language.startsWith('ne') ? 'ne-NP' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(at)
}

export function DrivePage() {
  const { t, i18n } = useTranslation('common')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const drive = useDrive(schoolId)
  const [routeId, setRouteId] = useState<string | null>(null)
  const [direction, setDirection] = useState<Direction>(() => defaultDirection(new Date()))
  const [confirmWithdraw, setConfirmWithdraw] = useState(false)
  const language = i18n.language || 'en'

  const chosen = routeId ?? (drive.routes.length === 1 ? drive.routes[0].routeId : null)
  const routeName = (id: string) => drive.routes.find((r) => r.routeId === id)?.name ?? t('drive.thisRoute', 'This route')
  const directionName = (d: Direction) => (d === 'to_school' ? t('drive.toSchool', 'To school') : t('drive.fromSchool', 'From school'))

  const withdraw = confirmWithdraw ? (
    <div className="mt-4 space-y-2">
      <p className="text-base">{t('drive.withdrawConfirm', 'Stop sharing? A trip that is running ends at once.')}</p>
      <div className="flex gap-6">
        <button type="button" className={`${TEXT_ACTION} ${QUIET}`} onClick={() => setConfirmWithdraw(false)}>
          {t('drive.keepSharing', 'Keep sharing')}
        </button>
        <button
          type="button"
          disabled={drive.busy}
          className={`${TEXT_ACTION} ${BAD}`}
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
    <button type="button" className={`mt-4 self-start ${TEXT_ACTION} ${QUIET}`} onClick={() => setConfirmWithdraw(true)}>
      {t('drive.withdrawOpen', 'Stop sharing my position')}
    </button>
  )

  const endedNote = drive.ended ? (
    <p className={`mt-3 text-base ${QUIET}`} role="status">
      {drive.ended === 'self'
        ? t('drive.endedSelf', 'Trip ended. Your position is no longer shared.')
        : drive.ended === 'withdrawn'
          ? t('drive.endedWithdrawn', 'Sharing is off and your trip has ended.')
          : t('drive.endedTaken', 'This trip has ended. Another driver may have taken over the route.')}
    </p>
  ) : null

  if (drive.switchesLoading || drive.loading) {
    return (
      <main id="main-content" className={PAGE}>
        <p className={`text-base ${QUIET}`}>{t('drive.loading', 'Loading')}</p>
      </main>
    )
  }

  if (!drive.featuresOn || drive.refused || drive.failed) {
    const [title, note] = !drive.featuresOn
      ? [t('drive.offTitle', 'Bus tracking is not on'), t('drive.offNote', 'Your school has not turned on bus tracking. Ask the school office.')]
      : drive.refused
        ? [t('drive.refusedTitle', 'This page is for bus drivers'), t('drive.refusedNote', 'Your account does not have access. Ask the school office.')]
        : [t('drive.failedTitle', 'Could not load'), t('drive.failedNote', 'Check your connection and open this page again.')]
    return (
      <main id="main-content" className={PAGE}>
        <h1 className="large-title">{title}</h1>
        <p className={`mt-3 text-base ${QUIET}`}>{note}</p>
      </main>
    )
  }

  if (drive.run) {
    return (
      <main id="main-content" className={PAGE} aria-live="polite">
        <h1 className="large-title">{t('drive.running', 'Trip running')}</h1>
        <p className={`mt-2 text-base ${QUIET}`}>
          {routeName(drive.run.routeId)} · {directionName(drive.run.direction)}
        </p>
        <p className="figure mt-12">
          {drive.lastSentAt === null
            ? t('drive.sendingFirst', 'Sending your position')
            : t('drive.lastSent', 'Position sent at {{time}}', { time: timeOf(drive.lastSentAt, language) })}
        </p>
        {drive.notice === 'offline' ? (
          <p className={`mt-4 text-base ${WARN}`}>{t('drive.offline', 'No connection. Your position is held and sent when it returns.')}</p>
        ) : null}
        {drive.place === 'denied' ? (
          <p className={`mt-4 text-base ${BAD}`}>{t('drive.placeDeniedRunning', 'Location is off for this page. Turn it on in your phone settings.')}</p>
        ) : null}
        {drive.place === 'unavailable' ? (
          <p className={`mt-4 text-base ${BAD}`}>{t('drive.placeLost', 'Your phone cannot find its position right now.')}</p>
        ) : null}
        <p className={`mt-4 text-base ${QUIET}`}>{t('drive.keepOpen', 'Keep this screen open. Sending pauses if the phone locks or you switch apps.')}</p>
        <div className="mt-auto pt-12">
          <button
            type="button"
            disabled={drive.busy}
            className={`${TEXT_ACTION} h-14 w-full justify-center text-lg ${BAD}`}
            onClick={() => void drive.finish()}
          >
            {t('drive.end', 'End trip')}
          </button>
          {withdraw}
        </div>
      </main>
    )
  }

  if (!drive.granted) {
    return (
      <main id="main-content" className={PAGE}>
        <h1 className="large-title">{t('drive.consentTitle', 'Share the bus position')}</h1>
        {endedNote}
        <div className="mt-8 space-y-4 text-base">
          <p>{t('drive.consent1', 'Your phone shares its position only while a trip you started is running.')}</p>
          <p>{t('drive.consent2', 'Families of children on your route see where the bus is, and school staff see the school’s buses.')}</p>
          <p>{t('drive.consent3', 'Only the latest position is kept. There is no history, and it is deleted when the trip ends.')}</p>
          <p>{t('drive.consent4', 'You can stop at any time. Withdrawing ends your trip at once.')}</p>
        </div>
        <Button size="lg" className="mt-auto w-full" onClick={drive.agree} isLoading={drive.agreeing}>
          {t('drive.agree', 'I agree')}
        </Button>
      </main>
    )
  }

  return (
    <main id="main-content" className={PAGE}>
      <h1 className="large-title">{t('drive.startTitle', 'Start a trip')}</h1>
      {endedNote}
      {drive.routes.length === 0 ? (
        <p className={`mt-3 text-base ${QUIET}`}>{t('drive.noRoutes', 'There are no routes at this school yet.')}</p>
      ) : (
        <>
          <fieldset className="mt-8">
            <legend className={`mb-2 text-sm ${QUIET}`}>{t('drive.route', 'Route')}</legend>
            <RadioGroup
              aria-label={t('drive.route', 'Route')}
              options={drive.routes.map((route) => ({ value: route.routeId, label: route.name }))}
              value={chosen ?? undefined}
              onChange={setRouteId}
            />
          </fieldset>
          <fieldset className="mt-8">
            <legend className={`mb-2 text-sm ${QUIET}`}>{t('drive.direction', 'Direction')}</legend>
            <div className="flex gap-2">
              {(['to_school', 'from_school'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={direction === value}
                  onClick={() => setDirection(value)}
                  className={`h-11 rounded-full px-5 text-base ${direction === value ? 'bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]' : QUIET}`}
                >
                  {directionName(value)}
                </button>
              ))}
            </div>
          </fieldset>
          {drive.place === 'denied' ? (
            <p className={`mt-6 text-base ${BAD}`} role="alert">
              {t('drive.placeDenied', 'Location is off for this page, so the trip cannot start. Turn it on in your phone settings, then try again.')}
            </p>
          ) : null}
          {drive.place === 'unavailable' ? (
            <p className={`mt-6 text-base ${BAD}`} role="alert">
              {t('drive.placeUnavailable', 'Your phone could not find its position. Go outside or turn on location, then try again.')}
            </p>
          ) : null}
          {drive.notice ? (
            <p className={`mt-6 text-base ${BAD}`} role="alert">
              {drive.notice === 'not-driver'
                ? t('drive.noticeNotDriver', 'You are not the driver of this route.')
                : drive.notice === 'running'
                  ? t('drive.noticeRunning', 'A trip is already running on this route.')
                  : drive.notice === 'offline'
                    ? t('drive.noticeOffline', 'No connection. Try again when it returns.')
                    : t('drive.noticeFailed', 'The trip did not start. Try again.')}
            </p>
          ) : null}
        </>
      )}
      <div className="mt-auto flex flex-col pt-12">
        <Button size="lg" className="w-full" disabled={!chosen} isLoading={drive.busy} onClick={() => chosen && void drive.start(chosen, direction)}>
          {t('drive.start', 'Start trip')}
        </Button>
        {withdraw}
      </div>
    </main>
  )
}
