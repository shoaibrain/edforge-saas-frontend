/**
 * The People tab's pieces: a student tile (class view), a student row (list
 * view) and the teachers strip. Colour is never the only signal: today's
 * status is a ring plus a letter, a low rate is also worded in the name.
 */
import { Check, ChevronRight, Plus } from 'lucide-react'
import { Checkbox, PresenceDot, cn, isPresenceOnline, presenceBandOf, type PresenceSummaryItem, Avatar } from '@edforge/ui'
import { StaffAvatar } from '../../common/StaffAvatar'
import { sparkPoints, type PeopleRow, type TodayStatus } from '../../../lib/people-insights'
import type { Teacher } from './usePeopleData'

export type Translate = (key: string, values?: Record<string, unknown>) => string

const RING: Record<TodayStatus, string> = {
  present: 'ring-2 ring-offset-2 ring-offset-[rgb(var(--background-secondary))] ring-[rgb(var(--tint))]',
  absent: 'ring-2 ring-offset-2 ring-offset-[rgb(var(--background-secondary))] ring-[rgb(var(--state-danger-fg))]',
  late: 'ring-2 ring-offset-2 ring-offset-[rgb(var(--background-secondary))] ring-[rgb(var(--state-warning-fg))]',
  partial: 'ring-2 ring-offset-2 ring-offset-[rgb(var(--background-secondary))] ring-[rgb(var(--state-warning-fg))]',
  excused: 'ring-2 ring-offset-2 ring-offset-[rgb(var(--background-secondary))] ring-[rgb(var(--tint-ink))]',
  none: '',
}

const DOT: Partial<Record<TodayStatus, { letter: string; cls: string }>> = {
  absent: { letter: 'A', cls: 'bg-[rgb(var(--state-danger-fg))] text-[rgb(var(--background-secondary))]' },
  late: { letter: 'L', cls: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' },
  partial: { letter: 'P', cls: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' },
  excused: { letter: 'E', cls: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' },
}

export const TODAY_BADGE: Record<TodayStatus, string> = {
  present: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  absent: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  late: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  partial: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  excused: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  none: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function gradeLabel(grade: string, t: Translate): string {
  if (!grade) return '—'
  return /^\d+$/.test(grade) ? t('classrooms.people.gradeNumber', { grade }) : grade
}

function markLabel(row: PeopleRow, t: Translate): string {
  if (!row.mark) return t('classrooms.people.noMarks')
  const base = row.mark.letter ? `${row.mark.letter} · ${row.mark.percent}%` : `${row.mark.percent}%`
  return row.belowPass ? t('classrooms.people.belowPassMark', { mark: base }) : base
}

/** Everything a screen reader needs, in one name: who, which one, today, attendance, marks. */
function studentAria(row: PeopleRow, t: Translate, showAttendance: boolean): string {
  return [
    row.name,
    row.number,
    gradeLabel(row.grade, t),
    ...(showAttendance
      ? [
          t(`classrooms.people.today.${row.today}`),
          row.attendance
            ? t(row.lowAttendance ? 'classrooms.people.aria.attendanceLow' : 'classrooms.people.aria.attendance', { rate: row.attendance.rate })
            : t('classrooms.people.aria.noAttendance'),
        ]
      : []),
    markLabel(row, t),
  ].join(', ')
}

function Spark({ row, width }: { row: PeopleRow; width: number }) {
  if (!row.attendance || row.attendance.series.length === 0) return null
  return (
    <svg width={width} height={16} viewBox="0 0 56 18" aria-hidden="true" className="flex-none">
      <polyline
        points={sparkPoints(row.attendance.series)}
        fill="none"
        stroke={row.lowAttendance ? 'rgb(var(--state-warning-fg))' : 'rgb(var(--tint))'}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Attendance({ row, width, t }: { row: PeopleRow; width: number; t: Translate }) {
  if (!row.attendance) return <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.people.noAttendance')}</span>
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums',
        row.lowAttendance ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]',
      )}
    >
      <Spark row={row} width={width} />
      {row.attendance.rate}%
    </span>
  )
}

export function Mark({ row, t }: { row: PeopleRow; t: Translate }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold tabular-nums',
        !row.mark
          ? 'bg-[rgb(var(--background-tertiary))] font-medium text-[rgb(var(--text-secondary))]'
          : row.belowPass
            ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]'
            : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
      )}
    >
      {markLabel(row, t)}
    </span>
  )
}

export function GradeChip({ grade, t }: { grade: string; t: Translate }) {
  return (
    <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">
      {gradeLabel(grade, t)}
    </span>
  )
}

export function Face({ row, size }: { row: PeopleRow; size: 'lg' | 'xl' }) {
  const dot = DOT[row.today]
  return (
    <span className={cn('relative inline-flex flex-none rounded-full', RING[row.today])} aria-hidden="true">
      <Avatar personKind="student" personId={row.studentId} name={row.name} size={size === 'xl' ? 'lg' : 'md'} className={size === 'xl' ? 'h-14 w-14' : undefined} />
      {dot && (
        <span
          className={cn(
            'absolute -bottom-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[rgb(var(--background-secondary))] px-1 text-xs font-bold',
            dot.cls,
          )}
        >
          {dot.letter}
        </span>
      )}
    </span>
  )
}

