/**
 * Family Today (route /parent-portal, approved screen shell/today/today.html,
 * persona parent): one card per child with the day's attendance, homework due
 * this week and the fees owed, then what's coming up on the school calendar
 * in the next seven days.
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { BookOpen, CircleCheck, CircleX, Clock, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, billingPeriodName, formatSchoolDate, localDigits, schoolToday, weekdayName } from '@edforge/date-utils'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcadFlag } from '@edforge/abac'
import { useStudentBus } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { Avatar, Button, ErrorState, GroupedList, ListRow, buttonVariants, focusRing } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { useAppStore } from '../../stores/app.store'
import { v2FrameOn } from '../../config/nav-v2'
import { useSettings, useShell } from '../../lib/shell-context'
import { useParentPortal } from './ParentPortalLayout'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'
import { usePortalStudentAttendance } from '../../hooks/usePortalStudentAttendance'
import { useStudentSections } from '../../hooks/useStudentSections'
import { useStudentClasswork } from '../../hooks/useStudentClasswork'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import type { ChildProfile } from '../../hooks/useParentChildren'
import { createV1Source } from '../../lib/calendar/v1'
import { useCalendarRange } from '../../lib/calendar/useCalendarRanges'
import type { LayeredEvent } from '../../lib/calendar/source'
import { usePageText } from '../calendar/text'
import { InstallRow } from '../../components/layout/InstallRow'

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])
const LAYERS = ['events', 'terms'] as const
const DAY_LAYERS = ['closures'] as const
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay()

function clock(time: string, language: string): string {
  const text = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`1970-01-01T${time.slice(0, 5)}:00Z`))
  return localDigits(text, language)
}

function stampTime(iso: string, timeZone: string | undefined, language: string): string {
  const text = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: timeZone || 'UTC' }).format(new Date(iso))
  return localDigits(text, language)
}

function ChildCard({ child, schoolId, today, academicYearId, day }: { child: ChildProfile; schoolId: string; today: string; academicYearId?: string; day: SchoolDayRead }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const settings = useSettings()
  const { formatWhole: format } = useCurrency(settings, { bareWhenUnknown: true })
  const navigate = useNavigate()
  const n = (v: number) => localDigits(String(v), language)
  const attendance = usePortalStudentAttendance(child.studentId, schoolId, today, today)
  const sections = useStudentSections(child.studentId, schoolId, { academicYearId })
  const classwork = useStudentClasswork(sections.data?.map((s) => s.sectionId) ?? [], schoolId)
  const invoices = useAllStudentInvoices(schoolId, child.studentId)
  const busPages = useAcadFlag('acadBusPages')
  const bus = useStudentBus(schoolId, busPages ? child.studentId : undefined, { role: 'Parent' })
  // The page it opens is part of the new frame (/home?leave=), and only a school that takes requests offers it.
  const takesLeave = useFeature('acadStudentLeave') && v2FrameOn()

  const record = attendance.data?.find((r) => r.date.slice(0, 10) === today)
  const mark = record
    ? record.status === 'present'
      ? { icon: CircleCheck, text: t('familyToday.atSchool', { time: stampTime(record.createdAt, settings.timezone, language) }) }
      : record.status === 'late'
        ? { icon: Clock, text: t('familyToday.late', { time: stampTime(record.createdAt, settings.timezone, language) }) }
        : record.status === 'excused'
          ? { icon: CircleCheck, text: t('familyToday.excused') }
          : { icon: CircleX, text: t('familyToday.absent') }
    : attendance.data && day.schoolDay
      ? { icon: Clock, text: t('familyToday.notMarked') }
      : null

  const weekEnd = addIsoDays(today, 6)
  // A count from only the classes that answered would be too low, so none is said.
  const sectionsFailed = sections.isError && !sections.data
  const homeworkFailed = sectionsFailed || classwork.queries.some((q) => q.isError && !q.data)
  const due = (homeworkFailed ? [] : classwork.data).filter((c) => c.dueDate && c.dueDate.slice(0, 10) >= today && c.dueDate.slice(0, 10) <= weekEnd)
  const dueDays = [...new Set(due.map((c) => c.dueDate!.slice(0, 10)))]
  const homework =
    due.length === 0
      ? null
      : dueDays.length === 1
        ? t('familyToday.homeworkDay', { count: due.length, n: n(due.length), day: weekdayName(weekdayOf(dueDays[0]), language) })
        : t('familyToday.homeworkWeek', { count: due.length, n: n(due.length) })

  const open = (invoices.data?.items ?? []).filter((inv) => OPEN.has(inv.status) && (inv.amountDue ?? 0) > 0)
  const owed = open.reduce((sum, inv) => sum + (inv.amountDue ?? 0), 0)
  const oldest = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const late = oldest ? daysBetween(oldest.dueDate.slice(0, 10), today) : 0
  const what = (oldest && billingPeriodName(oldest, language)) || t('familyToday.fees')
  const feesFailed = !!invoices.error || invoices.isPartialError
  // Offline with nothing read, the read waits without failing: nothing is paid up yet.
  const feesKnown = !!invoices.data && !feesFailed
  const failed = [
    attendance.isError && !attendance.data && (() => void attendance.refetch()),
    day.failed && !record && day.retry,
    sectionsFailed && (() => void sections.refetch()),
    homeworkFailed && (() => classwork.queries.forEach((q) => q.isError && void q.refetch())),
    feesFailed && (() => void invoices.refetch()),
  ].filter((retry) => typeof retry === 'function')

  return (
    <section aria-labelledby={`kid-${child.studentId}`} className="flex flex-col gap-3.5 rounded-2xl bg-[rgb(var(--background-secondary))] p-5 shadow-sm">
      <div className="flex items-center gap-3.5">
        <Avatar name={`${child.firstName} ${child.lastName}`} personId={child.studentId} personKind="student" size="lg" decorative />
        <div className="min-w-0">
          <h2 id={`kid-${child.studentId}`} className="ef-display m-0 text-phone-title3 font-semibold leading-7 text-[rgb(var(--text-primary))]" data-clarity-mask="true">
            {child.firstName}
          </h2>
          {/* The frame says "Grade 6 B"; the family's child read carries the grade but not the class section (gap, listed in the PR). */}
          {child.gradeLevel && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('familyToday.grade', { grade: localDigits(child.gradeLevel, language) })}</p>}
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 empty:hidden">
        {mark && (
          <li className="flex items-center gap-2.5 text-phone-subhead leading-5 text-[rgb(var(--text-primary))]">
            <mark.icon className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <span>{mark.text}</span>
          </li>
        )}
        {homework && (
          <li className="flex items-center gap-2.5 text-phone-subhead leading-5 text-[rgb(var(--text-primary))]">
            <BookOpen className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <span>{homework}</span>
          </li>
        )}
        {/* The frame adds the child's own exam line ("Second term exams begin Friday"); calendar exams aren't tied to a grade yet, so they show under Coming up only (gap). */}
        {feesKnown && owed === 0 && (
          <li className="flex items-center gap-2.5 text-phone-subhead leading-5 text-[rgb(var(--text-primary))]">
            <Wallet className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <span>{t('familyToday.paidUp')}</span>
          </li>
        )}
      </ul>
      {failed.length > 0 && (
        <ErrorState size="inline" title={t('parentToday.childFailed', { name: child.firstName })} onRetry={() => failed.forEach((retry) => retry())} />
      )}
      {feesKnown && owed > 0 && oldest && (
        <div className="flex items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] pt-3.5 phone:flex-col phone:items-stretch">
          <div className="min-w-0 flex-1">
            <b className="block text-phone-body font-semibold tabular-nums text-[rgb(var(--text-primary))]">{t('familyToday.due', { amount: format(owed) })}</b>
            <span className={`block text-phone-footnote ${late > 0 ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]'}`}>
              {late > 0
                ? t('familyToday.dueLate', { what, count: late, n: n(late) })
                : t('familyToday.dueOn', { what, day: formatSchoolDate(oldest.dueDate, 'monthDay', { language }) })}
            </span>
          </div>
          <Button size="md" className="phone:h-12 phone:w-full phone:text-base" onClick={() => void navigate({ to: '/parent-portal/fees' })}>
            {t('familyToday.pay')}
          </Button>
        </div>
      )}
      {takesLeave && (
        <a
          href={`/home?leave=${encodeURIComponent(child.studentId)}`}
          aria-label={t('familyToday.askLeaveFor', { name: child.firstName })}
          onClick={(event) => {
            event.preventDefault()
            void navigate({ to: '/home', search: { leave: child.studentId } })
          }}
          className={cn('inline-flex min-h-9 items-center self-start rounded text-phone-subhead font-medium text-tint no-underline hover:underline touch:min-h-11 phone:min-h-11', focusRing)}
        >
          {t('familyToday.askLeave')}
        </a>
      )}
      {bus.data?.bus && (
        <a
          href={`/home/bus/${encodeURIComponent(child.studentId)}`}
          onClick={(event) => {
            event.preventDefault()
            void navigate({ to: '/home/bus/$studentId', params: { studentId: child.studentId } })
          }}
          className={cn('inline-flex min-h-9 items-center self-start rounded text-phone-subhead font-medium text-tint no-underline hover:underline touch:min-h-11 phone:min-h-11', focusRing)}
        >
          {t('parentToday.pageOf.bus', { name: child.firstName })}
        </a>
      )}
    </section>
  )
}

