/**
 * A teacher's Classes (design v2 `classes/list`, teacher): no table, one card
 * per class they teach. Each card answers "what do I do in this class next,
 * and where": the next period and its room, then the one thing due, Take
 * attendance while the class isn't marked and they teach it today; otherwise
 * today's attendance. Their own homeroom class comes first, then the others
 * by when they teach there next.
 */
import { useMemo } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { MapPin, UserCheck } from 'lucide-react'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { minutesOf, periodClockLabel } from '@edforge/date-utils'
import { Button, EmptyState, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { clockMinutes, periodsOn, type PeriodLike } from '../../../lib/teacher-classes'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import type { PhoneClassRow } from '../classrooms/usePhoneClasses'
import type { Classes } from './useClasses'
import { ClassCode } from './classes-sheet'
import { scoresDue, useScoring } from './useScoresDue'
import type { ClassRow } from './classes-model'

type Translate = (k: string, o?: Record<string, unknown>) => string

export interface TeacherCard {
  row: ClassRow
  mine: PhoneClassRow[]
  homeroom: boolean
  subjects: string[]
}

export function teacherCards(c: Pick<Classes, 'data' | 'rows'>): TeacherCard[] {
  const { data, rows } = c
  const staffId = data.staffId
  if (!staffId) return []
  const byOpen = new Map(rows.map((r) => [r.id, r]))
  const out: TeacherCard[] = []
  for (const s of data.sections) {
    const row = byOpen.get(s.openId)
    if (!row) continue
    const mine = data.rows.filter((r) => r.mine && s.classroomIds.includes(r.id))
    // Only a register classroom says so: in a list of their own classrooms, teaching every one of a section proves nothing.
    const homeroom = data.rows.some((r) => s.classroomIds.includes(r.id) && r.register && r.teacherId === staffId)
    if (mine.length === 0 && !homeroom) continue
    const subjects = [...new Set(mine.filter((r) => !r.register && r.subject).map((r) => r.subject))]
    out.push({ row, mine, homeroom, subjects })
  }
  return out
}

/** "Homeroom teacher of 8 B · 5 classes". */
export function teacherSubtitle(cards: readonly TeacherCard[], t: Translate, num: (n: number) => string): string {
  const own = cards.filter((c) => c.homeroom).map((c) => c.row.code)
  return [
    ...(own.length ? [t('classes.teacher.homeroomOf', { name: own.join(', ') })] : []),
    ...(cards.length ? [t('classes.teacher.classes', { count: cards.length, value: num(cards.length) })] : []),
  ].join(' · ')
}

type NextWhen = { kind: 'now' } | { kind: 'soon'; minutes: number } | { kind: 'today' } | { kind: 'tomorrow' } | { kind: 'day'; weekday: number }

export interface NextLesson {
  classroom: PhoneClassRow
  start: string
  when: NextWhen
}

/**
 * When the teacher is next in this class: the period running now, one
 * starting within the hour ("in 12 minutes"), later today, or the next
 * school day it meets. `now` is minutes since midnight in the school's zone.
 */
export function nextLesson(mine: readonly PhoneClassRow[], periods: readonly PeriodLike[], weekday: number, now: number, schoolDays: readonly number[]): NextLesson | null {
  const byId = new Map(periods.map((p) => [p.periodId, p]))
  const on = (day: number) =>
    mine
      .flatMap((c) => periodsOn(c, day).map((id) => ({ classroom: c, p: byId.get(id) })))
      .filter((x): x is { classroom: PhoneClassRow; p: PeriodLike } => !!x.p?.startTime && !Number.isNaN(minutesOf(x.p.startTime)))
      .sort((a, b) => minutesOf(a.p.startTime) - minutesOf(b.p.startTime))
  if (schoolDays.includes(weekday)) {
    const later = on(weekday).find(({ p }) => (p.endTime ? minutesOf(p.endTime) : minutesOf(p.startTime) + 1) > now)
    if (later) {
      const start = minutesOf(later.p.startTime)
      const when: NextWhen = start <= now ? { kind: 'now' } : start - now <= 60 ? { kind: 'soon', minutes: start - now } : { kind: 'today' }
      return { classroom: later.classroom, start: later.p.startTime, when }
    }
  }
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = (weekday + ahead) % 7
    if (!schoolDays.includes(day)) continue
    const first = on(day)[0]
    if (first) return { classroom: first.classroom, start: first.p.startTime, when: ahead === 1 ? { kind: 'tomorrow' } : { kind: 'day', weekday: day } }
  }
  return null
}

const DAY_NAMES = (language: string) => (weekday: number) => new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + weekday)))

function nextWords(n: NextLesson, t: Translate, language: string, num: (n: number) => string): { what: string; time: string | null } {
  const subject = n.classroom.subject || n.classroom.title
  const clock = periodClockLabel(n.start, language)
  switch (n.when.kind) {
    case 'now':
      return { what: t('classes.teacher.now', { subject }), time: clock }
    case 'soon':
      return { what: t('classes.teacher.soon', { subject, count: n.when.minutes, value: num(n.when.minutes) }), time: clock }
    case 'today':
      return { what: t('classes.teacher.at', { subject, time: clock }), time: null }
    case 'tomorrow':
      return { what: t('classes.teacher.tomorrow', { subject }), time: clock }
    case 'day':
      return { what: t('classes.teacher.onDay', { subject, day: DAY_NAMES(language)(n.when.weekday) }), time: clock }
  }
}

