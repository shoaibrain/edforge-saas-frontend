/**
 * A classroom in the class view: subject cover with its grade, the teacher,
 * then three facts (seats, today, term marks) and the classroom's main
 * actions, each named with the classroom so a screen reader can tell them
 * apart.
 */
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '@edforge/ui'
import { UserAvatar } from '../../common/UserAvatar'
import { SeatMeter, TodayChip } from '../Chips'
import { gradesLabel, marksText, type ClassroomRow } from '../../../lib/school/classrooms'
import { seatState } from '../../../lib/school/seats'
import { SUBJECT_COVER, subjectStyle } from '../../../lib/school/subject'
import { CARD_ACTION as ACTION, MARK_TONE } from './styles'

type Translate = (key: string, values?: Record<string, unknown>) => string

export function ClassroomTile({
  row,
  t,
  termName,
  termId,
  canTake,
  canRecord,
}: {
  row: ClassroomRow
  t: Translate
  termName: string
  termId: string | null
  canTake: boolean
  canRecord: boolean
}) {
  const { tone, icon: Glyph } = subjectStyle(row.subjectArea)
  const marks = marksText(row, t)
  const full = seatState(row.enrolled, row.max) === 'full'
  const course = [row.courseName, row.courseCode].filter(Boolean).join(' · ')
  const meets = [row.period, row.room].filter(Boolean).join(' · ')
  const params = { sectionId: row.id }

  return (
    <article
      aria-label={row.title}
      className="flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] transition-shadow hover:border-[rgb(var(--tint))] hover:shadow-md"
    >
      <div className={cn('relative flex h-20 items-start justify-between gap-2 overflow-hidden px-3 py-2.5', SUBJECT_COVER[tone])}>
        <span className="relative inline-flex h-6 items-center rounded-full bg-[rgb(var(--background-secondary)/0.8)] px-2.5 text-xs font-bold text-[rgb(var(--text-primary))]">
          {gradesLabel(row.grades, t)}
        </span>
        {!row.isActive ? (
          <span className="relative inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-secondary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('school.classrooms.closed')}</span>
        ) : full ? (
          <span className="relative inline-flex h-6 items-center rounded-md bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))] ring-1 ring-[rgb(var(--state-warning-fg)/0.4)]">{t('school.classrooms.full')}</span>
        ) : null}
        <Glyph className="absolute -bottom-4 right-2 h-16 w-16 opacity-50" strokeWidth={1.5} aria-hidden="true" />
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-3 pt-3.5">
        <Link to="/classrooms/$sectionId" params={params} className="min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
          <b className="block truncate text-base font-bold text-[rgb(var(--text-primary))]">{row.title}</b>
          {course && <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{course}</span>}
        </Link>
        <div className="flex items-center gap-2 text-sm text-[rgb(var(--text-primary))]">
          <UserAvatar userId={row.teacherId} role="staff" userName={row.teacherName} size="sm" />
          <span className="truncate">{row.teacherName}</span>
          {row.teacherLeft && (
            <span className="inline-flex shrink-0 items-center rounded bg-[rgb(var(--state-warning-bg))] px-1.5 py-0.5 text-2xs font-semibold text-[rgb(var(--state-warning-fg))]">
              {t('school.classrooms.teacherLeft')}
            </span>
          )}
          <span className="flex-1" />
          {meets && <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{meets}</span>}
        </div>
        <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-[rgb(var(--border-secondary))] pt-2.5">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-2xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.classrooms.col.seats')}</dt>
            <dd><SeatMeter enrolled={row.enrolled} max={row.max} /></dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-2xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.classrooms.col.today')}</dt>
            <dd><TodayChip today={row.today} /></dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-2xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{termName}</dt>
            <dd className={cn('truncate text-sm tabular-nums', MARK_TONE[marks.tone])}>{marks.text}</dd>
          </div>
        </dl>
      </div>

      <div className="flex items-center gap-1.5 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-3 py-2.5">
        {row.isActive && canTake && row.today.state !== 'off' && (
          <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'progress', mode: 'attendance' } as never} aria-label={t('school.classrooms.takeFor', { name: row.title })} className={ACTION}>
            {t('school.classrooms.take')}
          </Link>
        )}
        {row.isActive && canRecord && (
          <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'progress', term: termId ?? undefined } as never} aria-label={t('school.classrooms.recordFor', { name: row.title })} className={ACTION}>
            {t('school.classrooms.record')}
          </Link>
        )}
        <Link
          to="/classrooms/$sectionId"
          params={params}
          aria-label={t('school.classrooms.openFor', { name: row.title })}
          className={cn(ACTION, 'ml-auto text-[rgb(var(--tint-ink))] hover:text-[rgb(var(--tint-ink))]')}
        >
          {t('school.classrooms.open')}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}
