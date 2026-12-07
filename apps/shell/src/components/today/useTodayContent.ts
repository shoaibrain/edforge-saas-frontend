/**
 * Today's content per role, the one source for every width (#756 §6.1, P-1):
 * the phone's card row and lists (PortraitToday) and the wide band (WideToday)
 * read the same hooks, so a figure is the same number on a phone, a tablet
 * and a desktop, and no width has a second fetch path for it. The card rules
 * live in `lib/today-cards`, a teacher's day in `lib/teacher-day`.
 *
 * Beyond the cards, each role hands the wide band its picture strip: the
 * classrooms today (admin, principal), the teacher's periods, the
 * accountant's payments. They are selectors over the same reads.
 */
import { useEffect, useMemo, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { usePermissionCheck } from '@edforge/abac'
import { usePaymentsSummary } from '@edforge/finance-services'
import { formatGatewayLabel } from '@edforge/types'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { ScaleRoom } from '@edforge/ui'
import {
  staffSummaryKey,
  useDraftInvoiceCount,
  useExamResultsReady,
  useFinanceSummary,
  useHomeAcademicYear,
  useHomeTeacherSections,
  useSectionAttendanceItems,
  useStaffCantSignIn,
  useTodayAttendance,
  useTodayAttendanceDetail,
} from '../../hooks/useHomeData'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { useOptionalShell, useSettings } from '../../lib/shell-context'
import { useAttendanceMode } from '../../hooks/useAttendanceMode'
import { classroomName } from '../../services/home.service'
import {
  attendanceCard,
  cashBankSplit,
  classesLeft,
  dueWeekOf,
  effectiveAttendanceMode,
  needsYouRows,
  setupProgress,
  todayDeck,
  type DeckCard,
  type DeckId,
  type NeedRow,
  type UpNextCard,
} from '../../lib/today-cards'
import { classAttendanceHref } from '../../lib/today-moments'
import { clockIn, minutesOf, shortClock, teacherDay, weekdayOf, type DayRow, type DaySection, type RollState } from '../../lib/teacher-day'
import type { DayItem } from '../home/phone/TodayLists'
import type { DeckAbilities } from '../home/phone/TodayDeck'
import { useNum, useWholeMoney } from '../home/phone/hooks'

const JUST_NOW = 5

export interface TodayContent {
  cards: DeckCard[]
  /** False while a source behind the card row is still on its first read: the row waits. */
  settled?: boolean
  /** Null while a source is still answering. */
  needs: NeedRow[] | null
  day?: { title: string; items: DayItem[] }
  abilities: DeckAbilities
  /**
   * Every source behind Needs you has answered with data (or is not the
   * person's to read): only then may an empty list say that nothing needs
   * them. A failed or missing read leaves it false (today-done).
   */
  needsComplete: boolean
}

/** The admin's and the principal's strip: the classrooms expected today. Null while unknown. */
export interface LeaderContent extends TodayContent {
  rooms: ScaleRoom[] | null
  /** The year's open classrooms and the students enrolled, for the band's head row; null when not known. */
  facts: { classrooms: number | null; students: number | null }
  /** Columns shown for information only: the principal has no Finance place, so fees today opens nothing. */
  readOnly: DeckId[]
}

/** The teacher's strip: today's periods in timetable order. Null while unknown or on a day off. */
export interface TeacherContent extends TodayContent {
  periods: DayRow[] | null
  /** The teacher's classes today, from the timetable; null when it is not known or there is no school. */
  classes: number | null
}

/** One of today's payments as the accountant's strip draws it: a block sized by its amount. */
export interface PaymentBlock {
  id: string
  amount: number
  cash: boolean
  /** "HH:MM" in the school's zone. */
  at: string
}

/** The accountant's strip: today's payments the summary lists, oldest first. */
export interface AccountantContent extends TodayContent {
  payments: { blocks: PaymentBlock[]; paid: number; split: { cash: number; bank: number } | null } | null
}

const NO_SETUP: DeckAbilities = { setUpYear: false, setUpClasses: false }

/** A classroom's short code for its tile: the name from its first digit ("Grade 7 A" → "7 A"), else the name. */
export function roomCode(name: string): string {
  const m = /\d.*$/.exec(name)
  return m ? m[0] : name
}

/**
 * The principal and the admin (T1, T2). `wide` adds what only the wide band
 * shows: the principal's fees today, read-only (board P-1 2).
 */
export function useLeaderToday(persona: 'admin' | 'principal', schoolId: string, { wide = false }: { wide?: boolean } = {}): LeaderContent {
  const check = usePermissionCheck()
  const can = (action: 'view' | 'edit', resource: Parameters<typeof check>[0]['resource']) => check({ action, resource, schoolId })
  const canMoney = can('view', 'billing')
  const canStaff = can('view', 'staff')
  const canExams = can('view', 'assessments')
  const abilities: DeckAbilities = { setUpYear: can('edit', 'scheduling'), setUpClasses: can('view', 'settings:school') }

  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const detail = useTodayAttendanceDetail(schoolId, yearId)
  // The same overview and classroom reads, for each classroom's counts on the strip.
  const roll = useSectionAttendanceItems(schoolId, yearId)
  // The overview's own mode when it sends one; else the school's setting or its archetype's default.
  const inferredMode = useAttendanceMode()
  const mode = effectiveAttendanceMode(detail.effectiveMode, inferredMode)
  // The dashboard summary is also what the dock's Invoices badge reads (useDraftInvoiceCount).
  const finance = useFinanceSummary(canMoney ? schoolId : null, year.data?.name)
  const fees = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: (persona === 'admin' || wide) && canMoney })
  const staff = useStaffCantSignIn(schoolId, canStaff)
  const staffLoading = useIsFetching({ queryKey: staffSummaryKey(schoolId) }) > 0
  const exams = useExamResultsReady(schoolId, yearId, canExams)
  const setup = useSchoolSetup(persona, {
    hasYear: year.isSuccess ? !!year.data : year.isError ? true : null,
    classrooms: detail.classroomsInYear,
    students: detail.studentsInYear,
  })

  const attendance = attendanceCard({
    status: year.isError ? 'failed' : detail.status,
    yearMissing: year.isSuccess && !year.data,
    classroomsInYear: detail.classroomsInYear,
    sections: detail.sections,
    students: detail.students,
    mode,
  })
  const paid = fees.data ? fees.data.completed.count + fees.data.partiallyRefunded.count : 0
  const cards = todayDeck(
    persona,
    {
      attendance,
      feesToday: fees.data ? { collected: fees.data.netCollected, payments: paid } : null,
      staffCantSignIn: canStaff ? staff : null,
      examResults: exams.data ?? null,
    },
    { wide },
  )
  const settled = attendance.state !== 'loading' && !staffLoading && !exams.isLoading && !finance.isLoading
  const needs = settled
    ? needsYouRows(persona, {
        classesNotMarked: classesLeft(attendance),
        staffCantSignIn: staff,
        overdueAccounts: canMoney ? finance.data?.accountsOver30 : null,
        examResults: exams.data?.count,
        setup,
      })
    : null
  // The row waits for each card's first answer, not for a refetch of one it already has.
  const deckSettled = attendance.state !== 'loading' && !fees.isLoading && !(staffLoading && staff === undefined) && !exams.isLoading

  // The strip counts the classrooms the attendance card counts (T-1): under a once-a-day policy, the register ones.
  const rooms = useMemo((): ScaleRoom[] | null => {
    if (detail.status !== 'ready' || roll.isLoading) return null
    const counted = new Set(
      (mode === 'daily_presence' && detail.sections.some((s) => s.keepsDailyRegister === true)
        ? detail.sections.filter((s) => s.keepsDailyRegister === true)
        : detail.sections
      ).map((s) => s.sectionId),
    )
    const complete = new Map(detail.sections.map((s) => [s.sectionId, s.isComplete]))
    return roll.sections
      .filter((s) => counted.has(s.sectionId))
      .map((s) => {
        const taken = complete.get(s.sectionId) === true
        const words = s.name.trim().split(/\s+/)
        // The grade is the name without its section ("Grade 7 A" → "Grade 7"), for the rows of a large school.
        const grade = words.length > 1 ? words.slice(0, -1).join(' ') : s.name
        return {
          id: s.sectionId,
          name: s.name,
          code: roomCode(s.name),
          grade,
          gradeShort: roomCode(grade),
          students: s.studentCount ?? 0,
          // Who attended, only once the roll is complete and the server counts them; never a seat count.
          present: taken && s.presentCount !== undefined ? s.presentCount : null,
          taken,
          href: taken ? `/academics/classrooms/${s.sectionId}` : classAttendanceHref(s.sectionId),
        }
      })
  }, [detail.status, detail.sections, roll.isLoading, roll.sections, mode])

  return {
    cards,
    settled: deckSettled,
    needs,
    abilities,
    rooms,
    facts: { classrooms: detail.classroomsInYear, students: detail.students?.enrolled ?? null },
    readOnly: persona === 'principal' ? ['fees'] : [],
    needsComplete:
      needs !== null &&
      (attendance.state === 'open' || attendance.state === 'quiet' || attendance.state === 'no_school') &&
      (!canStaff || staff !== undefined) &&
      (!canExams || exams.data !== undefined) &&
      (!canMoney || finance.data?.accountsOver30 !== undefined),
  }
}

