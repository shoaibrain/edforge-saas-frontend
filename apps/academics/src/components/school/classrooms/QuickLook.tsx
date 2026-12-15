/**
 * The quick look beside the list (?sel=<id>): who teaches the classroom, its
 * seats, today's attendance, the term's marks and where it meets, with the
 * classroom's actions. Esc closes it and returns focus to the row.
 */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { MoreHorizontal, X } from 'lucide-react'
import { cn } from '@edforge/ui'
import { UserAvatar } from '../../common/UserAvatar'
import { SeatMeter, TodayChip } from '../Chips'
import { gradesLabel, type ClassroomRow } from '../../../lib/school/classrooms'
import { hasMarks } from '../../../lib/school/marks'
import { SUBJECT_COVER, subjectStyle } from '../../../lib/school/subject'
import { ICON_BUTTON } from './styles'

type Translate = (key: string, values?: Record<string, unknown>) => string

const BUTTON = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const PRIMARY = cn(BUTTON, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]')
const OUTLINE = cn(BUTTON, 'border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')
const GHOST = cn(BUTTON, 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]')

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</h3>
        <span className="flex-1" />
        {aside}
      </div>
      {children}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className="text-right font-semibold tabular-nums text-[rgb(var(--text-primary))]">{children}</b>
    </div>
  )
}

