/**
 * `/drive` (#1370): the school bus driver's phone page. Consent to share the
 * position, start a trip on a route, keep sending while it runs, end it.
 * Coordinates are never shown or logged here; the page says only that the
 * position is going out and when it last did.
 */
import { useState } from 'react'
import { Bus, LocateOff, MapPin, WifiOff } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, RadioGroup } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { defaultDirection, type Direction } from './drive-model'
import { useDrive } from './useDrive'

const CARD = 'rounded-2xl border border-border bg-card p-5'
const MUTED = 'text-sm text-muted-foreground'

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

  const withdrawBlock = (
    <div className="border-t border-border pt-4">
      {confirmWithdraw ? (
        <div className="space-y-3">
          <p className="text-sm">{t('drive.withdrawConfirm', 'Stop sharing? A trip that is running ends at once.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setConfirmWithdraw(false)}>
              {t('drive.keepSharing', 'Keep sharing')}
            </Button>
            <Button
              variant="danger"
              isLoading={drive.busy}
              onClick={() => {
                void drive.withdraw()
                setConfirmWithdraw(false)
              }}
            >
              {t('drive.withdraw', 'Stop sharing')}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" className="w-full" onClick={() => setConfirmWithdraw(true)}>
          {t('drive.withdrawOpen', 'Stop sharing my position')}
        </Button>
      )}
    </div>
  )
  const endedNote = drive.ended ? (
    <p className="rounded-xl bg-muted p-3 text-sm" role="status">
      {drive.ended === 'self'
        ? t('drive.endedSelf', 'Trip ended. Your position is no longer shared.')
        : drive.ended === 'withdrawn'
          ? t('drive.endedWithdrawn', 'Sharing is off and your trip has ended.')
          : t('drive.endedTaken', 'This trip has ended. Another driver may have taken over the route.')}
    </p>
  ) : null

  let body
  if (drive.switchesLoading || drive.loading) {
    body = <p className={`${CARD} ${MUTED}`}>{t('drive.loading', 'Loading')}</p>
  } else if (!drive.featuresOn) {
    body = (
      <section className={CARD}>
        <h2 className="text-lg font-semibold">{t('drive.offTitle', 'Bus tracking is not on')}</h2>
        <p className={`mt-2 ${MUTED}`}>{t('drive.offNote', 'Your school has not turned on bus tracking. Ask the school office.')}</p>
      </section>
    )
  } else if (drive.refused) {
    body = (
      <section className={CARD}>
        <h2 className="text-lg font-semibold">{t('drive.refusedTitle', 'This page is for bus drivers')}</h2>
        <p className={`mt-2 ${MUTED}`}>{t('drive.refusedNote', 'Your account does not have access. Ask the school office.')}</p>
      </section>
    )
  } else if (drive.failed) {
    body = (
      <section className={CARD}>
        <h2 className="text-lg font-semibold">{t('drive.failedTitle', 'Could not load')}</h2>
        <p className={`mt-2 ${MUTED}`}>{t('drive.failedNote', 'Check your connection and open this page again.')}</p>
      </section>
    )
  } else if (drive.run) {
    body = (
      <section className={`${CARD} space-y-4`} aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]">
            <Bus className="size-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-semibold">{t('drive.running', 'Trip running')}</h2>
            <p className={MUTED}>
              {routeName(drive.run.routeId)} ·{' '}
              {drive.run.direction === 'to_school' ? t('drive.toSchool', 'To school') : t('drive.fromSchool', 'From school')}
            </p>
          </div>
        </div>
        <p className="text-sm">
          {drive.lastSentAt === null
            ? t('drive.sendingFirst', 'Sending your position')
            : t('drive.lastSent', 'Position sent at {{time}}', {
                time: timeOf(drive.lastSentAt, language),
              })}
        </p>
        {drive.notice === 'offline' ? (
          <p className="flex items-center gap-2 text-sm text-[rgb(var(--state-warning-fg))]">
            <WifiOff className="size-4" aria-hidden="true" />
            {t('drive.offline', 'No connection. Your position is held and sent when it returns.')}
          </p>
        ) : null}
        {drive.place === 'denied' || drive.place === 'unavailable' ? (
          <p className="flex items-center gap-2 text-sm text-[rgb(var(--state-danger-fg))]">
            <LocateOff className="size-4" aria-hidden="true" />
            {drive.place === 'denied'
              ? t('drive.placeDeniedRunning', 'Location is off for this page. Turn it on in your phone settings.')
              : t('drive.placeLost', 'Your phone cannot find its position right now.')}
          </p>
        ) : null}
        <p className={MUTED}>{t('drive.keepOpen', 'Keep this screen open. Sending pauses if the phone locks or you switch apps.')}</p>
        <Button size="lg" variant="danger" className="w-full" onClick={() => void drive.finish()} isLoading={drive.busy}>
          {t('drive.end', 'End trip')}
        </Button>
        {withdrawBlock}
      </section>
    )
  } else if (!drive.granted) {
    body = (
      <section className={`${CARD} space-y-4`}>
        {endedNote}
        <h2 className="text-lg font-semibold">{t('drive.consentTitle', 'Share the bus position')}</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>{t('drive.consent1', 'Your phone shares its position only while a trip you started is running.')}</li>
          <li>
            {t('drive.consent2', 'Families of children on your route see where the bus is, and school staff see the school’s buses.')}
          </li>
          <li>{t('drive.consent3', 'Only the latest position is kept. There is no history, and it is deleted when the trip ends.')}</li>
          <li>{t('drive.consent4', 'You can stop at any time. Withdrawing ends your trip at once.')}</li>
        </ul>
        <Button size="lg" className="w-full" onClick={drive.agree} isLoading={drive.agreeing}>
          {t('drive.agree', 'I agree')}
        </Button>
      </section>
    )
  } else {
    body = (
      <section className={`${CARD} space-y-4`}>
        {endedNote}
        <h2 className="text-lg font-semibold">{t('drive.startTitle', 'Start a trip')}</h2>
        {drive.routes.length === 0 ? (
          <p className={MUTED}>{t('drive.noRoutes', 'There are no routes at this school yet.')}</p>
        ) : (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t('drive.route', 'Route')}</legend>
              <RadioGroup
                aria-label={t('drive.route', 'Route')}
                options={drive.routes.map((route) => ({ value: route.routeId, label: route.name }))}
                value={chosen ?? undefined}
                onChange={setRouteId}
                variant="card"
              />
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t('drive.direction', 'Direction')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['to_school', 'from_school'] as const).map((value) => (
                  <Button
                    key={value}
                    variant={direction === value ? 'primary' : 'outline'}
                    aria-pressed={direction === value}
                    onClick={() => setDirection(value)}
                  >
                    {value === 'to_school' ? t('drive.toSchool', 'To school') : t('drive.fromSchool', 'From school')}
                  </Button>
                ))}
              </div>
            </fieldset>
            {drive.place === 'denied' ? (
              <p className="flex items-start gap-2 text-sm text-[rgb(var(--state-danger-fg))]" role="alert">
                <LocateOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t(
                  'drive.placeDenied',
                  'Location is off for this page, so the trip cannot start. Turn it on in your phone settings, then try again.',
                )}
              </p>
            ) : null}
            {drive.place === 'unavailable' ? (
              <p className="flex items-start gap-2 text-sm text-[rgb(var(--state-danger-fg))]" role="alert">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('drive.placeUnavailable', 'Your phone could not find its position. Go outside or turn on location, then try again.')}
              </p>
            ) : null}
            {drive.notice ? (
              <p className="text-sm text-[rgb(var(--state-danger-fg))]" role="alert">
                {drive.notice === 'not-driver'
                  ? t('drive.noticeNotDriver', 'You are not the driver of this route.')
                  : drive.notice === 'running'
                    ? t('drive.noticeRunning', 'A trip is already running on this route.')
                    : drive.notice === 'offline'
                      ? t('drive.noticeOffline', 'No connection. Try again when it returns.')
                      : t('drive.noticeFailed', 'The trip did not start. Try again.')}
              </p>
            ) : null}
            <Button
              size="lg"
              className="w-full"
              disabled={!chosen}
              isLoading={drive.busy}
              onClick={() => chosen && void drive.start(chosen, direction)}
            >
              {t('drive.start', 'Start trip')}
            </Button>
          </>
        )}
        {withdrawBlock}
      </section>
    )
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-md space-y-4 p-4">
      <h1 className="text-2xl font-semibold">{t('drive.title', 'Drive')}</h1>
      {body}
    </main>
  )
}
