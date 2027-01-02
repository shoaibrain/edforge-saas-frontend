/**
 * Office staff's Today (design: shell/today/staff.html): their own leave and
 * the days that change their week. The drawn shift card needs a sign-in time
 * and duties no read gives yet (edforge #2393, #2544), and days left needs
 * leave allowances, so none of those is shown. Write to a colleague joins when
 * Messages has a page.
 */
import { useRef } from 'react'
import { CalendarDays, CalendarPlus, MessageSquare } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { ErrorState, JobChip, OfflineBanner, OverviewPair, OverviewSection, Skeleton, SkeletonRow, useOnlineStatus } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, localDigits, schoolDayOf, schoolToday, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { useAuthStore } from '../../../stores/auth.store'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { PageTitle } from '../PageTitle'
import { approvedThisWeek } from './model/staff-today'
import { clock } from './model/words'
import { useSchoolClock } from './useSchoolClock'
import { useStaffToday } from './useStaffToday'
import { useTermName } from './useTermName'

type Href = (target: string) => string | null

const JOBS_ROW = 'mb-4.5 flex gap-2 phone:-mx-4 phone:-mt-1 phone:mb-3.5 phone:overflow-x-auto phone:px-4 phone:py-1 phone:[scrollbar-width:none] [&>*]:flex-none'

const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

const CARD = 'overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary'
const rows = (lead: 'tile' | 'avatar') => [0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead={lead} />)

function Loading({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="mb-5.5">
      <p className="sr-only" role="status">{label}</p>
      <Skeleton className="mb-2.5 h-5 w-32 rounded-full" />
      <div className={CARD}>{rows('tile')}</div>
    </div>
  )
}

/** Before either read answers: the drawing's one waiting page. */
function Waiting({ label, title }: { label: string; title: string }) {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{label}</p>
      <div className="mb-4.5 flex gap-2">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 min-w-0 flex-1 rounded-xl" />)}
      </div>
      <OverviewPair>
        <section className="mb-5.5 flex flex-col gap-2">
          <h2 className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{title}</h2>
          <div className={CARD}>{rows('tile')}</div>
        </section>
        <div className="mb-5.5 flex flex-col gap-2">
          <div className="h-6.5" />
          <div className={CARD}>{rows('avatar')}</div>
        </div>
      </OverviewPair>
    </div>
  )
}

export function StaffPage({ schoolId, href }: { schoolId: string; href: Href }) {
  const { date: todayLine } = useHomeGreeting()
  useFramePage()
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  const term = useTermName(schoolId, today)
  const userId = useAuthStore((s) => s.user?.id) ?? ''
  const { leave, week, staffId } = useStaffToday(schoolId, today, userId)
  const canAsk = useAcadFlag('acadLeaveAsk') && !!staffId
  // The time the page's figures are from: the last moment it was read while online.
  const now = useSchoolClock(zone)
  const online = useOnlineStatus()
  const readAt = useRef<string | null>(null)
  if (online && !leave.loading && !week.loading && !leave.failed && !week.failed) readAt.current = now

  const date = (iso: string) => formatSchoolDate(iso.slice(0, 10), 'monthDay', { language })
  const day = (iso: string) => weekdayName(weekdayOf(iso.slice(0, 10)), language)
  const myLeave = href('leave')
  const calendar = href('calendar')
  const { isOn } = useFeatureSwitches()
  const canWrite = isOn('acadConversations')
  const messages = canWrite ? href('messages') : null
  const ask = canAsk ? myLeave : null

  const leaveRows = leave.rows.map((l) => ({
    key: l.leaveId,
    lead: <CalendarDays aria-hidden="true" className="h-4.5 w-4.5" />,
    title: t('staffToday.leaveTitle', {
      day: day(l.startDate),
      date: date(l.startDate),
      type: t(`staffToday.type.${l.leaveType}`),
      days: t('staffToday.days', { count: l.totalDays, n: localDigits(String(l.totalDays), language) }),
    }),
    href: myLeave ?? undefined,
    sub: l.state === 'waiting'
      ? t('staffToday.waiting')
      : l.state === 'taken'
        ? t('staffToday.taken')
        : !l.approvedByName ? t('staffToday.approved')
          : approvedThisWeek(l.approvedAt, today, zone) ? t('staffToday.approvedByOn', { name: l.approvedByName, day: day(schoolDayOf(l.approvedAt, zone)!) })
            : t('staffToday.approvedBy', { name: l.approvedByName }),
  }))

  const weekRows = week.rows.slice(0, 3).map((r) => ({
    key: r.key,
    date: { day: day(r.date), date: date(r.date) },
    title: r.title,
    href: calendar ?? undefined,
    sub: [
      r.noSchool ? t('staffToday.noSchool') : undefined,
      r.from ? (r.until ? t('staffToday.hours', { from: clock(r.from), until: clock(r.until) }) : clock(r.from)) : undefined,
    ].filter(Boolean).join(' · ') || undefined,
  }))

  return (
    <>
      <PageTitle dated title={t('familyToday.title')} line={term ? <>{todayLine} <span className="text-text-tertiary">· {term}</span></> : todayLine} />
      <div data-page-offline="" className="contents">
        <OfflineBanner since={readAt.current ? clock(readAt.current) : undefined} limits className="mb-5" />
      </div>
      {leave.loading && week.loading ? <Waiting label={t('staffToday.loading')} title={t('staffToday.day')} /> : <>
      {(ask || messages) && (
        <nav aria-label={t('staffToday.jobs')} className={JOBS_ROW}>
          {ask && <JobChip href={ask} icon={<CalendarPlus aria-hidden="true" />}>{t('staffToday.ask')}</JobChip>}
          {messages && <JobChip href={messages} icon={<MessageSquare aria-hidden="true" />}>{t('staffToday.write')}</JobChip>}
        </nav>
      )}
      <OverviewPair>
        {leave.loading ? <Loading label={t('staffToday.loading')} /> : leave.none ? null : (
          <OverviewSection
            title={t('staffToday.leave')}
            rows={leave.failed || leaveRows.length ? leaveRows : [{ key: 'none', lead: <CalendarDays aria-hidden="true" className="h-4.5 w-4.5" />, title: t('staffToday.noLeave'), href: myLeave ?? undefined }]}
            error={leave.failed ? <ErrorState size="inline" title={t('staffToday.leaveFailed')} onRetry={leave.retry} /> : undefined}
            foot={!leave.failed && myLeave ? { text: t('staffToday.leaveFoot'), label: t('staffToday.openLeave'), href: myLeave } : undefined}
          />
        )}
        {week.loading ? <Loading label={t('staffToday.loading')} /> : (
          <OverviewSection
            title={t('staffToday.week')}
            rows={week.failed ? [] : weekRows}
            summary={week.failed ? undefined : weekRows.length ? t('staffToday.weekLine') : t('staffToday.nothingChanges')}
            error={week.failed ? <ErrorState size="inline" title={t('staffToday.weekFailed')} onRetry={week.retry} /> : undefined}
            foot={!week.failed && calendar ? { text: t('staffToday.weekFoot'), label: t('staffToday.seeCalendar'), href: calendar } : undefined}
          />
        )}
      </OverviewPair>
      </>}
    </>
  )
}