export function StudentTile({
  row,
  t,
  showAttendance,
  selectMode,
  selected,
  open = false,
  onActivate,
}: {
  row: PeopleRow
  t: Translate
  showAttendance: boolean
  selectMode: boolean
  selected: boolean
  /** This student is showing in the panel. */
  open?: boolean
  onActivate: () => void
}) {
  return (
    <button
      type="button"
      onClick={onActivate}
      data-student-open={row.studentId}
      aria-label={studentAria(row, t, showAttendance)}
      aria-pressed={selectMode ? selected : undefined}
      aria-expanded={selectMode ? undefined : open}
      aria-controls={!selectMode && open ? 'student-panel' : undefined}
      className={cn(
        'relative flex flex-col gap-3 rounded-2xl border bg-[rgb(var(--background-secondary))] p-4 text-left transition-[border-color,box-shadow]',
        'border-[rgb(var(--border-primary)/0.3)] hover:border-[rgb(var(--tint))] hover:shadow-md',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-2',
        ((selectMode && selected) || (!selectMode && open)) && 'border-[rgb(var(--tint))] shadow-[inset_0_0_0_1px_rgb(var(--tint))]',
      )}
    >
      {selectMode && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-md border-2',
            selected
              ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]'
              : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]',
          )}
        >
          {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
        </span>
      )}
      <span className="flex min-w-0 items-center gap-3">
        <Face row={row} size="xl" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{row.name}</span>
          <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{row.number}</span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <GradeChip grade={row.grade} t={t} />
        {showAttendance && <Attendance row={row} width={40} t={t} />}
        <span className="flex-1" />
        <Mark row={row} t={t} />
      </span>
    </button>
  )
}

export const listColumns = (showAttendance: boolean) =>
  cn(
    'grid items-center gap-3',
    showAttendance ? 'grid-cols-[28px_minmax(200px,2fr)_96px_minmax(150px,1fr)_100px_130px_36px]' : 'grid-cols-[28px_minmax(200px,2fr)_96px_130px_36px]',
  )

export function StudentRow({
  row,
  t,
  showAttendance,
  selected,
  open = false,
  onToggle,
  onOpen,
}: {
  row: PeopleRow
  t: Translate
  showAttendance: boolean
  selected: boolean
  open?: boolean
  onToggle: () => void
  onOpen: () => void
}) {
  return (
    <div
      role="row"
      className={cn(
        listColumns(showAttendance),
        'border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 hover:bg-[rgb(var(--background-primary))]',
        open && 'bg-[rgb(var(--tint-soft)/0.5)]',
      )}
    >
      <span role="gridcell">
        <Checkbox
          size="sm"
          checked={selected}
          onChange={onToggle}
          aria-label={t('classrooms.people.selectStudent', { name: row.name, number: row.number })}
        />
      </span>
      <span role="gridcell" className="flex min-w-0 items-center gap-3">
        <Face row={row} size="lg" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{row.name}</span>
          <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{row.number}</span>
        </span>
      </span>
      <span role="gridcell"><GradeChip grade={row.grade} t={t} /></span>
      {showAttendance && (
        <>
          <span role="gridcell"><Attendance row={row} width={64} t={t} /></span>
          <span role="gridcell">
            <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', TODAY_BADGE[row.today])}>
              {t(`classrooms.people.today.${row.today}`)}
            </span>
          </span>
        </>
      )}
      <span role="gridcell"><Mark row={row} t={t} /></span>
      <span role="gridcell">
        <button
          type="button"
          onClick={onOpen}
          data-student-open={row.studentId}
          aria-expanded={open}
          aria-controls={open ? 'student-panel' : undefined}
          aria-label={t('classrooms.people.openStudent', { name: row.name, number: row.number })}
          className="grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

export function TeachersStrip({
  teachers,
  t,
  onAddCoTeacher,
  presenceByUserId,
}: {
  teachers: Teacher[]
  t: Translate
  onAddCoTeacher?: () => void
  presenceByUserId?: Record<string, PresenceSummaryItem>
}) {
  const hasCo = teachers.some((x) => x.role === 'co')
  return (
    <section aria-labelledby="people-teachers" className="flex flex-col gap-2.5">
      <h2 id="people-teachers" className="text-lg font-semibold text-[rgb(var(--text-primary))]">
        {t('classrooms.people.teachers')}
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        {teachers.map((x) => {
          const item = presenceByUserId?.[x.staffId]
          const online = item ? !item.coarse && isPresenceOnline(item.lastSeenAt) : false
          const band = item ? presenceBandOf(item) : null
          const presenceText = item
            ? online
              ? t('teacherPresence.onlineNow')
              : t(`teacherPresence.${band}`)
            : null
          return (
            <div
              key={x.staffId}
              className="flex min-w-64 max-w-md flex-1 items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-4 py-3"
            >
              <StaffAvatar staffId={x.staffId} photoUrl={x.photoUrl} name={x.name || '?'} size="md" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{x.name || t('classrooms.people.unknownTeacher')}</span>
                <span className="text-xs text-[rgb(var(--text-tertiary))]">
                  {x.role === 'lead' ? t('classrooms.people.leadHelp') : t('classrooms.people.coHelp')}
                </span>
                {presenceText && <PresenceDot online={online} label={presenceText} className="mt-0.5" />}
              </span>
              <span className="flex-1" />
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold',
                x.role === 'lead'
                  ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                  : 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
              )}
            >
              {x.role === 'lead' ? t('classrooms.people.teacherOfRecord') : t('classrooms.people.coTeacher')}
            </span>
          </div>
          )
        })}
        {!hasCo && onAddCoTeacher && (
          <button
            type="button"
            onClick={onAddCoTeacher}
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('classrooms.people.addCoTeacher')}
          </button>
        )}
      </div>
    </section>
  )
}
