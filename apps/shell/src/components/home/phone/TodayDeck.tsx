/**
 * The phone Today's card row (#756 §6.1, boards T1 to T4): each card from
 * `todayDeck`, in the boards' words. The figure says the one thing; the
 * caption names its denominator; a button that names a count repeats the
 * remainder of the figure (T-3).
 */
import type { ReactNode } from 'react'
import { CalendarClock, CalendarDays, CircleAlert, UserX, ClipboardCheck, Clock, Coins, KeyRound, Presentation, ReceiptText, Users } from 'lucide-react'
import { Figure, TodayCard, TodayCardRow, type TodayCardProps } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import { useShortMoney } from '../../../hooks/useHomeData'
import { classesLeft, wholePercent, type AttendanceCard, type DeckCard, type UpNextCard } from '../../../lib/today-cards'
import { shortClock } from '../../../lib/teacher-day'
import { ATTENDANCE_BOARD_HREF, FIND_A_STUDENT_HREF, classAttendanceHref } from '../../../lib/today-moments'
import { useGo, useNum, useWholeMoney } from './hooks'
import { roomLabel } from '../../../lib/room-label'

/** What a setup card may offer: only the actions the person can take. */
export interface DeckAbilities {
  setUpYear: boolean
  setUpClasses: boolean
}

/** The card's own shape while its first read is on the way: no numbers. */
function DeckCardSkeleton() {
  const { t } = useTranslation('dashboard')
  return (
    <div
      role="status"
      aria-label={t('phoneToday.loading')}
      className="box-border flex h-53 w-70 flex-none snap-start flex-col gap-3 rounded-[26px] bg-[rgb(var(--background-secondary))] px-4 pb-3.5 pt-4"
    >
      <span className="h-8 w-8 rounded-[10px] bg-[rgb(var(--track))]" />
      <span className="mt-auto h-8 w-3/5 rounded-md bg-[rgb(var(--track))]" />
      <span className="h-4 w-4/5 rounded-md bg-[rgb(var(--track))]" />
      <span className="h-11 w-36 rounded-[22px] bg-[rgb(var(--track))]" />
    </div>
  )
}

/**
 * A card as the phone draws it; `figure` is the same headline split into the
 * number and the rest of its sentence, for the wide band's columns (P-1).
 */
export type CardView = Omit<TodayCardProps, 'variant'> & Pick<Required<TodayCardProps>, 'variant'> & { figure?: { value: string; unit?: string } }