const SETUP_DISMISSED_PREFIX = 'edforge-getting-started-dismissed-'

/**
 * The getting-started checklist as admin Today's first Needs you row (S9-07):
 * shown to an admin after onboarding until the steps Today can check are done
 * or the guide was dismissed. It reads only what Today already loaded: the
 * year and the year's classrooms. A failed year read does not hold the row.
 */
function useSchoolSetup(
  persona: 'admin' | 'principal',
  facts: { hasYear: boolean | null; classrooms: number | null; students: number | null },
) {
  const shell = useOptionalShell()
  const tenantId = shell?.user?.tenantId
  const onboarded = !!shell?.onboardingCompletedAt
  if (persona !== 'admin' || !onboarded || !tenantId) return null
  let dismissed = false
  try {
    dismissed = !!localStorage.getItem(`${SETUP_DISMISSED_PREFIX}${tenantId}`)
  } catch {
    /* storage blocked: show it */
  }
  if (dismissed) return null
  return setupProgress({ hasSchool: true, ...facts })
}

/** "HH:MM" in the school's zone, kept current to the minute while Today is open. */
function useSchoolClock(timeZone: string | null | undefined): string {
  const [now, setNow] = useState(() => clockIn(timeZone))
  useEffect(() => {
    setNow(clockIn(timeZone))
    const timer = setInterval(() => setNow(clockIn(timeZone)), 60_000)
    return () => clearInterval(timer)
  }, [timeZone])
  return now
}

