/**
 * Today for the organization admin and the principal (Shell Today, P-0;
 * screens/shell/today/today.html): the school day, bell by bell. One idea:
 * what needs you before the next bell. The lead says how many students are
 * in; the day's periods are the spine of the page, and each thing that needs
 * someone hangs off the hour it is due; only what has no hour sits beside it.
 *
 * Markup and rules are the approved kit's (.dy-*, .jobs, .tl, .nrow, .su),
 * ported in leader-day.css.
 */
import { useState, type ReactNode } from 'react'
import { Banknote, BookOpen, CalendarPlus, CircleAlert, ClipboardCheck, FileText, KeyRound, RefreshCw, TriangleAlert, UserPlus, UserX, UsersRound, type LucideIcon } from 'lucide-react'
import { usePermissionCheck } from '@edforge/abac'
import { formatSchoolDate, formatSchoolTime, schoolDateParts, schoolDayOf, schoolToday, weekDays } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Figure, MobilePageFrame, OfflineBanner, useBreakpoint } from '@edforge/ui'
import { formatGatewayLabel } from '@edforge/types'
import { useOptionalShell, useSettings } from '../../../lib/shell-context'
import { daySpine, foldQuiet, type SpineRow } from '../../../lib/day-spine'
import { minutesOf } from '../../../lib/teacher-day'
import { ATTENDANCE_BOARD_HREF } from '../../../lib/today-moments'
import { SCHOOL_SETUP_HREF, type NeedRow } from '../../../lib/today-cards'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import {
  useCalendarAhead,
  useFinanceSummary,
  useHomeAcademicYear,
  useStaffOnStaff,
  useStaffToday,
  useTodayAttendanceDetail,
} from '../../../hooks/useHomeData'
import { useNeedView } from '../../home/phone/TodayLists'
import { useNum, useWholeMoney } from '../../home/phone/hooks'
import { useLeaderToday, useSchoolClock, type LeaderContent } from '../useTodayContent'
import { SchoolLine } from '../../layout/TopBar'
import { Chev, Go, Lead, NeedList, type Area, type NeedEntry } from './DayParts'
import './leader-day.css'

type Persona = 'admin' | 'principal'

const SETUP_DISMISSED_PREFIX = 'edforge-getting-started-dismissed-'
const AHEAD_DAYS = 7
const LATE_INVOICES_HREF = '/finance/invoices?late=true'

const NEED_LOOK: Partial<Record<NeedRow['id'], { area: Area; icon: LucideIcon }>> = {
  setupProblems: { area: 'tint', icon: TriangleAlert },
  signIns: { area: 'people', icon: KeyRound },
  staffNotSignedIn: { area: 'people', icon: UserX },
  overdueAccounts: { area: 'finance', icon: CircleAlert },
  draftInvoices: { area: 'finance', icon: FileText },
  examResults: { area: 'academics', icon: ClipboardCheck },
  marksLeft: { area: 'academics', icon: ClipboardCheck },
  noClasswork: { area: 'academics', icon: BookOpen },
}

function useClock() {
  const { i18n } = useTranslation()
  return (hhmm: string) => {
    const m = minutesOf(hhmm)
    if (Number.isNaN(m)) return hhmm
    return formatSchoolTime(new Date(Date.UTC(2000, 0, 1, Math.floor(m / 60), m % 60)), { timeZone: 'UTC', language: i18n.language })
  }
}

const bar = (w: string, h = 14) => <span className="sk" style={{ width: w, height: h }} />

// ---------------------------------------------------------------------------
// The day
// ---------------------------------------------------------------------------

interface Item {
  key: string
  tone?: 'warning'
  title: string
  sub?: string
  btn?: { label: string; href: string; filled?: boolean }
}