export function useCardView(abilities: DeckAbilities): (card: DeckCard) => CardView | 'loading' | null {
  const { t, i18n } = useTranslation('dashboard')
  const date = (day: string) => formatSchoolDate(day, 'weekday', { language: i18n.language })
  const go = useGo()
  const num = useNum()
  const whole = useWholeMoney()
  const short = useShortMoney()
  const link = (label: string, href: string) => ({ label, href, onPress: go(href) })
  const payments = (n: number) => t('phoneToday.accountant.payments', { count: n, n: num(n) })

  const attendance = (card: AttendanceCard): CardView | 'loading' => {
    const base = { variant: 'brand' as const, icon: ClipboardCheck, eyebrow: t('phoneToday.deck.attendance.label') }
    const board = link(t('phone.today.seeBoard'), ATTENDANCE_BOARD_HREF)
    switch (card.state) {
      case 'loading':
        return 'loading'
      case 'no_year':
        return {
          ...base,
          title: t('phoneToday.deck.attendance.noYear'),
          subtitle: t('phoneToday.deck.attendance.noYearCaption'),
          action: abilities.setUpYear ? link(t('phoneToday.deck.attendance.setUpYear'), '/academics/setup/year') : undefined,
        }
      case 'no_classes':
        return {
          ...base,
          title: t('phoneToday.deck.attendance.noClasses'),
          subtitle: t('phoneToday.deck.attendance.noClassesCaption'),
          action: abilities.setUpClasses ? link(t('phoneToday.deck.attendance.setUpClasses'), '/academics/setup/classes') : undefined,
        }
      case 'no_school':
        return { ...base, title: card.holiday ?? t('phoneToday.deck.noSchool'), subtitle: card.holiday ? t('phoneToday.deck.noSchool') : t('phoneToday.noSchoolSub') }
      case 'unavailable':
        return { ...base, title: t('phoneToday.unavailable'), subtitle: t('phoneToday.attendanceUnavailable'), action: board }
      case 'quiet':
        return { ...base, title: t('phoneToday.deck.attendance.quiet'), subtitle: t('phone.today.quietSub') }
      case 'open': {
        // One sentence on every surface (S3-03, L-2): "113 of 272 marked · 4 of 10 classrooms taken";
        // the share present and the absent only once the day is complete.
        const { students, classes } = card
        const left = classesLeft(card)
        // Complete only when every classroom is taken and every enrolled student is marked (L-2, today-done):
        // a part of the day never reads as its share present.
        const classesDone = !classes || (classes.total > 0 && classes.taken >= classes.total)
        const studentsDone = !students || (students.enrolled > 0 && students.marked >= students.enrolled)
        const complete = (!!classes || !!students) && classesDone && studentsDone
        const rate = complete && students && students.marked > 0 ? students.rate : null
        // The figure large, the rest of the sentence small (board P-1): "113 of 272 marked".
        const figure = (value: number, rest: string) => (
          <>
            {num(value)} <small className="text-[0.45em] font-semibold">{rest}</small>
          </>
        )
        const dueFigure = (node: ReactNode) => (classes ? <Figure name="classroomsDue" value={classes.total}>{node}</Figure> : node)
        const title = students
          ? figure(students.marked, t('phoneToday.deck.attendance.markedRest', { enrolled: num(students.enrolled) }))
          : classes
            ? dueFigure(figure(classes.taken, t('phoneToday.deck.attendance.classesRest', { total: num(classes.total) })))
            : t('phoneToday.deck.attendance.noneMarked')
        const subtitle =
          rate != null && students
            ? classes
              ? t('phoneToday.deck.attendance.done', { rate: num(wholePercent(rate)), absent: num(students.absent ?? 0), total: num(classes.total) })
              : t('phoneToday.deck.attendance.doneStudents', { rate: num(wholePercent(rate)), absent: num(students.absent ?? 0) })
            : students && classes
              ? left
                ? t('phoneToday.deck.attendance.classesTaken', { taken: num(classes.taken), total: num(classes.total), left: num(left) })
                : t('phoneToday.deck.attendance.classesOnly', { taken: num(classes.taken), total: num(classes.total) })
              : undefined
        return {
          ...base,
          title,
          figure: students
            ? { value: num(students.marked), unit: t('phoneToday.deck.attendance.markedRest', { enrolled: num(students.enrolled) }) }
            : classes
              ? { value: num(classes.taken), unit: t('phoneToday.deck.attendance.classesRest', { total: num(classes.total) }) }
              : undefined,
          subtitle: subtitle ? dueFigure(subtitle) : subtitle,
          action: left ? link(t('phone.today.seeClasses', { count: left, n: num(left) }), ATTENDANCE_BOARD_HREF) : board,
        }
      }
    }
  }

  const upNext = (card: UpNextCard): CardView | 'loading' => {
    const base = { variant: 'brand' as const, icon: Presentation, eyebrow: t('phoneToday.deck.upNext.label') }
    switch (card.state) {
      case 'loading':
        return 'loading'
      case 'no_classes':
        return { ...base, title: t('phoneToday.teacher.noClasses'), subtitle: t('phoneToday.teacher.noClassesSub') }
      case 'no_school':
        return { ...base, title: t('phoneToday.deck.noSchool'), subtitle: t('phoneToday.noSchoolSub') }
      case 'done':
        return { ...base, title: t('phoneToday.deck.upNext.allMarked'), subtitle: t('phoneToday.teacher.allMarkedSub') }
      case 'next': {
        const caption = [
          card.subject && !card.name.includes(card.subject) ? card.subject : null,
          card.room ? roomLabel(card.room, (room) => t('phoneToday.deck.upNext.room', { room })) : null,
          card.start && card.end ? t('phoneToday.deck.upNext.time', { start: num(shortClock(card.start)), end: num(shortClock(card.end)) }) : null,
        ].filter(Boolean)
        return {
          ...base,
          title: card.name,
          subtitle: caption.join(' · ') || undefined,
          action: card.take
            ? link(t('phoneToday.teacher.takeAttendance'), classAttendanceHref(card.sectionId))
            : link(t('phoneToday.deck.upNext.open'), `/academics/classrooms/${card.sectionId}`),
        }
      }
    }
  }

  return (card) => {
    switch (card.id) {
      case 'attendance':
        return attendance(card.card)
      case 'upNext':
        return upNext(card.card)
      case 'takePayment': {
        const base = { variant: 'brand' as const, icon: ReceiptText, eyebrow: t('phoneToday.deck.takePayment.label'), subtitle: t('phoneToday.deck.takePayment.caption') }
        // "Find a student" lands in the Accounts search, focused (#777 QA A-8).
        const action = link(t('phoneToday.deck.takePayment.action'), FIND_A_STUDENT_HREF)
        if (card.card.state === 'loading') return 'loading'
        if (card.card.state === 'unavailable') return { ...base, title: t('phoneToday.unavailable'), action }
        const n = card.card.payments
        return {
          ...base,
          title: n > 0 ? <Figure name="paymentsToday" value={n}>{t('phoneToday.deck.takePayment.figure', { n: num(n) })}</Figure> : t('phoneToday.deck.takePayment.none'),
          figure: n > 0 ? { value: num(n), unit: t('todayWide.paymentsToday', { count: n }) } : undefined,
          action,
        }
      }
      case 'fees':
        return {
          variant: 'gold',
          icon: Coins,
          eyebrow: t('phoneToday.deck.fees.label'),
          title: whole(card.collected),
          subtitle: <Figure name="paymentsToday" value={card.payments}>{payments(card.payments)}</Figure>,
          action: link(t('phoneToday.deck.fees.action'), '/finance'),
        }
      case 'signIns':
        return {
          variant: 'orange',
          icon: KeyRound,
          eyebrow: t('phoneToday.deck.signIns.label'),
          title: t('phoneToday.deck.signIns.figure', { count: card.staff, n: num(card.staff) }),
          subtitle: t('phoneToday.deck.signIns.caption'),
          action: link(t('phoneToday.deck.signIns.action'), '/people/staff'),
        }
      case 'exams':
        return {
          variant: 'violet',
          icon: ClipboardCheck,
          eyebrow: t('phoneToday.deck.exams.label'),
          title: <Figure name="readyToPublish" value={card.results}>{t('phoneToday.deck.exams.figure', { count: card.results, n: num(card.results) })}</Figure>,
          subtitle: card.exam ? t('phoneToday.deck.exams.captionExam', { exam: card.exam }) : t('phoneToday.deck.exams.caption'),
          action: link(t('phoneToday.deck.exams.action'), '/academics/exams'),
        }
      case 'notMarked': {
        const names = card.classes.map((c) => c.name)
        const [a, b, c] = names
        const list =
          names.length === 1
            ? a
            : names.length === 2
              ? t('phoneToday.deck.notMarked.two', { a, b })
              : names.length === 3
                ? t('phoneToday.deck.notMarked.three', { a, b, c })
                : t('phoneToday.deck.notMarked.more', { a, b, n: num(names.length - 2) })
        return {
          variant: 'red',
          icon: CircleAlert,
          eyebrow: t('phoneToday.deck.notMarked.label'),
          title: t('phoneToday.deck.notMarked.figure', { count: names.length, n: num(names.length) }),
          subtitle: list,
          action: link(t('phoneToday.deck.notMarked.action'), ATTENDANCE_BOARD_HREF),
        }
      }
      case 'yourDay':
        return {
          variant: 'blue',
          icon: Clock,
          eyebrow: t('phoneToday.deck.yourDay.label'),
          title: t('phoneToday.deck.yourDay.figure', { count: card.classes, n: num(card.classes) }),
          subtitle: card.nextFree
            ? t('phoneToday.deck.yourDay.nextFree', { time: num(shortClock(card.nextFree)) })
            : card.lastEnd
              ? t('phoneToday.deck.yourDay.lastEnds', { time: num(shortClock(card.lastEnd)) })
              : undefined,
          action: link(t('phoneToday.deck.yourDay.action'), '/academics/classrooms'),
        }
      case 'collected':
        return {
          variant: 'gold',
          icon: Coins,
          eyebrow: t('phoneToday.accountant.collectedToday'),
          title: whole(card.amount),
          subtitle: card.split
            ? t('phoneToday.deck.collected.split', { cash: whole(card.split.cash), bank: whole(card.split.bank) })
            : payments(card.payments),
          action: link(t('phoneToday.deck.collected.action'), '/finance/payments'),
        }
      case 'overdue': {
        const invoices = t('phoneToday.deck.overdue.invoices', { count: card.invoices, n: num(card.invoices) })
        return {
          variant: 'red',
          icon: CircleAlert,
          eyebrow: t('phoneToday.deck.overdue.label'),
          title: <Figure name="late" value={card.amount}>{short(card.amount)}</Figure>,
          // Accounts, as the server counts them; never summed from the aging buckets.
          subtitle: card.accountsOver30
            ? t('phoneToday.deck.overdue.over30', { invoices, count: card.accountsOver30, n: num(card.accountsOver30) })
            : invoices,
          action: link(t('phoneToday.deck.overdue.action'), '/finance/accounts'),
        }
      }
      case 'dueWeek':
        return {
          variant: 'blue',
          icon: CalendarClock,
          eyebrow: t('phoneToday.deck.dueWeek.label'),
          title: short(card.amount),
          subtitle: t('phoneToday.deck.dueWeek.detail', {
            accounts: t('phoneToday.deck.dueWeek.accounts', { count: card.accounts, n: num(card.accounts) }),
            invoices: t('phoneToday.deck.overdue.invoices', { count: card.invoices, n: num(card.invoices) }),
          }),
          action: link(t('phoneToday.deck.dueWeek.action'), '/finance/invoices'),
        }
      case 'comingUp':
        return {
          variant: 'blue',
          icon: CalendarDays,
          eyebrow: t('phoneToday.deck.comingUp.label'),
          title: card.title,
          subtitle: date(card.date),
          action: link(t('phoneToday.deck.comingUp.action'), '/calendar'),
        }
      case 'staffAway':
        return {
          variant: 'orange',
          icon: UserX,
          eyebrow: t('phoneToday.deck.staffAway.label'),
          title: t('phoneToday.deck.staffAway.figure', { count: card.count, n: num(card.count) }),
          subtitle: t('phoneToday.deck.staffAway.caption'),
          action: link(t('phoneToday.deck.staffAway.action'), '/calendar'),
        }
      case 'marks':
        return {
          variant: 'blue',
          icon: ClipboardCheck,
          eyebrow: t('phoneToday.deck.marks.label'),
          title: card.exam,
          subtitle: t('phoneToday.deck.marks.progress', { entered: num(card.entered), total: num(card.total) }),
          action: link(t('phoneToday.deck.marks.action'), `/academics/exams/${card.examId}?tab=marks`),
        }
      case 'yourStudents':
        return {
          variant: 'blue',
          icon: Users,
          eyebrow: t('phoneToday.deck.yourStudents.label'),
          title: t('phoneToday.deck.yourStudents.figure', { count: card.count, n: num(card.count) }),
          action: link(t('phoneToday.deck.yourStudents.action'), '/academics/students'),
        }
    }
  }
}

/**
 * The row in its final order or not at all: until the lead card and every
 * source behind the row (`settled`) have answered, it shows the lead card's
 * skeleton alone, so a later card never shows ahead of the lead card or
 * shifts the row when an earlier one arrives (#777 QA 12). Once settled, a
 * card with nothing to say is left out as before.
 */
export function TodayDeck({ cards, abilities, settled = true }: { cards: DeckCard[]; abilities: DeckAbilities; settled?: boolean }) {
  const { t } = useTranslation('dashboard')
  const view = useCardView(abilities)
  const lead = cards[0]
  const waiting = !settled || (lead !== undefined && view(lead) === 'loading')
  const shown: ReactNode[] = waiting
    ? [<DeckCardSkeleton key={lead?.id ?? 'lead'} />]
    : cards.flatMap((card) => {
        const v = view(card)
        if (v === null) return []
        if (v === 'loading') return [<DeckCardSkeleton key={card.id} />]
        const { figure: _figure, ...props } = v
        return [<TodayCard key={card.id} {...props} />]
      })
  return (
    <TodayCardRow label={t('phoneToday.deck.label')}>
      {shown}
    </TodayCardRow>
  )
}