const rank = (order: readonly string[], id: string) => {
  const i = order.indexOf(id)
  return i === -1 ? order.length : i
}

/** The teacher (T3, T5). */
export function useTeacherToday(schoolId: string): TeacherContent {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const settings = useSettings()
  const now = useSchoolClock(settings.timezone)
  const weekday = weekdayOf(schoolToday(settings.timezone))
  const year = useHomeAcademicYear(schoolId)
  const yearId = year.data?.yearId
  const mine = useHomeTeacherSections(schoolId, yearId)
  const attendance = useSectionAttendanceItems(schoolId, yearId)
  // The same overview and classroom reads, for each classroom's register flag.
  const detail = useTodayAttendanceDetail(schoolId, yearId)
  // The overview's own mode when it sends one; else the school's setting or its archetype's default.
  const inferredMode = useAttendanceMode()
  const mode = effectiveAttendanceMode(detail.effectiveMode, inferredMode)
  const today = useTodayAttendance(schoolId, yearId)
  // The bell schedule with the first wave, not after the sections: one small read, cached.
  const periods = useClassPeriods(schoolId)

  return useMemo((): TeacherContent => {
    const loading = mine.isLoading || (mine.sections.length > 0 && (attendance.isLoading || periods.isLoading))
    // Today's roll, only when the overview answered: its failure lists classrooms with no status.
    // A once-a-day school takes it in the register classrooms only, so a subject teacher has none (T-1);
    // with no classroom marked as one, the overview's own list stands.
    const register = new Set(detail.sections.filter((s) => s.keepsDailyRegister === true).map((s) => s.sectionId))
    const due = (id: string) => mode !== 'daily_presence' || register.size === 0 || register.has(id)
    const roll = new Map<string, RollState>(today.status === 'ready' ? attendance.sections.filter((s) => due(s.sectionId)).map((s) => [s.sectionId, s.status]) : [])
    const sections: DaySection[] = mine.sections.map((s) => ({
      sectionId: s.sectionId,
      name: classroomName(s),
      subject: s.courseName,
      room: s.roomNumber ?? s.locationRoomNumber ?? null,
      meetings: s.meetings,
      classPeriodId: s.classPeriodId,
    }))
    // A bell schedule answered without its list is no timetable, not an empty day.
    const day = periods.data?.items ? teacherDay({ periods: periods.data.items, sections, weekday, now, roll }) : null
    const started = (id: string) => {
      const row = day?.rows.find((r) => r.kind === 'class' && r.sectionId === id)
      return !day || !row || minutesOf(row.start) <= minutesOf(now)
    }
    // Classes still to mark, in timetable order; once the timetable is known, only those that have begun.
    const order = day ? day.rows.flatMap((r) => (r.kind === 'class' ? [r.sectionId] : [])) : []
    const toMark = sections
      .filter((s) => roll.has(s.sectionId) && roll.get(s.sectionId) !== 'taken')
      .sort((a, b) => rank(order, a.sectionId) - rank(order, b.sectionId))

    let upNext: UpNextCard
    if (loading) upNext = { state: 'loading' }
    else if (sections.length === 0) upNext = { state: 'no_classes' }
    else if (today.status === 'no_school') upNext = { state: 'no_school' }
    else if (day?.next) {
      const n = day.next
      upNext = { state: 'next', sectionId: n.sectionId, name: n.name, subject: n.subject, room: n.room, start: n.start, end: n.end, take: n.roll !== undefined && n.roll !== 'taken' }
    } else if (toMark.length > 0) {
      const n = toMark[0]
      upNext = { state: 'next', sectionId: n.sectionId, name: n.name, subject: n.subject, room: n.room, start: null, end: null, take: true }
    } else upNext = { state: 'done' }

    const cards = todayDeck('teacher', {
      upNext,
      yourDay: day && day.classes > 0 && today.status !== 'no_school' ? { classes: day.classes, nextFree: day.nextFree, lastEnd: day.lastEnd } : null,
    })
    const needs = loading ? null : needsYouRows('teacher', { myClassesNotMarked: toMark.filter((s) => started(s.sectionId)).map(({ sectionId, name }) => ({ sectionId, name })) })
    const pill = { taken: { tone: 'success', label: t('phoneToday.day.taken') }, next: { tone: 'info', label: t('phoneToday.day.next') }, notTaken: { tone: 'warning', label: t('phoneToday.day.notTaken') } } as const
    const showDay = !!day && today.status !== 'no_school'
    const items: DayItem[] = showDay
      ? day.rows.map((r) =>
          r.kind === 'class'
            ? {
                key: r.key,
                when: num(shortClock(r.start)),
                title: r.subject && !r.name.includes(r.subject) ? t('phoneToday.day.classTitle', { name: r.name, subject: r.subject }) : r.name,
                sub: r.room ? t('phoneToday.deck.upNext.room', { room: r.room }) : undefined,
                pill: r.pill ? pill[r.pill] : undefined,
                done: r.done,
              }
            : { key: r.key, when: num(shortClock(r.start)), title: r.kind === 'free' ? t('phoneToday.day.free') : r.name, done: r.done },
        )
      : []
    return {
      cards,
      needs,
      day: { title: t('phoneToday.day.title'), items },
      abilities: NO_SETUP,
      periods: showDay && day.rows.length > 0 ? day.rows : null,
      classes: showDay && day.classes > 0 ? day.classes : null,
      needsComplete: needs !== null && (today.status === 'ready' || today.status === 'no_school'),
    }
  }, [mine.isLoading, mine.sections, attendance.isLoading, attendance.sections, detail.sections, mode, periods.isLoading, periods.data, today.status, weekday, now, t, num])
}