function ComingUp({ kids, schoolId, today }: { kids: ChildProfile[]; schoolId: string; today: string }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const text = usePageText()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const source = useMemo(() => createV1Source(text.words, text.lang, queryClient), [text, queryClient])
  const range = useMemo(() => ({ start: today, end: addIsoDays(today, 13) }), [today])
  const weekEnd = addIsoDays(today, 6)
  const read = useCalendarRange(source, schoolId, range, LAYERS, text.words)
  const n = (v: number) => localDigits(String(v), language)
  const upcoming: LayeredEvent[] = (read.data?.events ?? [])
    .filter((e) => (e.end ?? e.start) >= today && e.start <= range.end)
    .sort((a, b) => `${a.start < today ? today : a.start}${a.time ?? ''}`.localeCompare(`${b.start < today ? today : b.start}${b.time ?? ''}`))
  const inWeek = upcoming.filter((e) => e.start <= weekEnd).length
  const names = kids.map((k) => k.firstName)
  const forKids = names.length > 1 ? `${names.slice(0, -1).join(', ')}${t('familyToday.and')}${names[names.length - 1]}` : names[0]
  const dayWord = (iso: string) => (iso <= weekEnd && iso > today ? weekdayName(weekdayOf(iso), language) : formatSchoolDate(iso, 'monthDay', { language }))

  return (
    <section aria-labelledby="coming-up" className="flex flex-col">
      <h2 id="coming-up" className="ef-display m-0 mx-1 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">
        {t('familyToday.comingUp')}
      </h2>
      {forKids && <p className="m-0 mx-1 mb-2 text-phone-subhead text-[rgb(var(--text-secondary))]" data-clarity-mask="true">{t('familyToday.forKids', { names: forKids })}</p>}
      {read.isError ? (
        <p className="m-0 mx-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{t('familyToday.calendarError')}</p>
      ) : read.isLoading ? null : upcoming.length === 0 ? (
        <p className="m-0 mx-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{t('familyToday.nothingSoon')}</p>
      ) : (
        <GroupedList
          footer={
            <div className="flex items-center gap-3 px-4 py-2.5 text-phone-subhead">
              <span className="flex-1 text-[rgb(var(--text-secondary))]">{t('familyToday.inWeek', { count: inWeek, n: n(inWeek) })}</span>
              <a href="/calendar?view=week" className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'px-0 font-semibold no-underline')}>
                {t('familyToday.seeCalendar')} ›
              </a>
            </div>
          }
        >
          {upcoming.slice(0, 3).map((e) => {
            const day = e.start < today ? today : e.start
            return (
              <ListRow
                key={e.id}
                title={e.title}
                leading={
                  <span className="flex min-w-16 flex-col items-center rounded-lg bg-[rgb(var(--background-tertiary))] px-1.5 py-1 text-center">
                    <b className="text-phone-subhead font-semibold leading-5 tabular-nums text-[rgb(var(--text-primary))]">{e.time ? clock(e.time, language) : t('familyToday.allDay')}</b>
                    <small className="text-xs text-[rgb(var(--text-secondary))]">{day === today ? t('familyToday.title') : dayWord(day)}</small>
                  </span>
                }
                onPress={() => void navigate({ to: '/calendar', search: { view: 'day', date: day } as never })}
              />
            )
          })}
        </GroupedList>
      )}
    </section>
  )
}

