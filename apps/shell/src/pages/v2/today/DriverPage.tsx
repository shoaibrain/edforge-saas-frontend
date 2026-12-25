/**
 * A driver's Today (design: shell/today/driver.html): when they drive next and
 * the first stops of that trip. How this morning went has no read, and neither
 * do the stops' landmarks, so they aren't shown. Drive mode's button shows only
 * where that page is on.
 */
import { BusFront } from 'lucide-react'
import { useMyTrips } from '@edforge/api-client/hooks'
import { ErrorState, OfflineBanner, OverviewBell, OverviewSection, OverviewTask, Skeleton, SkeletonRow, buttonVariants, cn } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { localDigits, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSettings } from '../../../lib/shell-context'
import { longDay } from '../long-day'
import { PageTitle } from '../PageTitle'
import { driverDayOf } from './model/driver-today'
import { clock } from './model/words'
import { useTermName } from './useTermName'

export function DriverPage({ schoolId, href }: { schoolId: string; href: (target: string) => string | null }) {
  useFramePage()
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: settings.timezone ?? undefined }).format(new Date())
  const term = useTermName(schoolId, today)
  const trips = useMyTrips(schoolId)
  const day = driverDayOf(trips.data?.items ?? [], now)

  const n = (value: number) => localDigits(String(value), language)
  const time = (hhmm: string) => localDigits(clock(hhmm), language)
  const drive = href('drive-mode')

  let body = null
  if (trips.state === 'loading') {
    body = (
      <div aria-busy="true">
        <p className="sr-only" role="status">{t('driverToday.loading')}</p>
        <Skeleton className="mb-4.5 h-44 rounded-2xl" />
        <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
          {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
        </div>
      </div>
    )
  } else if (trips.state === 'failed') {
    body = <ErrorState size="page" title={t('driverToday.failed')} onRetry={() => void trips.refetch()} />
  } else if (day) {
    const { next, route } = day
    const out = day.setsOutFrom
    const morning = next.way === 'morning'
    const wait = day.day && day.day.wait > 0 ? [day.day.wait >= 60 ? t('driverToday.hours', { n: n(Math.floor(day.day.wait / 60)) }) : null, t('driverToday.minutes', { n: n(day.day.wait % 60) })].filter(Boolean).join(' ') : undefined
    const bus = route.vehicle?.label
    body = (
      <>
        <OverviewTask
          eyebrow={<><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-[7px] bg-area-people-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2"><BusFront /></span>{bus ? t('driverToday.nextTrip', { bus, route: route.routeName }) : t('driverToday.nextTripNoBus', { route: route.routeName })}</>}
          title={out ? t('driverToday.leave', { stop: out.name, time: time(out.time) }) : morning ? t('driverToday.firstPickUp', { time: time(next.start) }) : t('driverToday.firstDropOff', { time: time(next.start) })}
          line={`${t('driverToday.children', { count: day.riders, n: n(day.riders) })} ${t('driverToday.stops', { count: day.stops, n: n(day.stops) })}`}
          extra={day.day && (
            <OverviewBell
              periods={day.day.periods}
              now={day.day.now}
              current={day.day.current ? t(`driverToday.${day.day.current}`) : undefined}
              next={day.day.current === 'between' ? wait : undefined}
              end=""
              label={day.day.current ? t(`driverToday.${day.day.current}`) : t('driverToday.morning')}
            />
          )}
          action={drive ? <a href={drive} className={cn(buttonVariants({ variant: 'filled', size: 'md' }), 'no-underline phone:h-12 phone:text-base')}>{t('driverToday.openDrive')}</a> : undefined}
        />
        {day.first.length > 0 && (
          <OverviewSection
            title={t(morning ? 'driverToday.thisMorning' : 'driverToday.thisAfternoon')}
            summary={t(morning ? 'driverToday.pickUps' : 'driverToday.dropOffs', { count: day.first.length, n: n(day.first.length) })}
            rows={day.first.map((s) => ({
              key: s.stopId,
              date: { day: time(s.time), date: t('driverToday.stop', { n: n(s.order) }) },
              title: s.name,
              sub: t(morning ? 'driverToday.getOn' : 'driverToday.getOff', { count: s.riders, n: n(s.riders) }),
            }))}
          />
        )}
      </>
    )
  }

  return (
    <>
      <PageTitle title={t('familyToday.title')} line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {body}
    </>
  )
}
