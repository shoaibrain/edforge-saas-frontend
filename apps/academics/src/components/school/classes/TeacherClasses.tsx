/**
 * A teacher's Classes (S-2, teacher): no table, one card per class they
 * teach. Each card answers "what's next here, and where": the next period
 * and the room, then the one thing due: "Attendance isn't taken yet" with
 * Take attendance, the class teacher's only filled button; otherwise today's
 * attendance.
 */
import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { Clock, MapPin, UserCheck } from 'lucide-react'
import { usePermission } from '@edforge/abac'
import { minutesOf, periodClockLabel } from '@edforge/date-utils'
import { EmptyState, cn, focusRing } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classesToday, clockMinutes, periodsOn } from '../../../lib/teacher-classes'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import type { PhoneClassRow } from '../classrooms/usePhoneClasses'
import type { Classes } from './useClasses'
import { ClassCode } from './classes-sheet'
import type { ClassRow } from './classes-model'

interface TeacherCard {
  row: ClassRow
  mine: PhoneClassRow[]
  classTeacher: boolean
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
    const classTeacher = s.classTeacherId === staffId
    if (mine.length === 0 && !classTeacher) continue
    const subjects = [...new Set(mine.filter((r) => !r.register && r.subject).map((r) => r.subject))]
    out.push({ row, mine, classTeacher, subjects })
  }
  return out.sort((a, b) => Number(b.classTeacher) - Number(a.classTeacher))
}

export function teacherSubtitle(cards: readonly TeacherCard[], t: (k: string, o?: Record<string, unknown>) => string, num: (n: number) => string): string {
  const own = cards.filter((c) => c.classTeacher).map((c) => c.row.name)
  const subjects = [...new Set(cards.flatMap((c) => c.subjects))]
  const taught = cards.filter((c) => c.subjects.length > 0).length
  const parts = [
    ...(own.length ? [t('classes.teacher.classTeacherOf', { name: own.join(', ') })] : []),
    ...(taught
      ? [subjects.length === 1 ? t('classes.teacher.teachIn', { subject: subjects[0], count: taught, value: num(taught) }) : t('classes.teacher.classes', { count: taught, value: num(taught) })]
      : []),
  ]
  return parts.join(' · ')
}

const nextAt = (start: string | null | undefined) => (start ? minutesOf(start) : Number.MAX_SAFE_INTEGER)

export function TeacherClasses({ c }: { c: Classes }) {
  const { t, i18n } = useAcademicsI18n()
  const { data, num } = c
  const canTake = usePermission('create', 'attendance')
  const cards = useMemo(() => teacherCards(c), [c])
  const periods = useSchoolClassPeriods(data.schoolId, cards.length > 0)
  const now = clockMinutes(data.timeZone)

  if (cards.length === 0) return <EmptyState title={t('classes.teacher.none')} description={t('classes.teacher.noneBody')} />

  const items = periods.data?.items ?? []
  const ends = new Map(items.map((p) => [p.periodId, p.endTime]))
  // Your own class first, then the others by when you teach there next (the frame's 7 B, 8 at 11:15, 7 A at 1:00).
  const timed = cards
    .map((card) => ({
      card,
      upcoming: classesToday(card.mine, items, data.weekday).find(({ row: r, start }) => {
        if (!start) return false
        const stop = periodsOn(r, data.weekday).map((id) => ends.get(id)).find(Boolean)
        return stop ? minutesOf(stop) > now : minutesOf(start) >= now
      }),
    }))
    .sort((a, b) => Number(b.card.classTeacher) - Number(a.card.classTeacher) || nextAt(a.upcoming?.start) - nextAt(b.upcoming?.start))

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 max-sm:grid-cols-1">
      {timed.map(({ card: { row, classTeacher, subjects }, upcoming }) => {
        const subject = upcoming?.row.subject || subjects[0] || ''
        const nextText = upcoming?.start
          ? minutesOf(upcoming.start) <= now
            ? t('classes.teacher.now', { subject })
            : t('classes.teacher.at', { subject, time: periodClockLabel(upcoming.start, i18n.language) })
          : null
        const due = classTeacher && canTake && row.today === 'notTaken'
        const title = classTeacher ? t('classes.teacher.yourClass') : subjects.join(', ') || row.name
        const sub = [
          t('classes.teacher.students', { count: row.students, value: num(row.students) }),
          ...(classTeacher && subjects.length ? [t('classes.teacher.alsoTeach', { subject: subjects.join(', ') })] : []),
        ].join(' · ')
        return (
          <article key={row.id} className="flex flex-col gap-3 rounded-2xl bg-background-secondary p-5 shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
            <Link
              to="/classrooms/$sectionId"
              params={{ sectionId: row.id }}
              aria-label={`${row.name} · ${title}`}
              className={cn('flex items-center gap-3 rounded-lg text-inherit no-underline', focusRing)}
            >
              <ClassCode row={row} size="xl" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-lg font-semibold leading-6 text-text-primary">{title}</span>
                <span className="block text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{sub}</span>
              </span>
            </Link>
            {(nextText || row.room) && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-phone-footnote leading-4.5">
                {nextText ? (
                  <span className="font-semibold text-text-primary">
                    {t('classes.teacher.next')} {nextText}
                  </span>
                ) : (
                  <span />
                )}
                {row.room && (
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    {row.room}
                  </span>
                )}
              </div>
            )}
            {due ? (
              <>
                <div role="status" className="flex items-start gap-3 rounded-xl bg-state-warning-bg px-3.5 py-3 text-sm leading-5 text-state-warning-fg">
                  <Clock className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                  <span className="flex-1">{t('classes.teacher.notTaken')}</span>
                </div>
                <Link
                  to="/classrooms/$sectionId"
                  params={{ sectionId: row.id }}
                  search={{ tab: 'progress', mode: 'attendance' } as never}
                  className={cn(
                    'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-tint px-4 text-sm font-semibold text-on-tint no-underline touch:min-h-11',
                    focusRing,
                  )}
                >
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  {t('classes.teacher.take')}
                </Link>
              </>
            ) : row.today === 'taken' ? (
              <span className="text-phone-footnote leading-4.5 tabular-nums text-text-secondary">
                {row.present !== undefined
                  ? t('classes.teacher.presentToday', { present: num(row.present), total: num(row.students) })
                  : t('classes.teacher.markedToday')}
              </span>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
