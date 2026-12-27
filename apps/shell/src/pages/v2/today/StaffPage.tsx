/**
 * Office staff's Today (design: shell/today/staff.html): their own leave and
 * the days that change their week. The drawn shift card needs a sign-in time
 * and duties no read gives yet (edforge #2393, #2544), and days left needs
 * leave allowances, so none of those is shown.
 */
import { CalendarDays } from 'lucide-react'
import { ErrorState, OfflineBanner, OverviewPair, OverviewSection, Skeleton, SkeletonRow } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, localDigits, schoolToday, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSettings } from '../../../lib/shell-context'
import { useAuthStore } from '../../../stores/auth.store'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { PageTitle } from '../PageTitle'
import { clock } from './model/words'
import { useStaffToday } from './useStaffToday'
import { useTermName } from './useTermName'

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

export function StaffPage({ schoolId, href }: { schoolId: string; href: Href }) {
  const { date: todayLine } = useHomeGreeting()
  useFramePage()
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id) ?? ''
  const { leave, week } = useStaffToday(schoolId, today, userId)

  const date = (iso: string) => formatSchoolDate(iso.slice(0, 10), 'monthDay', { language })
  const day = (iso: string) => weekdayName(weekdayOf(iso.slice(0, 10)), language)
  const myLeave = href('leave')
  const calendar = href('calendar')

  const leaveRows = leave.rows.map((l) => ({
    key: l.leaveId,
    lead: <CalendarDays aria-hidden="true" className="h-4.5 w-4.5" />,
    title: t('staffToday.leaveTitle', {
      day: day(l.startDate),
      date: date(l.startDate),
      type: t(`staffToday.type.${l.leaveType}`),
      days: t('staffToday.days', { count: l.totalDays, n: localDigits(String(l.totalDays), language) }),
    }),
    sub: l.state === 'waiting'
      ? t('staffToday.waiting')
      : l.state === 'taken'
        ? t('staffToday.taken')
        : l.approvedByName ? t('staffToday.approvedBy', { name: l.approvedByName }) : t('staffToday.approved'),
  }))

  const weekRows = week.rows.map((r) => ({
    key: r.key,
    date: { day: day(r.date), date: date(r.date) },
    title: r.title,
    sub: [
      r.noSchool ? t('staffToday.noSchool') : undefined,
      r.from ? (r.until ? t('staffToday.hours', { from: clock(r.from), until: clock(r.until) }) : clock(r.from)) : undefined,
    ].filter(Boolean).join(' · ') || undefined,
  }))

  return (
    <>
      <PageTitle dated title={t('familyToday.title')} line={term ? <>{todayLine} <span className="text-text-tertiary">· {term}</span></> : todayLine} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      <OverviewPair>
        {leave.loading ? <Loading label={t('staffToday.loading')} /> : leave.none ? null : (
          <OverviewSection
            title={t('staffToday.leave')}
            rows={leaveRows}
            error={leave.failed ? <ErrorState size="inline" title={t('staffToday.leaveFailed')} onRetry={leave.retry} /> : undefined}
            summary={!leave.failed && !leaveRows.length ? t('staffToday.noLeave') : undefined}
            foot={!leave.failed && myLeave ? { label: t('staffToday.openLeave'), href: myLeave } : undefined}
          />
        )}
        {week.loading ? <Loading label={t('staffToday.loading')} /> : (
          <OverviewSection
            title={t('staffToday.week')}
            rows={week.failed ? [] : weekRows}
            error={week.failed ? <ErrorState size="inline" title={t('staffToday.weekFailed')} onRetry={week.retry} /> : undefined}
            summary={!week.failed && !weekRows.length ? t('staffToday.nothingChanges') : undefined}
            foot={!week.failed && calendar ? { label: t('staffToday.seeCalendar'), href: calendar } : undefined}
          />
        )}
      </OverviewPair>
    </>
  )
}
