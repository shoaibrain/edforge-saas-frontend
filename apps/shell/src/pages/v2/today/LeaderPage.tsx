/**
 * The admin, principal and vice principal Today, wired to the school's
 * records: reads in, LeaderTodayView out, drawn by LeaderToday on the
 * Overview kit. What isn't read stays off; what can't be read says so.
 */
import { useMemo, type ReactNode } from 'react'
import { Banknote, CalendarPlus, FileText, MessageSquare, UserPlus, Users } from 'lucide-react'
import { usePermissionCheck } from '@edforge/abac'
import { Avatar, OverviewPill, buttonVariants } from '@edforge/ui'
import { useAttendanceToday, useStaffToday, useStudentsEnrolled, known } from '@edforge/api-client/hooks'
import { schoolToday, weekDays } from '@edforge/date-utils'
import { useLateBills, usePaymentsSummary } from '@edforge/finance-services'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolClock } from './useSchoolClock'
import { useWholeMoney } from '../../../components/home/phone/hooks'
import { LeaderToday, type LeaderTodayView, type TodayParts } from './LeaderToday'
import { COUNTER_TITLE, counterWords, lateBillsNeed, leaderEyebrow, leaderJobs, type JobGlyph } from './model/leader-page'
import { leadFigures, leadSentence } from './model/words'
import { useLeaderDay } from './useLeaderDay'
import { useStaffAway, type StaffAway } from './useStaffAway'
import { STAFF_AWAY_TITLE } from './model/staff-away'
import { useQuery } from '@tanstack/react-query'
import { tenantService } from '@/services/tenant.service'
import { PageTitle } from '../PageTitle'
import { longDay } from '../long-day'
import { useFramePage } from '@edforge/config/dock-place'

const GLYPH: Record<JobGlyph, ReactNode> = {
  payment: <Banknote aria-hidden="true" />,
  admit: <UserPlus aria-hidden="true" />,
  message: <MessageSquare aria-hidden="true" />,
  cover: <Users aria-hidden="true" />,
  event: <CalendarPlus aria-hidden="true" />,
}

const FINANCE_TILE = <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-area-finance-soft text-area-finance-ink"><FileText aria-hidden="true" /></span>

/** Where a design link opens on uat (placeHref); null while nothing there opens it, and then the button stays off (TD-1). */
export type PlaceHref = (to: string, params?: Readonly<Record<string, string>>) => string | null

function withHref<A extends { to: string }>(a: A | undefined, href: PlaceHref): A | undefined {
  const to = a && href(a.to)
  return a && to ? { ...a, to } : undefined
}

function pill(a: { label: string; to: string }, href: PlaceHref) {
  const to = href(a.to)
  return to ? <OverviewPill href={to}>{a.label}</OverviewPill> : undefined
}

function footOf(f: { text?: string; label: string; to: string; aria: string } | undefined, href: PlaceHref) {
  const to = f && href(f.to)
  return f && to ? { text: f.text, label: f.label, to, aria: f.aria } : undefined
}

function staffBlock(away: StaffAway, href: PlaceHref): LeaderTodayView['blocks'] {
  if (away.state === 'failed') return [{ key: 'staff', title: STAFF_AWAY_TITLE, rows: [], failed: { what: 'staff attendance', retry: away.retry } }]
  if (away.state !== 'ready' || !away.view) return []
  const v = away.view
  return [{
    key: 'staff',
    title: STAFF_AWAY_TITLE,
    summary: v.summary,
    rows: v.rows.map((r) => ({
      key: r.key, round: true, lead: <Avatar name={r.name} personKind="staff" />, title: r.name, sub: r.sub, subTone: r.warning ? 'warning' as const : undefined, value: r.subject,
      href: href('staff-profile', { staffId: r.staffId }) ?? undefined,
    })),
    foot: footOf(v.foot, href),
  }]
}

const PARTS: TodayParts = {
  Filled: ({ to, children }) => <a className={buttonVariants({ variant: 'filled' })} href={to}>{children}</a>,
}