/** The accountant (T4). */
export function useAccountantToday(schoolId: string): AccountantContent {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useWholeMoney()
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const summary = usePaymentsSummary(schoolId, { from: today, to: today })
  const year = useHomeAcademicYear(schoolId)
  const finance = useFinanceSummary(schoolId, year.data?.name)
  const drafts = useDraftInvoiceCount(schoolId, true)

  const paid = summary.data ? summary.data.completed.count + summary.data.partiallyRefunded.count : 0
  const split = summary.data ? cashBankSplit(finance.data?.cashToday, today, summary.data.netCollected) : null
  const cards = todayDeck('accountant', {
    takePayment: summary.isLoading ? { state: 'loading' } : summary.data ? { state: 'ready', payments: paid } : { state: 'unavailable' },
    collectedToday: summary.data ? { amount: summary.data.netCollected, payments: paid, split } : null,
    // Late is the owed model's (L-1): the same figure as Finance and Student accounts, and none when its parts disagree.
    overdue: finance.data?.owed.ok
      ? { amount: finance.data.owed.late.amount, invoices: finance.data.owed.late.invoices, accountsOver30: finance.data.accountsOver30 ?? null }
      : null,
    dueThisWeek: dueWeekOf(finance.data?.dueNext7Days),
  })
  const needs = finance.isLoading ? null : needsYouRows('accountant', { overdueAccounts: finance.data?.accountsOver30, draftInvoices: drafts })
  const todays = (finance.data?.recentPayments ?? []).filter((p) => p.status !== 'failed' && schoolDayOf(p.paidAt ?? p.createdAt, settings.timezone) === today)
  const items: DayItem[] = todays.slice(0, JUST_NOW).map((p) => {
    const method = formatGatewayLabel(p.gateway)
    return {
      key: p.id,
      when: num(shortClock(clockIn(settings.timezone, new Date(p.paidAt ?? p.createdAt)))),
      title: p.studentName || method,
      sub: [p.receiptNumber, p.studentName ? method : null].filter(Boolean).join(' · ') || undefined,
      amount: money(p.amount),
      href: `/finance/payments/${p.id}/receipt`,
    }
  })
  const settled = !summary.isLoading && !year.isLoading && !finance.isLoading
  // The strip: the day's payments the summary lists, oldest first, one block each.
  const blocks: PaymentBlock[] = todays
    .map((p) => ({ id: p.id, amount: p.amount, cash: p.gateway === 'cash', at: clockIn(settings.timezone, new Date(p.paidAt ?? p.createdAt)), ts: Date.parse(p.paidAt ?? p.createdAt) }))
    .sort((a, b) => a.ts - b.ts)
    .map(({ ts: _ts, ...block }) => block)
  return {
    cards,
    settled,
    needs,
    day: { title: t('phoneToday.accountant.justNow'), items },
    abilities: NO_SETUP,
    payments: settled && finance.data && summary.data ? { blocks, paid, split } : null,
    needsComplete: needs !== null && finance.data?.accountsOver30 !== undefined && drafts !== undefined,
  }
}
