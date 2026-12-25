/**
 * A residence head's Today (design: shell/today/warden.html): what waits for
 * their answer, who is still to count tonight, who is out on a pass and the
 * dates ahead. The drawn evening plan (dinner, study hour, lights out) has no
 * read, so it isn't shown. A link shows only where its page is on.
 */
import { DoorOpen } from 'lucide-react'
import { Avatar, ErrorState, OfflineBanner, OverviewPair, OverviewPill, OverviewSection, OverviewTask, Skeleton, SkeletonRow, buttonVariants, cn } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { addIsoDays, formatSchoolDate, formatSchoolTime, localDigits, isoDateInTimeZone, schoolToday, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSettings } from '../../../lib/shell-context'
import { useAuthStore } from '../../../stores/auth.store'
import { longDay } from '../long-day'
import { PageTitle } from '../PageTitle'
import { useTermName } from './useTermName'
import { useWardenToday } from './useWardenToday'

type Href = (target: string) => string | null

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

function Loading({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="mb-5.5">
      <p className="sr-only" role="status">{label}</p>
      <Skeleton className="mb-2.5 h-5 w-32 rounded-full" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

export function WardenPage({ schoolId, href }: { schoolId: string; href: Href }) {
  useFramePage()
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const settings = useSettings()
  const timeZone = settings.timezone ?? undefined
  const today = schoolToday(settings.timezone)
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id) ?? ''
  const day = useWardenToday(schoolId, today, userId)

  const n = (value: number) => localDigits(String(value), language)
  const date = (iso: string) => formatSchoolDate(iso, 'monthDay', { language })
  const weekday = (iso: string) => weekdayName(weekdayOf(iso), language)
  // A pass's times are instants: 5 PM west of UTC can be exactly midnight UTC, which schoolDayOf reads as a bare date.
  const dayOf = (stamp: string) => isoDateInTimeZone(timeZone, new Date(stamp))
  const clockOf = (stamp: string) => formatSchoolTime(stamp, { timeZone, language })
  /** "today, 5:00 PM", "Friday, 2:00 PM", and the date too once the weekday alone could be next week's. */
  const moment = (stamp: string) => {
    const on = dayOf(stamp)
    const time = clockOf(stamp)
    if (on === today) return t('wardenToday.today', { time })
    if (on === addIsoDays(today, 1)) return t('wardenToday.tomorrow', { time })
    return on > today && on < addIsoDays(today, 6)
      ? t('wardenToday.onDay', { day: weekday(on), time })
      : t('wardenToday.onDate', { day: weekday(on), date: date(on), time })
  }
  const nameOf = (name?: string) => name ?? t('wardenToday.aStudent')

  const passesPage = href('care')
  const nightPage = href('night-attendance')
  const roomsPage = href('rooms')
  const { passes, tonight, coming } = day
  const asked = passes.asked.length

  return (
    <>
      <PageTitle title={t('familyToday.title')} line={term ? <>{longDay(today)} <span className="text-text-tertiary">· {term}</span></> : longDay(today)} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {!day.off && (day.loading ? <Loading label={t('wardenToday.loading')} /> : passes.failed ? null : (
        <OverviewTask
          eyebrow={<><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-[7px] bg-area-people-tile text-on-badge [&>svg]:h-3.75 [&>svg]:w-3.75 [&>svg]:stroke-2"><DoorOpen /></span>{asked ? t('wardenToday.waiting') : day.names.join(', ')}</>}
          title={asked ? t('wardenToday.requests', { count: asked, n: n(asked) }) : t('wardenToday.noRequests')}
          line={asked
            ? passes.asked.map((p) => t('wardenToday.request', { name: nameOf(p.studentName), where: p.destination ?? p.reason, from: moment(p.expectedOut), to: dayOf(p.expectedReturn) === dayOf(p.expectedOut) ? clockOf(p.expectedReturn) : moment(p.expectedReturn) })).join(' ')
            : tonight.loading || tonight.failed ? undefined : t('wardenToday.live', { count: tonight.live, n: n(tonight.live) })}
          action={asked && passesPage ? <a href={passesPage} className={cn(buttonVariants({ variant: 'filled', size: 'md' }), 'no-underline phone:h-12 phone:text-base')}>{t('wardenToday.review', { count: asked, n: n(asked) })}</a> : undefined}
        />
      ))}
      {!day.off && roomsPage && <div className="mb-5"><OverviewPill href={roomsPage}>{t('wardenToday.seeRooms')}</OverviewPill></div>}
      <OverviewPair>
        {!day.off && (tonight.loading ? <Loading label={t('wardenToday.loading')} /> : (
          <OverviewSection
            title={t('wardenToday.tonight')}
            error={tonight.failed ? <ErrorState size="inline" title={t('wardenToday.tonightFailed')} onRetry={tonight.retry} /> : undefined}
            summary={tonight.failed ? undefined : tonight.out ? t('wardenToday.toCountOut', { count: n(tonight.count), out: n(tonight.out) }) : t('wardenToday.toCountAll', { count: n(tonight.count) })}
            foot={!tonight.failed && nightPage ? { text: day.names.join(', '), label: t('wardenToday.openNight'), href: nightPage } : undefined}
          />
        ))}
        {!day.off && (day.loading ? <Loading label={t('wardenToday.loading')} /> : (
          <OverviewSection
            title={t('wardenToday.outTitle')}
            error={passes.failed ? <ErrorState size="inline" title={t('wardenToday.passesFailed')} onRetry={passes.retry} /> : undefined}
            summary={passes.failed ? undefined : passes.out.length ? t('wardenToday.outWithPass', { count: passes.out.length, n: n(passes.out.length) }) : t('wardenToday.noneOut')}
            rows={passes.failed ? [] : passes.out.map((p) => ({
              key: p.leaveId,
              round: true,
              lead: <Avatar name={nameOf(p.studentName)} personId={p.studentId} personKind="student" decorative />,
              title: nameOf(p.studentName),
              sub: t('wardenToday.back', { where: p.destination ?? p.reason, when: moment(p.expectedReturn) }),
            }))}
            foot={!passes.failed && passes.out.length && passesPage ? { text: t('wardenToday.outNow', { n: n(passes.out.length) }), label: t('wardenToday.openPasses'), href: passesPage } : undefined}
          />
        ))}
        {coming.loading ? <Loading label={t('wardenToday.loading')} /> : !coming.failed && !coming.rows.length ? null : (
          <OverviewSection
            title={t('familyToday.comingUp')}
            error={coming.failed ? <ErrorState size="inline" title={t('familyToday.calendarError')} onRetry={coming.retry} /> : undefined}
            summary={coming.failed ? undefined : t('wardenToday.nextDates', { count: coming.rows.length, n: n(coming.rows.length) })}
            rows={coming.rows.map((r) => ({
              key: r.date,
              date: { day: weekday(r.date), date: date(r.date) },
              title: r.title,
              sub: [r.noSchool ? t('staffToday.noSchool') : null, ...r.others].filter(Boolean).join(' · ') || undefined,
            }))}
          />
        )}
      </OverviewPair>
    </>
  )
}