interface SchoolDayRead {
  /** True only when the school calendar says today is a school day. */
  schoolDay: boolean
  /** The calendar didn't load, so whether today is a school day isn't known. */
  failed: boolean
  retry: () => void
}

/** Today in the school's calendar, as the Calendar page reads it: on a day off nobody is waiting to be marked in. */
function useSchoolDayToday(schoolId: string, today: string): SchoolDayRead {
  const text = usePageText()
  const queryClient = useQueryClient()
  const source = useMemo(() => createV1Source(text.words, text.lang, queryClient), [text, queryClient])
  const range = useMemo(() => ({ start: today, end: today }), [today])
  const read = useCalendarRange(source, schoolId, range, DAY_LAYERS, text.words)
  const status = read.data?.days[today]
  return { schoolDay: status?.instructional === true, failed: read.isError && !status, retry: read.retry }
}

export default function ParentOverviewPage() {
  const { t } = useTranslation('portal')
  const { children: kids } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useSettings()
  const { activeSchoolYear } = useShell()
  const { date } = useHomeGreeting()
  const today = schoolToday(settings.timezone)
  const schoolId = activeSchoolId ?? kids[0]?.schoolId ?? ''
  const day = useSchoolDayToday(schoolId, today)

  return (
    <div data-page="family-today" className="flex flex-col gap-4 px-4 pb-4 pt-2 lg:px-5">
      <header className="pt-1">
        <h1 className="ef-display m-0 text-3xl font-bold leading-9 text-[rgb(var(--text-primary))]">{t('familyToday.title')}</h1>
        <p className="m-0 mt-0.5 text-phone-subhead text-[rgb(var(--text-secondary))]">{date}</p>
      </header>
      <InstallRow />
      <div className="grid gap-4.5 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))] phone:grid-cols-1">
        {kids.map((child) => (
          <ChildCard key={child.studentId} child={child} schoolId={schoolId} today={today} academicYearId={activeSchoolYear?.id} day={day} />
        ))}
      </div>
      <ComingUp kids={kids} schoolId={schoolId} today={today} />
    </div>
  )
}
