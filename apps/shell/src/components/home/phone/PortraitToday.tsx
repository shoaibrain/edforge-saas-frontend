/**
 * Today on an upright phone (#756 §6.1, boards T1 to T5). A root screen titled
 * "Today", like every root screen: no date line and no school switcher (SH-2).
 * Then the role's swipeable card set, "Needs you" one line each (T-4), and the
 * role's day list. Every figure comes from reads Today already makes; the card
 * rules live in `lib/today-cards` and a teacher's day in `lib/teacher-day`.
 * A phone on its side keeps the Today homes it had (PhoneToday).
 */
import { useEffect, useMemo, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { MobilePageFrame, OfflineBanner } from '@edforge/ui'
import { usePermissionCheck } from '@edforge/abac'
import { usePaymentsSummary } from '@edforge/finance-services'
import { formatGatewayLabel } from '@edforge/types'
import { schoolDayOf, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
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
} from '../../../hooks/useHomeData'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { useSettings } from '../../../lib/shell-context'
import { useAttendanceMode } from '../../../hooks/useAttendanceMode'
import { classroomName } from '../../../services/home.service'
import type { PhonePersona } from '../../../lib/phone-persona'
import {
  attendanceCard,
  cashBankSplit,
  classesLeft,
  dueWeekOf,
  effectiveAttendanceMode,
  needsYouRows,
  todayDeck,
  type DeckCard,
  type NeedRow,
  type UpNextCard,
} from '../../../lib/today-cards'
import { clockIn, minutesOf, shortClock, teacherDay, weekdayOf, type DaySection, type RollState } from '../../../lib/teacher-day'
import { DayList, NeedsYou, type DayItem } from './TodayLists'
import { TodayDeck, type DeckAbilities } from './TodayDeck'
import { useNum, useWholeMoney } from './hooks'

const JUST_NOW = 5

interface TodayContent {
  cards: DeckCard[]
  /** False while a source behind the card row is still on its first read: the row waits. */
  settled?: boolean
  /** Null while a source is still answering. */
  needs: NeedRow[] | null
  day?: { title: string; items: DayItem[] }
}

function TodayBody({ cards, settled, needs, day, abilities }: TodayContent & { abilities: DeckAbilities }) {
  return (
    <>
      <TodayDeck cards={cards} settled={settled} abilities={abilities} />
      <NeedsYou rows={needs} />
      {day && <DayList title={day.title} items={day.items} />}
    </>
  )
}

const NO_SETUP: DeckAbilities = { setUpYear: false, setUpClasses: false }

/** The principal and the admin (T1, T2). */
function LeaderToday({ persona, schoolId }: { persona: 'admin' | 'principal'; schoolId: string }) {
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
  // The overview's own mode when it sends one; else the school's setting or its archetype's default.
  const inferredMode = useAttendanceMode()
  const mode = effectiveAttendanceMode(detail.effectiveMode, inferredMode)
  // The dashboard summary is also what the dock's Invoices badge reads (useDraftInvoiceCount).
  const finance = useFinanceSummary(canMoney ? schoolId : null, year.data?.name)
  const fees = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: persona === 'admin' && canMoney })
  const staff = useStaffCantSignIn(schoolId, canStaff)
  const staffLoading = useIsFetching({ queryKey: staffSummaryKey(schoolId) }) > 0
  const exams = useExamResultsReady(schoolId, yearId, canExams)

  const attendance = attendanceCard({
    status: year.isError ? 'failed' : detail.status,
    yearMissing: year.isSuccess && !year.data,
    classroomsInYear: detail.classroomsInYear,
    sections: detail.sections,
    students: detail.students,
    mode,
  })
  const paid = fees.data ? fees.data.completed.count + fees.data.partiallyRefunded.count : 0
  const cards = todayDeck(persona, {
    attendance,
    feesToday: fees.data ? { collected: fees.data.netCollected, payments: paid } : null,
    staffCantSignIn: canStaff ? staff : null,
    examResults: exams.data ?? null,
  })
  const settled = attendance.state !== 'loading' && !staffLoading && !exams.isLoading && !finance.isLoading
  const needs = settled
    ? needsYouRows(persona, {
        classesNotMarked: classesLeft(attendance),
        staffCantSignIn: staff,
        overdueAccounts: canMoney ? finance.data?.accountsOver30 : null,
        examResults: exams.data?.count,
      })
    : null
  // The row waits for each card's first answer, not for a refetch of one it already has.
  const deckSettled = attendance.state !== 'loading' && !fees.isLoading && !(staffLoading && staff === undefined) && !exams.isLoading
  return <TodayBody cards={cards} settled={deckSettled} needs={needs} abilities={abilities} />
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