function Spine({ rows, items, quiet, now }: { rows: SpineRow[]; items: (row: SpineRow) => Item[]; quiet: (row: SpineRow) => string | null; now: string }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const clock = useClock()
  // "Periods 4 to 6" when both ends are numbered periods; else "Assembly to Period 3".
  const range = (first: string, last: string) => {
    const a = /^period\s*(\d+)$/i.exec(first.trim())
    const b = /^period\s*(\d+)$/i.exec(last.trim())
    return a && b ? t('leaderDay.periodsNumbered', { from: num(Number(a[1])), to: num(Number(b[1])) }) : t('leaderDay.periodsRange', { first, last })
  }
  return (
    <section className="dy" aria-label={t('leaderDay.aria.day')}>
      <ol className="dy-l">
        {rows.map((row) => {
          const its = items(row)
          const q = quiet(row)
          const name = row.st === 'end' ? t('leaderDay.homeTime') : row.through ? range(row.name, row.through) : row.name
          return (
            <li key={row.key} className={`dy-r st-${row.st}`} style={row.p != null ? ({ '--p': `${row.p}%` } as React.CSSProperties) : undefined}>
              <div className="dy-t">
                <b>{clock(row.start)}</b>
                <span>{name}</span>
                {row.st === 'now' && (
                  <>
                    <span className="sr">{t('leaderDay.aria.now')}</span>
                    <em>
                      {clock(now)}
                      <small>{t('leaderDay.bellIn', { n: num(row.bellIn ?? 0) })}</small>
                    </em>
                  </>
                )}
              </div>
              <div className="dy-rail" aria-hidden="true">
                <i />
              </div>
              {(q || its.length > 0) && (
                <div className="dy-c">
                  {q && <p className="dy-q">{q}</p>}
                  {its.map((it) => (
                    <div key={it.key} className={`dy-it${it.tone ? ` ${it.tone}` : ''}`}>
                      <div className="dy-tx">
                        <b>{it.title}</b>
                        {it.sub && <span>{it.sub}</span>}
                      </div>
                      {it.btn && (
                        <Go href={it.btn.href} className={it.btn.filled ? 'ef-btn filled dy-b' : 'tonal dy-b'}>
                          {it.btn.label}
                        </Go>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// ---------------------------------------------------------------------------
// What has no hour
// ---------------------------------------------------------------------------

function Jobs({ persona, schoolId }: { persona: Persona; schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const check = usePermissionCheck()
  const can = (action: 'create' | 'manage' | 'view', resource: Parameters<typeof check>[0]['resource']) => check({ action, resource, schoolId })
  // GAP: "Message parents" (both) and "Find a cover" (principal) wait for the messaging and cover backends.
  const jobs: Array<[LucideIcon, string, string]> = persona === 'admin'
    ? [
        ...(can('manage', 'billing') ? [[Banknote, t('leaderDay.jobs.payment'), '/finance/payments/record'] as [LucideIcon, string, string]] : []),
        ...(can('create', 'students') ? [[UserPlus, t('leaderDay.jobs.admit'), '/academics/students/new'] as [LucideIcon, string, string]] : []),
      ]
    : can('view', 'calendar') ? [[CalendarPlus, t('leaderDay.jobs.event'), '/calendar']] : []
  if (jobs.length === 0) return null
  return (
    <nav className="jobs" aria-label={t('leaderDay.aria.jobs')}>
      {jobs.map(([Icon, label, href]) => (
        <Go key={href} href={href} className="ef-job">
          <Icon aria-hidden="true" strokeWidth={2} />
          {label}
        </Go>
      ))}
    </nav>
  )
}

/** The year's invoices past due, from the aging the dashboard summary already sent: how many, how much, how late. */
export interface LateInvoices {
  count: number
  amount: number
  /** The oldest bucket's upper bound in days; null when the oldest bucket is open-ended. */
  upTo: number | null
  /** The oldest bucket's lower bound, for "over N days" when it is open-ended. */
  from: number
}

function lateInvoicesOf(aging: ReadonlyArray<{ minDays: number; maxDays?: number | null; count: number; amount: number }>): LateInvoices | null {
  const late = aging.filter((b) => b.minDays >= 1 && b.count > 0)
  if (late.length === 0) return null
  const oldest = late.reduce((a, b) => (b.minDays > a.minDays ? b : a))
  return {
    count: late.reduce((n, b) => n + b.count, 0),
    amount: late.reduce((n, b) => n + b.amount, 0),
    upTo: oldest.maxDays ?? null,
    from: oldest.minDays,
  }
}

function NotOnTheClock({ rows, late, phone }: { rows: NeedRow[]; late: LateInvoices | null; phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useWholeMoney()
  const view = useNeedView()
  const shown: NeedEntry[] = rows.flatMap((row) => {
    // The late invoices row below says it for the leader, with the amount and how late.
    if (late && row.id === 'overdueAccounts') return []
    const v = view(row)
    const look = NEED_LOOK[row.id]
    if (!v || !look) return []
    const text = row.id === 'examResults' ? <Figure name="readyToPublish" value={row.count}>{v.text}</Figure> : v.text
    return [{ key: v.key, look, text, plain: v.text, action: t(`leaderDay.needAction.${row.id}`), href: v.href }]
  })
  if (late) {
    const text = t('leaderDay.late.title', { count: late.count, n: num(late.count) })
    const days = late.upTo !== null ? t('leaderDay.late.upTo', { count: late.upTo, n: num(late.upTo) }) : t('leaderDay.late.over', { count: late.from, n: num(late.from) })
    shown.push({
      key: 'lateInvoices',
      look: { area: 'finance', icon: FileText },
      text,
      plain: text,
      sub: `${money(late.amount)} · ${days}`,
      tone: 'warning',
      action: t('leaderDay.late.see', { count: late.count, n: num(late.count) }),
      href: LATE_INVOICES_HREF,
    })
  }
  return <NeedList id="needs" title={t('leaderDay.notOnClock')} entries={shown} phone={phone} />
}

const SETUP_STEP: Record<string, 'school' | 'year' | 'classes' | 'students'> = {
  [SCHOOL_SETUP_HREF]: 'school',
  '/academics/setup/year': 'year',
  '/academics/classrooms': 'classes',
  '/academics/students': 'students',
}

function SetupCard({ row }: { row: Extract<NeedRow, { id: 'setup' }> }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const tenantId = useOptionalShell()?.user?.tenantId
  const [hidden, setHidden] = useState(false)
  if (hidden) return null
  const step = SETUP_STEP[row.href] ?? 'school'
  const notNow = () => {
    try {
      if (tenantId) localStorage.setItem(`${SETUP_DISMISSED_PREFIX}${tenantId}`, new Date().toISOString())
    } catch {
      /* storage blocked: hide it for this visit */
    }
    setHidden(true)
  }
  return (
    <section aria-labelledby="setup" className="card su">
      <div className="su-prog">
        <span>{t('leaderDay.setup.progress', { done: num(row.done), total: num(row.total) })}</span>
        <span className="ef-meter" role="progressbar" aria-label={t('leaderDay.setup.all')} aria-valuemin={0} aria-valuemax={row.total} aria-valuenow={row.done}>
          <i style={{ width: `${Math.round((row.done / row.total) * 100)}%` }} />
        </span>
        <Go href={SCHOOL_SETUP_HREF}>{t('leaderDay.setup.all')}</Go>
      </div>
      <div className="su-b">
        <span className="su-tile" aria-hidden="true">
          <UsersRound strokeWidth={2} />
        </span>
        <div>
          <h2 id="setup">{t(`leaderDay.setup.${step}.title`)}</h2>
          <p>{t(`leaderDay.setup.${step}.line`)}</p>
        </div>
      </div>
      <div className="su-f">
        <Go href={row.href} className="tonal">
          {t(`leaderDay.setup.${step}.btn`)}
        </Go>
        <button type="button" className="ef-btn plain" onClick={notNow}>
          {t('leaderDay.setup.notNow')}
        </button>
      </div>
    </section>
  )
}

/** One part of Today that could not load, beside the rest (kit blockError). */
function BlockError({ what, onRetry }: { what: string; onRetry: () => void }) {
  const { t } = useTranslation('dashboard')
  return (
    <div className="card blockerr" role="alert">
      <CircleAlert aria-hidden="true" strokeWidth={2} />
      <span>{t('leaderDay.blockError', { what })}</span>
      <button type="button" className="ef-btn plain" onClick={onRetry}>
        <RefreshCw aria-hidden="true" strokeWidth={2} />
        {t('leaderDay.tryAgain')}
      </button>
    </div>
  )
}

function ListSection({ id, title, sum, children, foot, bare }: { id: string; title: string; sum?: string; children?: ReactNode; foot?: { text: string; link: string; href: string; aria: string }; bare?: boolean }) {
  return (
    <section aria-labelledby={id} className="tl">
      <div className="tl-h">
        <h2 id={id}>{title}</h2>
      </div>
      {sum && <p className="tl-sum">{sum}</p>}
      {bare && children}
      {!bare && (children || foot) && (
        <div className="card">
          {children}
          {foot && (
            <Go href={foot.href} className="tl-foot" label={foot.aria}>
              <span>{foot.text}</span>
              <b>
                {foot.link}
                <Chev />
              </b>
            </Go>
          )}
        </div>
      )}
    </section>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

/** The admin's counter: today's payments so far, the latest two. */
// The day's own finance read is passed in: a second observer mounting here would refetch a failed read and
// send the page back to its placeholder, round and round.
function Counter({ finance, now }: { finance: ReturnType<typeof useFinanceSummary>; now: string }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useWholeMoney()
  const clock = useClock()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const title = t('leaderDay.counter.title')
  if (finance.isError && !finance.data) {
    return (
      <ListSection id="money" title={title} bare>
        <BlockError what={t('leaderDay.counter.what')} onRetry={() => void finance.refetch()} />
      </ListSection>
    )
  }
  if (!finance.data) return null
  const todays = (finance.data.recentPayments ?? []).filter((p) => p.status !== 'failed' && schoolDayOf(p.paidAt ?? p.createdAt, settings.timezone) === today)
  // The recent list is capped: the day's own count and sum, when the summary sends them, are the whole morning.
  const cash = finance.data.cashToday?.date === today ? finance.data.cashToday : null
  const count = cash ? cash.paymentCount : todays.length
  const total = cash ? cash.total : todays.reduce((sum, p) => sum + p.amount, 0)
  const latest = todays.slice(0, 2)
  if (count === 0) return <ListSection id="money" title={title} sum={t('leaderDay.counter.none')} />
  return (
    <ListSection
      id="money"
      title={title}
      sum={t('leaderDay.counter.sum', { count, n: num(count), amount: money(total), time: clock(now) })}
      foot={{ text: t('leaderDay.counter.foot', { shown: num(latest.length), n: num(count) }), link: t('leaderDay.counter.all'), href: '/finance/payments', aria: t('leaderDay.counter.aria') }}
    >
      {latest.map((p) => {
        const name = p.studentName || formatGatewayLabel(p.gateway)
        const who = p.studentName && p.gradeLevel ? `${name}, ${p.gradeLevel}` : name
        return (
          <Go key={p.id} href={`/finance/payments/${p.id}/receipt`} className="lr">
            <span className="lr-lead" aria-hidden="true" data-clarity-mask="true">
              {initials(name)}
            </span>
            <span className="lr-tx">
              <span className="lr-t" data-clarity-mask="true">{who}</span>
              <span className="lr-s">
                {formatGatewayLabel(p.gateway)} · {formatSchoolTime(p.paidAt ?? p.createdAt, { timeZone: settings.timezone ?? undefined })}
              </span>
            </span>
            <span className="lr-v">{money(p.amount)}</span>
            <Chev />
          </Go>
        )
      })}
    </ListSection>
  )
}

/** The week ahead: exams and calendar days in the next seven days, the first three. */
function ThisWeek({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('dashboard')
  const num = useNum()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const ahead = useCalendarAhead(schoolId, true, today)
  if (!ahead.data) return null
  const last = addDays(today, AHEAD_DAYS)
  const rows = [
    ...(ahead.data.exams ?? []).filter((e) => e.status !== 'draft' && e.status !== 'cancelled').map((e) => ({ day: e.startDate.slice(0, 10), title: e.examName, sub: t('leaderDay.week.exam'), end: null as string | null })),
    ...(ahead.data.blocks ?? []).map((b) => ({ day: b.startDate.slice(0, 10), title: b.blockName, sub: '', end: b.endDate ? b.endDate.slice(0, 10) : null })),
  ]
    .filter((r) => r.title && r.day > today && r.day <= last)
    .sort((a, b) => a.day.localeCompare(b.day))
  if (rows.length === 0) return null
  const weekday = new Intl.DateTimeFormat(i18n.language === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' })
  const opts = { calendar: settings.calendarSystem, language: i18n.language }
  return (
    <ListSection
      id="soon"
      title={t('leaderDay.week.title')}
      foot={{ text: t('leaderDay.week.foot', { count: rows.length, n: num(rows.length) }), link: t('leaderDay.week.all'), href: '/calendar', aria: t('leaderDay.week.aria') }}
    >
      {rows.slice(0, 3).map((r) => (
        <Go key={`${r.day}-${r.title}`} href="/calendar" className="lr">
          <span className="dt" aria-hidden="true">
            <b>{weekday.format(new Date(`${r.day}T00:00:00Z`))}</b>
            <i>{formatSchoolDate(r.day, 'monthDay', opts)}</i>
          </span>
          <span className="lr-tx">
            <span className="lr-t">{r.title}</span>
            {(r.sub || (r.end && r.end !== r.day)) && (
              <span className="lr-s">{r.end && r.end !== r.day ? t('leaderDay.week.until', { date: formatSchoolDate(r.end, 'monthDay', opts) }) : r.sub}</span>
            )}
          </span>
          <Chev />
        </Go>
      ))}
    </ListSection>
  )
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// ---------------------------------------------------------------------------
// Loading keeps the shape of the day
// ---------------------------------------------------------------------------

function DaySkeleton({ phone }: { phone: boolean }) {
  const { t } = useTranslation('dashboard')
  const lead = (
    <section className="dy-lead sk-lead">
      {bar('120px', 12)}
      {bar(phone ? '80%' : '64%', phone ? 30 : 38)}
      {bar(phone ? '90%' : '78%', 14)}
    </section>
  )
  const rows = Array.from({ length: 6 }, (_, i) => (
    <li key={i} className="dy-r sk-r">
      <div className="dy-t">
        {bar('64px', 14)}
        {bar('48px', 12)}
      </div>
      <div className="dy-rail">
        <i />
      </div>
      <div className="dy-c">
        {i < 2 ? (
          <div className="dy-it">
            <span className="sk-tx">
              {bar('56%', 14)}
              {bar('38%', 12)}
            </span>
            {!phone && bar('120px', 32)}
          </div>
        ) : (
          bar(['62%', '48%', '70%', '54%'][i - 2], 14)
        )}
      </div>
    </li>
  ))
  const spine = (
    <section className="dy">
      <ol className="dy-l">{rows}</ol>
    </section>
  )
  return (
    <div aria-busy="true">
      <p className="sr" role="status">
        {t('leaderDay.aria.loading')}
      </p>
      {phone && lead}
      {phone && <div className="jobs">{[0, 1, 2].map((i) => <span key={i}>{bar('150px', 36)}</span>)}</div>}
      <div className="dy-wrap">
        {phone ? spine : <div className="dy-main">{lead}{spine}</div>}
        {!phone && (
          <aside className="dy-side">
            <div className="jobs">
              {bar('140px', 36)}
              {bar('140px', 36)}
            </div>
            {bar('46%', 16)}
            {bar('100%', 120)}
          </aside>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

function useWeekStart(): string {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  return weekDays(today, settings.weekStartsOn === 'monday' ? 1 : 0)[0]
}

export function LeaderDay({ persona, schoolId, fallback }: { persona: Persona; schoolId: string; fallback: ReactNode }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const clock = useClock()
  const phone = useBreakpoint() === 'phone'
  const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches
  const settings = useSettings()
  const now = useSchoolClock(settings.timezone)
  const weekStart = useWeekStart()
  // The week ahead is the principal's; an admin reads it only on a quiet morning, when This week shows.
  const lead: LeaderContent = useLeaderToday(persona, schoolId, { wide: !phone, feesFrom: weekStart, ahead: persona === 'principal' })
  const year = useHomeAcademicYear(schoolId)
  const money = useFinanceSummary(schoolId, persona === 'admin' ? year.data?.name : undefined)
  const detail = useTodayAttendanceDetail(schoolId, year.data?.yearId)
  const periods = useClassPeriods(schoolId)
  const staffTotal = useStaffOnStaff(schoolId, true)

  const empty = (year.isSuccess && !year.data) || detail.classroomsInYear === 0
  const loading = detail.status === 'loading' || periods.isLoading || lead.needs === null
  const unmarked = detail.sections.filter((s) => s.keepsDailyRegister !== false && !s.isComplete)
  const marking = detail.status === 'ready' && detail.sections.length > 0

  const spineRows = daySpine(periods.data?.items ?? [], now)
  const first = spineRows.find((r) => !r.isBreak && r.st !== 'end')
  const onFirst = (row: SpineRow) => row.key === first?.key && (row.st === 'past' || row.st === 'now')
  const items = (row: SpineRow): Item[] => {
    if (!marking || !onFirst(row) || row.st !== 'past' || unmarked.length === 0) return []
    const n = unmarked.length
    // A class named by its grade alone ("7 B") reads as "Grade 7 B" in a sentence.
    const named = (name: string) => (/^\d/.test(name) ? t('leaderDay.grade', { name }) : name)
    const title = n === 1
      ? t('leaderDay.notMarked_one', { a: named(unmarked[0].name) })
      : n === 2
        ? t('leaderDay.notMarked_two', { a: named(unmarked[0].name), b: named(unmarked[1].name) })
        : t('leaderDay.notMarked_many', { n: num(n) })
    // GAP: the kit names the classes' teachers ("Their teachers are …"); the attendance overview sends no teacher.
    return [{ key: 'attendance', tone: 'warning', title, sub: t('leaderDay.periodEnded', { period: row.name, time: clock(row.end) }), btn: { label: t('leaderDay.seeClasses', { count: n, n: num(n) }), href: ATTENDANCE_BOARD_HREF } }]
  }
  // GAP: covers ("Grade 4 A has no teacher", "Find a cover"), timed events on the hour and leave requests before
  // home time are in the approved frame; the backend has no cover, timed-event or leave-queue read for Today yet.
  const rows = foldQuiet(spineRows, (row) => items(row).length > 0 || row.st === 'end')
  const needs = (lead.needs ?? []).filter((r) => r.id !== 'classes' && r.id !== 'setup')
  const late = persona === 'admin' && lead.collected !== null && money.data ? lateInvoicesOf(money.data.aging) : null
  const setup = (lead.needs ?? []).find((r): r is Extract<NeedRow, { id: 'setup' }> => r.id === 'setup')
  const nothingWaits = lead.needsComplete && needs.length === 0 && unmarked.length === 0
  const quiet = (row: SpineRow): string | null => {
    if (row.st === 'end') return nothingWaits ? t('leaderDay.nothingBeforeHome') : null
    if (onFirst(row) && marking && unmarked.length === 0) return t('leaderDay.allTook', { time: clock(row.end) })
    if (row.isBreak) return t('leaderDay.breakMinutes', { n: num(minutesOf(row.end) - minutesOf(row.start)) })
    return null
  }

  const staffToday = useStaffToday(schoolId, true)
  const staff =
    staffTotal && staffToday?.away !== undefined && staffToday.notSignedIn !== undefined
      ? { in: Math.max(0, staffTotal - staffToday.away - staffToday.notSignedIn), total: staffTotal }
      : null

  const body = loading ? (
    <DaySkeleton phone={phone} />
  ) : (
    (() => {
      const leadEl = <Lead persona={persona} now={now} students={detail.students} collected={lead.collected} staff={staff} classes={detail.sections.length} />
      const jobs = <Jobs persona={persona} schoolId={schoolId} />
      const side = (
        <>
          {!phone && jobs}
          <NotOnTheClock rows={needs} late={late} phone={phone} />
          {persona === 'admin' && setup && <SetupCard row={setup} />}
          {persona === 'admin' && <Counter finance={money} now={now} />}
          {/* GAP: the principal's "Staff away" names who is away; the staff summary sends counts only. */}
          {(persona === 'principal' || nothingWaits) && <ThisWeek schoolId={schoolId} />}
        </>
      )
      const spine = rows.length > 0 ? <Spine rows={rows} items={items} quiet={quiet} now={now} /> : null
      const aside = (
        <aside className="dy-side" aria-label={t('leaderDay.aria.side')}>
          {side}
        </aside>
      )
      return phone ? (
        <>
          {leadEl}
          {jobs}
          <div className="dy-wrap">
            {spine}
            {aside}
          </div>
        </>
      ) : (
        <div className="dy-wrap">
          <div className="dy-main">
            {leadEl}
            {spine}
          </div>
          {aside}
        </div>
      )
    })()
  )

  if (empty) return <>{fallback}</>
  return <LeaderFrame phone={phone} touch={touch}>{body}</LeaderFrame>
}

/** "Wednesday, 1 Poush 2083 · 16 December": the frame writes the Gregorian day in full beside a Bikram Sambat one. */
function useLeaderDate(): string {
  const { i18n } = useTranslation()
  const settings = useSettings()
  const day = schoolToday(settings.timezone)
  const ne = i18n.language.startsWith('ne')
  const parts = schoolDateParts(day, 'weekday', { calendar: settings.calendarSystem, timeZone: settings.timezone, language: i18n.language, secondary: true })
  if (!parts) return ''
  if (!parts.secondary) return parts.primary
  const ad = new Intl.DateTimeFormat(ne ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
  return `${parts.primary} · ${ad}`
}

/** The page around the day: the title with the day under it (the approved head), and the offline notice. */
function LeaderFrame({ phone, touch, children }: { phone: boolean; touch: boolean; children: ReactNode }) {
  const { t } = useTranslation('dashboard')
  const date = useLeaderDate()
  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={t('todayPage.title')}>
        <div data-page="today" className="ldy" data-phone="" data-touch="">
          <p className="ldy-date -mt-6 mb-4">{date}</p>
          <OfflineBanner className="mb-3 rounded-xl" />
          {children}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div data-page="today" className="ldy flex flex-col gap-5 px-6 pb-12 pt-2 xl:px-8" {...(touch ? { 'data-touch': '' } : {})}>
      {/* The approved head puts the day under the title, not beside it. */}
      <header className="flex flex-col">
        <h1 className="large-title md:title-1 m-0 text-[rgb(var(--text-primary))]">{t('todayPage.title')}</h1>
        {/* On a touch iPad the page head carries the school line, as the phone's top bar does (kit iPad head). */}
        {touch && <SchoolLine className="mt-0.5" />}
        <p className="ldy-date m-0 mt-1">{date}</p>
      </header>
      <OfflineBanner />
      {children}
    </div>
  )
}

/** The day's shape while Today still learns whether the leader also teaches here: no reads until it knows. */
export function LeaderDayLoading() {
  const phone = useBreakpoint() === 'phone'
  const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches
  return (
    <LeaderFrame phone={phone} touch={touch}>
      <DaySkeleton phone={phone} />
    </LeaderFrame>
  )
}