export function QuickLook({
  row,
  t,
  staffName,
  termName,
  termId,
  dueLabel,
  todayLabel,
  passMark,
  canTake,
  canRecord,
  canEdit,
  onClose,
}: {
  row: ClassroomRow
  t: Translate
  staffName: (staffId: string) => string
  termName: string
  termId: string | null
  dueLabel: string | null
  todayLabel: string
  passMark: number | null
  canTake: boolean
  canRecord: boolean
  canEdit: boolean
  onClose: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [row.id])

  const { tone, icon: Glyph } = subjectStyle(row.subjectArea)
  const params = { sectionId: row.id }
  const course = [row.courseName, row.courseCode].filter(Boolean).join(' · ')
  const meets = [row.period, row.room].filter(Boolean).join(' · ')
  const m = row.marks
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }

  return (
    <aside
      id="classroom-quick-look"
      aria-labelledby="classroom-quick-look-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3.5 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <span className={cn('grid h-12 w-12 flex-none place-items-center rounded-2xl', SUBJECT_COVER[tone])} aria-hidden="true">
          <Glyph className="h-6 w-6" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="classroom-quick-look-name" ref={heading} tabIndex={-1} className="text-lg font-bold text-[rgb(var(--text-primary))] !outline-none">
            {row.title}
          </h2>
          {course && <span className="truncate text-sm text-[rgb(var(--text-tertiary))]">{course}</span>}
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{gradesLabel(row.grades, t)}</span>
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold',
                row.isActive ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
              )}
            >
              {row.isActive ? t('school.classrooms.active') : t('school.classrooms.closed')}
            </span>
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label={t('school.classrooms.closeQuickLook')} className={ICON_BUTTON}>
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <Block title={t('school.classrooms.ql.teachers')}>
        <div className="flex items-center gap-2.5 text-sm">
          <UserAvatar userId={row.teacherId} role="staff" userName={row.teacherName} size="sm" />
          <b className="font-semibold text-[rgb(var(--text-primary))]">{row.teacherName}</b>
          {row.teacherLeft && (
            <span className="inline-flex shrink-0 items-center rounded bg-[rgb(var(--state-warning-bg))] px-1.5 py-0.5 text-2xs font-semibold text-[rgb(var(--state-warning-fg))]">
              {t('school.classrooms.teacherLeft')}
            </span>
          )}
          <span className="flex-1" />
          <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.classrooms.ql.lead')}</span>
        </div>
        {row.coTeacherIds.map((id) => (
          <div key={id} className="flex items-center gap-2.5 text-sm">
            <UserAvatar userId={id} role="staff" userName={staffName(id)} size="sm" />
            <span className="text-[rgb(var(--text-primary))]">{staffName(id)}</span>
            <span className="flex-1" />
            <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.classrooms.ql.co')}</span>
          </div>
        ))}
      </Block>

      <Block
        title={t('school.classrooms.col.seats')}
        aside={row.max > 0 ? <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.classrooms.ql.open', { count: Math.max(0, row.max - row.enrolled) })}</span> : undefined}
      >
        <SeatMeter enrolled={row.enrolled} max={row.max} />
      </Block>

      {row.isActive && (
        <Block title={t('school.classrooms.ql.today', { date: todayLabel })} aside={<TodayChip today={row.today} />}>
          {canTake && row.today.state !== 'off' && (
            <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'progress', mode: 'attendance' } as never} className={cn(PRIMARY, 'self-start')}>
              {t('school.classrooms.take')}
            </Link>
          )}
        </Block>
      )}

      {row.isActive && (
        <Block title={t('school.classrooms.ql.marks', { term: termName })} aside={dueLabel ? <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.classrooms.ql.due', { date: dueLabel })}</span> : undefined}>
          {!m ? (
            <span className="h-4 w-2/3 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" aria-hidden="true" />
          ) : !hasMarks(m) ? (
            <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.marks.none')}</p>
          ) : (
            <>
              {!m.fromSummary && <Line label={t('school.classrooms.ql.assessments')}>{m.assessments}</Line>}
              <Line label={t('school.classrooms.ql.marked')}>
                {t('school.classrooms.ql.markedValue', { graded: m.graded, total: row.enrolled })}
                {m.blanks > 0 && <span className="text-[rgb(var(--state-warning-fg))]"> · {t('school.classrooms.ql.blank', { count: m.blanks })}</span>}
              </Line>
              <Line label={t('school.classrooms.ql.average')}>
                {m.classAverage === null ? '—' : t('school.classrooms.ql.averageValue', { avg: Math.round(m.classAverage) })}
              </Line>
              <Line label={passMark === null ? t('school.classrooms.ql.belowPassNoMark') : t('school.classrooms.ql.belowPass', { mark: passMark })}>
                {m.belowPass === null ? t('school.classrooms.ql.notJudged') : m.belowPass}
              </Line>
            </>
          )}
          {canRecord && (
            <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'progress', term: termId ?? undefined } as never} className={cn(OUTLINE, 'self-start')}>
              {t('school.classrooms.record')}
            </Link>
          )}
        </Block>
      )}

      <Block title={t('school.classrooms.ql.meets')}>
        <p className="text-sm text-[rgb(var(--text-primary))]">{meets || t('school.classrooms.ql.meetsNotSet')}</p>
        {canEdit && (
          <Link to="/classrooms/$sectionId/edit" params={params} className="self-start text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
            {t('school.classrooms.ql.edit')}
          </Link>
        )}
      </Block>

      <div className="flex items-center gap-2 px-5 py-4">
        <Link to="/classrooms/$sectionId" params={params} className={OUTLINE}>
          {t('school.classrooms.ql.openClassroom')}
        </Link>
        <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'people' } as never} className={GHOST}>
          {t('school.classrooms.ql.people')}
        </Link>
        <span className="flex-1" />
        <Menu as="div" className="relative">
          <MenuButton aria-label={t('school.classrooms.ql.more', { name: row.title })} className={ICON_BUTTON}>
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </MenuButton>
          <MenuItems
            anchor="top end"
            className="z-50 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none"
          >
            <MenuItem>
              <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'people', mode: 'roster' } as never} className="flex h-9 items-center rounded-lg px-2.5 text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                {t('school.classrooms.ql.rosterPdf')}
              </Link>
            </MenuItem>
            {canEdit && row.isActive && (
              <MenuItem>
                <Link to="/classrooms/$sectionId" params={params} search={{ tab: 'people', mode: 'close' } as never} className="flex h-9 items-center rounded-lg px-2.5 text-sm text-[rgb(var(--state-danger-fg))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                  {t('school.classrooms.ql.closeClassroom')}
                </Link>
              </MenuItem>
            )}
          </MenuItems>
        </Menu>
      </div>
    </aside>
  )
}