export function LeaderPage({ persona, schoolId, href }: { persona: 'admin' | 'principal' | 'vice-principal'; schoolId: string; href: PlaceHref }) {
  const check = usePermissionCheck()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  useFramePage()
  const now = useSchoolClock(settings.timezone)
  const money = useWholeMoney()
  const canMoney = persona !== 'vice-principal' && check({ action: 'view', resource: 'billing', schoolId })
  const canStaff = check({ action: 'view', resource: 'staff', schoolId })

  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const enrolled = useStudentsEnrolled(schoolId, yearId)
  const attendance = useAttendanceToday(schoolId, yearId, today)
  const staff = useStaffToday(schoolId, { canRead: canStaff })
  const week = weekDays(today, settings.weekStartsOn === 'monday' ? 1 : 0)
  const collected = usePaymentsSummary(schoolId, { from: week[0], to: today }, { enabled: canMoney && persona === 'admin' })
  const { data: till, isError: tillFailed, refetch: refetchTill } = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: canMoney && persona === 'admin' })
  const late = useLateBills(schoolId, { canRead: canMoney && persona === 'admin' })
  const away = useStaffAway(schoolId, today, { canRead: canStaff && persona !== 'admin' })
  const day = useLeaderDay(schoolId, today, now, { canStaff, yearId })
  // The year planner's read, so the cache is shared: "· Winter term" after the date.
  const terms = useQuery({ queryKey: ['grading-periods', schoolId, yearId], queryFn: () => tenantService.getGradingPeriods(schoolId, yearId!), enabled: !!yearId, staleTime: 5 * 60_000 })
  const term = terms.data?.find((t) => t.startDate <= today && today <= t.endDate)?.name

  const view = useMemo<LeaderTodayView>(() => {
    // A disabled read can still hold another page's cached answer: money shows only where this person sees it.
    const office = canMoney && persona === 'admin'
    const need = office ? lateBillsNeed(late.count, late.amount, money) : null
    const desk = office && till ? counterWords({ count: till.totalCount, total: till.netCollected, asOf: now, latest: [] }, money) : null
    return {
      loading: day.state === 'loading' || enrolled.state === 'loading',
      eyebrow: leaderEyebrow(now) ?? '',
      sentence: leadSentence(attendance.in, enrolled) ?? '',
      figures: leadFigures({
        collectedWeek: office && collected.data ? money(collected.data.netCollected) : null,
        staffIn: [staff.in, staff.onStaff],
        inSession: day.inSession != null ? known(day.inSession) : undefined,
      }),
      rows: day.rows.map((r) => ({ ...r, items: r.items.map((it) => ({ ...it, action: withHref(it.action, href) })) })),
      jobs: leaderJobs(persona, { takesPayments: canMoney }).flatMap((j) => {
        const to = href(j.to)
        return to ? [{ key: j.key, label: j.label, to, icon: GLYPH[j.glyph] }] : []
      }),
      needs: [
        ...(need ? [{ key: need.key, tile: FINANCE_TILE, title: need.title, sub: need.sub, subTone: need.subTone, action: pill(need.action, href) }] : []),
      ],
      blocks: desk
        ? [{ key: 'counter', title: desk.title, summary: desk.summary, rows: [], foot: footOf(desk.foot, href) }]
        : office && tillFailed
          ? [{ key: 'counter', title: COUNTER_TITLE, rows: [], failed: { what: 'payments', retry: () => void refetchTill() } }]
          : staffBlock(away, href),
    }
  }, [away, persona, late.count, late.amount, money, till, tillFailed, refetchTill, now, attendance.in, enrolled, collected.data, staff.in, staff.onStaff, day, canMoney, href])

  return (
    <>
      <PageTitle title="Today" line={term ? `${longDay(today)} · ${term}` : longDay(today)} />
      <LeaderToday view={view} parts={PARTS} />
    </>
  )
}
