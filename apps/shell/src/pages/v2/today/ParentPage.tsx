/**
 * A parent's Today (design: shell/today/today.html, persona parent): one card
 * per child with the day's mark, homework, exams and fees, then what's coming
 * up for them. The drawn payment in place waits for online payments, which
 * schools don't take yet; the button opens the child's fees instead.
 */
import { useId, type ReactNode } from 'react'
import { CalendarDays, BookOpen, ChevronRight, CircleCheck, CircleX, Clock, FileText, Wallet, type LucideIcon } from 'lucide-react'
import { isSampleCapture, useAcadFlag, useFinanceFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { Avatar, ErrorState, OfflineBanner, OverviewSection, Skeleton, SkeletonRow, buttonVariants, cn, focusRing } from '@edforge/ui'
import { useFramePage } from '@edforge/config/dock-place'
import { useStudentBus } from '@edforge/api-client/hooks'
import { formatSchoolDate, localDigits, schoolToday, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { formatGradeLabel } from '@edforge/types'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { familyMoney } from '../../../hooks/familyMoney'
import { useSettings, useShell } from '../../../lib/shell-context'
import { useAuthStore } from '../../../stores/auth.store'
import { useAllStudentInvoices } from '../../../hooks/useAllStudentInvoices'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { usePortalStudentAttendance } from '../../../hooks/usePortalStudentAttendance'
import { useStudentClasswork } from '../../../hooks/useStudentClasswork'
import { useStudentSections } from '../../../hooks/useStudentSections'
import { PortalAccessError } from '../../portal-shared/PortalAccessError'
import { useSchoolZone } from '../../../hooks/useSchoolZone'
import { clockText } from '../clock-text'
import { PageTitle } from '../PageTitle'
import { useChildPasses } from '../leave/useChildPasses'
import { lapsed, rangeOf, waitingPass } from '../residence/pass-words'
import { comingUpFor, dueSoonOf, examDayOf, markOf, owedOf, type Booking, type UpRow } from './model/parent-today'
import { useFamilyDays, useMyChildren, useParentMeeting, type ChildOfMine } from './useParentToday'
import { useSchoolClock } from './useSchoolClock'
import { useTermName } from './useTermName'

type Href = (target: string, params?: Readonly<Record<string, string>>) => string | null

interface Props {
  schoolId: string
  href: Href
}

type FamilyDays = ReturnType<typeof useFamilyDays>

const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** "8:56 AM" from "08:56", or from a full timestamp in the school's zone. */
function useWords() {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const { zone } = useSchoolZone()
  const today = schoolToday(zone)
  return {
    t,
    language,
    today,
    timeZone: zone,
    n: (value: number) => localDigits(String(value), language),
    time: (value: string) => clockText(value, language, zone),
    day: (date: string) => (date === today ? t('parentToday.today') : weekdayName(weekdayOf(date), language)),
    names: (names: readonly string[]) =>
      names.length > 1 ? `${names.slice(0, -1).join(', ')}${t('familyToday.and')}${names[names.length - 1]}` : names[0] ?? '',
    classOf: (child: { gradeLevel?: string; section?: string }) => {
      if (!child.gradeLevel) return ''
      const grade = /^\d+$/.test(child.gradeLevel) ? t('familyToday.grade', { grade: localDigits(child.gradeLevel, language) }) : formatGradeLabel(child.gradeLevel)
      return child.section ? `${grade} ${child.section}` : grade
    },
  }
}

function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-phone-subhead leading-5">
      <Icon className="h-4.5 w-4.5 flex-none text-text-secondary" aria-hidden="true" />
      <span>{children}</span>
    </li>
  )
}

const CARD = 'box-border flex min-w-0 flex-col gap-3.5 rounded-2xl bg-background-secondary p-5 shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none'

function CardSkeleton() {
  return (
    <div className={CARD}>
      <Skeleton className="h-14 w-44 rounded-full" />
      <Skeleton className="h-24 rounded-xl" />
    </div>
  )
}

/** A child's three pages: today's parent pages until the child's record is built for families. */
const KID_PAGES = [
  { key: 'attendance', to: '/parent-portal/attendance' },
  { key: 'grades', to: '/parent-portal/grades' },
  { key: 'timetable', to: '/parent-portal/schedule' },
] as const

const KID_LINK = cn('inline-flex min-h-9 items-center rounded text-phone-subhead font-medium leading-5 text-tint no-underline hover:underline phone:min-h-11 touch:min-h-11', focusRing)

const ofChild = (to: string, child: ChildOfMine) => `${to}?child=${encodeURIComponent(child.studentId)}`