/** The teacher (T3, T5). */
function TeacherTodayCards({ schoolId }: { schoolId: string }) {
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

  const content = useMemo((): TodayContent => {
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
    const day = periods.data ? teacherDay({ periods: periods.data.items, sections, weekday, now, roll }) : null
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
    const items: DayItem[] =
      day && today.status !== 'no_school'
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
    return { cards, needs, day: { title: t('phoneToday.day.title'), items } }
  }, [mine.isLoading, mine.sections, attendance.isLoading, attendance.sections, detail.sections, mode, periods.isLoading, periods.data, today.status, weekday, now, t, num])

  return <TodayBody {...content} abilities={NO_SETUP} />
}

const rank = (order: readonly string[], id: string) => {
  const i = order.indexOf(id)
  return i === -1 ? order.length : i
}

/** The accountant (T4). */
function AccountantTodayCards({ schoolId }: { schoolId: string }) {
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
  const cards = todayDeck('accountant', {
    takePayment: summary.isLoading ? { state: 'loading' } : summary.data ? { state: 'ready', payments: paid } : { state: 'unavailable' },
    collectedToday: summary.data
      ? { amount: summary.data.netCollected, payments: paid, split: cashBankSplit(finance.data?.cashToday, today, summary.data.netCollected) }
      : null,
    // Late is the owed model's (L-1): the same figure as Finance and Student accounts, and none when its parts disagree.
    overdue: finance.data?.owed.ok
      ? { amount: finance.data.owed.late.amount, invoices: finance.data.owed.late.invoices, accountsOver30: finance.data.accountsOver30 ?? null }
      : null,
    dueThisWeek: dueWeekOf(finance.data?.dueNext7Days),
  })
  const needs = finance.isLoading ? null : needsYouRows('accountant', { overdueAccounts: finance.data?.accountsOver30, draftInvoices: drafts })
  const items: DayItem[] = (finance.data?.recentPayments ?? [])
    .filter((p) => p.status !== 'failed' && schoolDayOf(p.paidAt ?? p.createdAt, settings.timezone) === today)
    .slice(0, JUST_NOW)
    .map((p) => {
      const method = formatGatewayLabel(p.gateway)
      return {
        key: p.id,
        when: num(shortClock(clockIn(settings.timezone, new Date(p.paidAt ?? p.createdAt)))),
        title: p.studentName || method,
        sub: [p.receiptNumber, p.studentName ? method : null].filter(Boolean).join(' · ') || undefined,
        amount: money(p.amount),
      }
    })
  const settled = !summary.isLoading && !year.isLoading && !finance.isLoading
  return <TodayBody cards={cards} settled={settled} needs={needs} day={{ title: t('phoneToday.accountant.justNow'), items }} abilities={NO_SETUP} />
}

export function PortraitToday({ persona, schoolId }: { persona: PhonePersona; schoolId: string }) {
  const { t } = useTranslation('nav')
  return (
    <MobilePageFrame chrome="root" title={t('phoneTabs.today')}>
      {/* Full bleed (review F11): the card row brings its own 16px inset, and the title's 8px sits above it. */}
      <div data-page="phone-today" className="-mx-4 -mt-3 flex flex-col">
        <OfflineBanner className="mx-4 mb-3 rounded-xl" />
        {persona === 'teacher' ? (
          <TeacherTodayCards schoolId={schoolId} />
        ) : persona === 'accountant' ? (
          <AccountantTodayCards schoolId={schoolId} />
        ) : (
          <LeaderToday persona={persona} schoolId={schoolId} />
        )}
      </div>
    </MobilePageFrame>
  )
}