// Homeroom first, then by subject (the first one this teacher teaches there), then in the grade order the cards come in.
const subjectKey = (card: TeacherCard) => [...card.subjects].sort((x, y) => x.localeCompare(y))[0] ?? ''

export function TeacherClasses({ c, schoolDays }: { c: Classes; schoolDays: readonly number[] }) {
  const { t, i18n } = useAcademicsI18n()
  const { data, num } = c
  const navigate = useNavigate()
  const canTake = usePermission('create', 'attendance')
  const cards = useMemo(() => teacherCards(c), [c])
  const periods = useSchoolClassPeriods(data.schoolId, cards.length > 0)
  const now = clockMinutes(data.timeZone)
  const canScore = usePermission('edit', 'exam-scores')
  const scoring = useScoring(data.schoolId, data.yearId, useAcadFlag('acadScoreSheets') && canScore && cards.length > 0)

  if (cards.length === 0) return <EmptyState title={t('classes.teacher.none')} description={t('classes.teacher.noneBody')} />

  const items = periods.data?.items ?? []
  const timed = cards
    .map((card) => ({ card, next: nextLesson(card.mine, items, data.weekday, now, schoolDays) }))
    .sort((a, b) => Number(b.card.homeroom) - Number(a.card.homeroom) || subjectKey(a.card).localeCompare(subjectKey(b.card)))

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 max-sm:grid-cols-1">
      {timed.map(({ card: { row, homeroom, subjects, mine }, next }) => {
        const words = next ? nextWords(next, t, i18n.language, num) : null
        const teachesToday = mine.some((m) => m.meetsToday || m.due) || homeroom
        const due = canTake && row.today === 'notTaken' && teachesToday
        // The roll is taken in the classroom the teacher is in next today, else their first one here.
        const rollId = (next && (next.when.kind === 'now' || next.when.kind === 'soon' || next.when.kind === 'today') ? next.classroom.id : mine[0]?.id) ?? row.id
        const title = homeroom ? t('classes.teacher.yourClass') : new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(subjects) || row.name
        const alsoTeach = homeroom ? subjects : []
        const sub = [
          t('classes.teacher.students', { count: row.students, value: num(row.students) }),
          ...(alsoTeach.length ? [t('classes.teacher.alsoTeach', { subject: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(alsoTeach) })] : []),
        ].join(' · ')
        const room = next?.classroom.room ?? row.room
        const scores = scoresDue(scoring, mine.map((m) => m.id))
        return (
          <article key={row.id} className="relative flex flex-col gap-3 rounded-2xl bg-background-secondary p-5 shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
            {/* The card's words are the link, as the frame's card is one; the button sits beside it. */}
            <Link to="/classrooms/$sectionId" params={{ sectionId: row.id }} className={cn('flex flex-col gap-3 rounded-lg text-inherit no-underline', focusRing)}>
              <span className="flex items-center gap-3">
                <ClassCode row={row} size="xl" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-lg font-semibold leading-6.5 text-text-primary">{title}</span>
                  <span className="block text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{sub}</span>
                </span>
              </span>
              {(words || room) && (
                <span className="flex flex-wrap items-center justify-between gap-3 text-phone-footnote leading-4.5 text-text-primary">
                  {words ? (
                    <span>
                      <b className="font-bold">
                        {t('classes.teacher.next')} {words.what}
                      </b>
                      {words.time && <span className="text-text-secondary"> · {words.time}</span>}
                    </span>
                  ) : (
                    <span />
                  )}
                  {room && (
                    <span className="inline-flex items-center gap-1.5 text-text-secondary">
                      <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
                      {room}
                    </span>
                  )}
                </span>
              )}
              {!due && !scores && row.noneDue && <span className="text-phone-footnote leading-4.5 text-text-secondary">{t('classes.noneToday')}</span>}
              {!due && !scores && row.today === 'taken' && row.present !== undefined && (
                <span className="text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{t('classes.teacher.presentToday', { present: num(row.present), total: num(row.students) })}</span>
              )}
            </Link>
            {due && (
              <button
                type="button"
                onClick={() => void navigate({ to: '/classrooms/$sectionId/attendance', params: { sectionId: rollId } })}
                className={cn(
                  'inline-flex min-h-10 items-center justify-center gap-2 self-stretch rounded-xl bg-tint px-4 text-sm font-semibold leading-5.5 text-on-tint touch:min-h-11 phone:text-base',
                  focusRing,
                )}
              >
                <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
                {t('classes.teacher.take')}
              </button>
            )}
            {/* The drawing adds when scoring closes ("close 4:00 PM"): no read answers that yet. */}
            {scores && (
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-phone-footnote leading-4.5 tabular-nums text-text-primary">
                  {t('classes.teacher.scores', { exam: scores.exam })} <b className="font-bold">{t('classes.teacher.scoresCount', { entered: num(scores.entered), total: num(scores.total) })}</b>
                </span>
                <Button
                  variant="gray"
                  className="shrink-0"
                  onClick={() => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: scores.sectionId }, search: { exam: scores.examId } })}
                >
                  {t('classes.teacher.enterScores')}
                </Button>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