/** `bare`: under a child's load error there's no card, so no hairline, and the row lines up with the cards' text. */
function KidPages({ child, bare }: { child: ChildOfMine; bare?: boolean }) {
  const { t } = useTranslation('portal')
  const name = child.firstName
  return (
    <nav aria-label={t('parentToday.pages', { name })} className={cn('flex flex-wrap gap-x-6', bare ? 'px-5' : '-mb-2.5 mt-auto border-t-[0.5px] border-separator pt-1.5')}>
      {KID_PAGES.map(({ key, to }) => (
        <a
          key={key}
          href={ofChild(to, child)}
          aria-label={t(`parentToday.pageOf.${key}`, { name })}
          className={KID_LINK}
        >
          {t(`parentToday.page.${key}`)}
        </a>
      ))}
      <a href={`/home?leave=${encodeURIComponent(child.studentId)}`} aria-label={t('parentToday.pageOf.leave', { name })} className={KID_LINK}>
        {t('parentToday.page.leave')}
      </a>
    </nav>
  )
}

function ChildCard({ schoolId, child, days, term, feesHref, primary }: { schoolId: string; child: ChildOfMine; days: FamilyDays; term?: string; feesHref: string | null; primary: boolean }) {
  const w = useWords()
  const { t } = w
  const id = useId()
  const settings = useSettings()
  const { activeSchoolYear } = useShell()
  const attendance = usePortalStudentAttendance(child.studentId, schoolId, w.today, w.today)
  const bus = useStudentBus(schoolId, child.studentId, { role: 'Parent' })
  const sections = useStudentSections(child.studentId, schoolId, { academicYearId: activeSchoolYear?.id })
  const classwork = useStudentClasswork(sections.data?.map((s) => s.sectionId) ?? [], schoolId)
  const invoices = useAllStudentInvoices(schoolId, child.studentId)
  const payHere = useFinanceFlag('finFamilyPay')
  const childPage = useAcadFlag('acadChildPage')
  const { isOn } = useFeatureSwitches()
  const boards = useChildPasses(schoolId, child.studentId, isOn('acadResidential') && isOn('acadResidentialFamily'))
  // A refused guardian is shown nothing at all, not even what was read before the refusal;
  // any other failure must not read as "nothing to answer".
  const refused = boards.isError && readApiError(boards.error).status === 403
  const unchecked = boards.isError && !refused
  const board = refused ? undefined : boards.data
  const ask = waitingPass(board?.passes)
  const money = familyMoney(settings, invoices.data?.items?.[0]?.currency)

  if (attendance.isError || invoices.error || invoices.isPartialError) {
    return (
      <div className="min-w-0">
        <ErrorState size="inline" title={t('parentToday.childFailed', { name: child.firstName })} onRetry={() => { void attendance.refetch(); void invoices.refetch?.() }} />
        <KidPages child={child} bare />
      </div>
    )
  }
  if (attendance.isLoading || invoices.isLoading || days.isLoading) return <CardSkeleton />

  const mark = markOf(attendance.data ?? [], w.today, days.schoolDay)
  const ride = bus.data?.bus
  const offBus = ride?.ride?.droppedAt && ride.trip?.direction === 'to_school' ? t('parentToday.offBus', { bus: ride.routeName }) : ''
  // A count from only the classes that answered would be too low, so none is said.
  const homeworkFailed = (sections.isError && !sections.data) || classwork.queries.some((q) => q.isError && !q.data)
  const due = homeworkFailed ? null : dueSoonOf(classwork.data.map((c) => c.dueDate), w.today, w.timeZone)
  const exam = examDayOf(days.days, child.gradeLevel, w.today, days.until)
  const owed = owedOf(invoices.data?.items ?? [], w.today)

  return (
    <section aria-labelledby={id} className={CARD}>
      <div className="relative flex flex-wrap items-center gap-3.5">
        <Avatar name={`${child.firstName} ${child.lastName}`} personId={child.studentId} personKind="student" size="lg" decorative className="h-14 w-14 text-lg" />
        <div className="min-w-24 flex-1">
          <h2 id={id} className="ef-display m-0 text-phone-title3 font-[650] leading-7" data-clarity-mask="true">{child.firstName}</h2>
          {child.gradeLevel && <p className="m-0 text-sm leading-5.5 text-text-secondary">{[w.classOf(child), board?.room?.residenceName].filter(Boolean).join(' · ')}</p>}
        </div>
        {childPage && (
          <a href={`/academics/students/${child.studentId}`} aria-labelledby={id} className={cn('absolute inset-0 flex items-center justify-end rounded-lg text-text-secondary', focusRing)}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </a>
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {days.closed && (
          <Line icon={CalendarDays}>{days.closed.name ? t('parentToday.noSchoolNamed', { day: days.closed.name }) : t('parentToday.noSchool')}</Line>
        )}
        {mark?.kind === 'atSchool' && (
          <Line icon={CircleCheck}>{mark.time ? t('parentToday.atSchoolSince', { time: w.time(mark.time) }) : t('parentToday.atSchool')}{offBus}</Line>
        )}
        {mark?.kind === 'late' && <Line icon={Clock}>{mark.time ? t('parentToday.cameInLate', { time: w.time(mark.time) }) : t('parentToday.markedLate')}</Line>}
        {mark?.kind === 'absent' && <Line icon={CircleX}>{t('familyToday.absent')}</Line>}
        {mark?.kind === 'excused' && <Line icon={CircleCheck}>{t('familyToday.excused')}</Line>}
        {mark?.kind === 'notMarked' && <Line icon={Clock}>{t('familyToday.notMarked')}</Line>}
        {due && (
          <Line icon={BookOpen}>
            {due.day ? t('parentToday.assignmentsDay', { count: due.count, n: w.n(due.count), day: w.day(due.day) }) : t('parentToday.assignmentsWeek', { count: due.count, n: w.n(due.count) })}
          </Line>
        )}
        {exam && (
          <Line icon={FileText}>
            {exam.begins
              ? term ? t('parentToday.termExamsBegin', { term, day: w.day(exam.date) }) : t('parentToday.examsBegin', { day: w.day(exam.date) })
              : term ? t('parentToday.termExamsOn', { term, day: w.day(exam.date) }) : t('parentToday.examsOn', { day: w.day(exam.date) })}
          </Line>
        )}
        {invoices.data && !owed && <Line icon={Wallet}>{t('familyToday.paidUp')}</Line>}
      </ul>
      {ask && (
        <div className="flex flex-col gap-2 border-t-[0.5px] border-separator pt-3.5">
          <div>
            <b className="block text-phone-body font-semibold leading-5.5">{t('childResidence.cardAsks')}</b>
            <span className="block text-phone-footnote leading-5.5 text-state-warning-fg" data-clarity-mask="true">{t(lapsed(ask) ? 'childResidence.cardLapsed' : 'childResidence.cardWaiting', { range: rangeOf(ask, w.timeZone) })}</span>
          </div>
          <a href={`/home?residence=${encodeURIComponent(child.studentId)}`} aria-label={t(lapsed(ask) ? 'childResidence.openFor' : 'childResidence.answerFor', { name: child.firstName })} className={cn(buttonVariants({ variant: 'filled', size: 'md' }), 'no-underline touch:text-base phone:h-12 phone:w-full phone:text-base')}>
            {t(lapsed(ask) ? 'childResidence.open' : 'childResidence.answer')}
          </a>
        </div>
      )}
      {unchecked && <ErrorState size="inline" title={t('childResidence.cardError', { name: child.firstName })} onRetry={() => void boards.refetch()} />}
      {homeworkFailed && (
        <ErrorState
          size="inline"
          title={t('parentToday.childFailed', { name: child.firstName })}
          onRetry={() => { void sections.refetch(); classwork.queries.forEach((q) => q.isError && void q.refetch()) }}
        />
      )}
      {owed && (
        <div className="flex items-center gap-3 border-t-[0.5px] border-separator pt-3.5 phone:flex-col phone:items-stretch">
          <div className="min-w-0 flex-1">
            <b className="block text-phone-body font-semibold leading-5.5 tabular-nums">{t('familyToday.due', { amount: money(owed.amount) })}</b>
            <span className={cn('block text-phone-footnote leading-5.5', owed.daysLate > 0 ? 'text-state-warning-fg' : 'text-text-secondary')}>
              {owed.daysLate > 0
                ? t('familyToday.dueLate', { what: owed.what ?? t('familyToday.fees'), count: owed.daysLate, n: w.n(owed.daysLate) })
                : t('familyToday.dueOn', { what: owed.what ?? t('familyToday.fees'), day: formatSchoolDate(owed.dueDate, 'monthDay', { language: w.language }) })}
            </span>
          </div>
          {(payHere || feesHref) && (
            // The drawn Pay has no sheet yet: it is on in the capture build alone, and the live button opens Fees.
            <a href={payHere ? '#' : ofChild(feesHref!, child)} className={cn(buttonVariants({ variant: primary && !ask ? 'filled' : 'gray', size: 'md' }), 'no-underline touch:text-base phone:h-12 phone:w-full phone:text-base')}>
              {payHere ? t('parentToday.payAmount', { amount: money(owed.amount) }) : t('familyToday.pay')}
            </a>
          )}
        </div>
      )}
      <KidPages child={child} />
    </section>
  )
}

function rowsOf(rows: readonly UpRow[], w: ReturnType<typeof useWords>, term: string | undefined) {
  const { t } = w
  return rows.map((r) => {
    const names = w.names(r.kids.map((k) => k.firstName))
    const only = r.kids.length === 1 ? r.kids[0] : undefined
    const until = r.until ? t('parentToday.until', { time: w.time(r.until) }) : undefined
    let title: string = r.title
    let sub: (string | undefined)[] = [names, until]
    if (r.kind === 'exams') {
      title = r.begins
        ? term ? t('parentToday.termExamsBeginTitle', { term }) : t('parentToday.examsBeginTitle')
        : term ? t('parentToday.termExamsTitle', { term }) : t('parentToday.examsTitle')
      sub = [names]
    }
    if (r.kind === 'meeting') {
      const classroom = only && (only as ChildOfMine).section ? w.classOf(only as ChildOfMine) : ''
      if (classroom) title = t('parentToday.meetingFor', { class: classroom })
      const booking = meetingText(r.meeting, w)
      sub = [classroom ? undefined : names, r.meeting?.location, until, booking]
    }
    return {
      key: r.key,
      date: { day: r.time ? w.time(r.time) : t('familyToday.allDay'), date: r.date === w.today ? t('familyToday.title') : weekdayName(weekdayOf(r.date), w.language) },
      title,
      sub: sub.filter(Boolean).join(' · '),
    }
  })
}

function meetingText(meeting: Booking | undefined, w: ReturnType<typeof useWords>): string | undefined {
  if (!meeting) return undefined
  return meeting.time ? w.t('parentToday.booked', { time: w.time(meeting.time) }) : w.t('parentToday.notBooked')
}

function ComingUp({ schoolId, kids, days, term, href }: { schoolId: string; kids: ChildOfMine[]; days: FamilyDays; term?: string; href: Href }) {
  const w = useWords()
  const { t } = w
  const now = useSchoolClock(w.timeZone)
  const meeting = useParentMeeting(schoolId, w.today, days.until, kids.map((k) => k.studentId))
  const names = w.names(kids.map((k) => k.firstName))
  const tenantId = useAuthStore((s) => s.user?.tenantId)
  // A parent's calendar isn't on uat: the capture build draws its links, as it draws its dock place.
  const calendar = href('calendar') ?? (isSampleCapture(() => tenantId) ? '#' : null)

  if (days.isLoading) return null
  if (days.isError) {
    return <OverviewSection title={t('familyToday.comingUp')} rows={[]} error={<ErrorState size="inline" title={t('familyToday.calendarError')} onRetry={days.retry} />} />
  }
  const { rows, inWeek } = comingUpFor({ days: days.days, kids, today: w.today, now, until: days.until, meeting })

  return (
    <OverviewSection
      title={t('familyToday.comingUp')}
      summary={<span data-clarity-mask="true">{rows.length ? t('familyToday.forKids', { names }) : t('familyToday.nothingSoon')}</span>}
      rows={rowsOf(rows, w, term).map((row) => ({ ...row, href: calendar ?? undefined }))}
      foot={calendar ? { text: t('familyToday.inWeek', { count: inWeek, n: w.n(inWeek) }), label: t('familyToday.seeCalendar'), href: calendar } : undefined}
    />
  )
}

function Cards({ schoolId, list, days, term, href }: { schoolId: string; list: ChildOfMine[]; days: FamilyDays; term?: string; href: Href }) {
  const feesHref = href('family-fees')
  return (
    <div className="mb-5.5 grid gap-4.5 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))] phone:grid-cols-1">
      {list.map((child, i) => <ChildCard key={child.studentId} schoolId={schoolId} child={child} days={days} term={term} feesHref={feesHref} primary={i === 0} />)}
    </div>
  )
}

function Loading() {
  const { t } = useTranslation('portal')
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{t('parentToday.loading')}</p>
      <div className="mb-5.5 grid gap-4.5 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))] phone:grid-cols-1">
        <CardSkeleton />
        <CardSkeleton />
      </div>
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

function Parent({ schoolId, href }: Props) {
  useFramePage()
  const w = useWords()
  const { t } = w
  const { date } = useHomeGreeting()
  const term = useTermName(schoolId, w.today)
  const family = useMyChildren(schoolId)
  const days = useFamilyDays(schoolId, w.today)

  return (
    <>
      <PageTitle today title={t('familyToday.title')} line={term ? <>{date} <span className="text-text-tertiary">· {term}</span></> : date} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {family.isLoading ? (
        <Loading />
      ) : family.error ? (
        <PortalAccessError error={family.error} portal="parent" onRetry={family.refetch} />
      ) : family.children.length === 0 ? (
        <ErrorState size="page" title={t('noChildren.title')} description={t('noChildren.body')} />
      ) : (
        <>
          <Cards schoolId={schoolId} list={family.children} days={days} term={term} href={href} />
          <ComingUp schoolId={schoolId} kids={family.children} days={days} term={term} href={href} />
        </>
      )}
    </>
  )
}

export function ParentPage(props: Props) {
  return (
    <PortalRoleProvider value="Parent">
      <Parent {...props} />
    </PortalRoleProvider>
  )
}
