/**
 * The list view: one row per classroom, grouped by teacher, grade or course,
 * with a checkbox to select and a chevron that opens the quick look beside
 * the list.
 */
import { ChevronRight } from 'lucide-react'
import { Checkbox, cn } from '@edforge/ui'
import { UserAvatar } from '../../common/UserAvatar'
import { SeatMeter, TodayChip } from '../Chips'
import { gradesLabel, marksText, type ClassroomGroupOf, type ClassroomRow } from '../../../lib/school/classrooms'
import { SUBJECT_COVER, subjectStyle } from '../../../lib/school/subject'
import { ICON_BUTTON, LIST_COLUMNS, LIST_COLUMNS_COMPACT, MARK_TONE } from './styles'

type Translate = (key: string, values?: Record<string, unknown>) => string

export function ClassroomsList({
  groups,
  shown,
  selected,
  openId,
  termName,
  t,
  onToggle,
  onToggleAll,
  onOpen,
  compact = false,
}: {
  groups: ClassroomGroupOf[]
  shown: ClassroomRow[]
  selected: ReadonlySet<string>
  openId: string | null
  termName: string
  t: Translate
  onToggle: (id: string) => void
  onToggleAll: () => void
  onOpen: (id: string) => void
  compact?: boolean
}) {
  const columns = compact ? LIST_COLUMNS_COMPACT : LIST_COLUMNS
  const allSelected = shown.length > 0 && shown.every((r) => selected.has(r.id))
  return (
    <div role="grid" aria-label={t('school.classrooms.listLabel')} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div role="row" className={cn(columns, 'min-w-max bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]')}>
        <span role="columnheader">
          <Checkbox
            size="sm"
            checked={allSelected}
            indeterminate={!allSelected && shown.some((r) => selected.has(r.id))}
            onChange={onToggleAll}
            aria-label={t('school.classrooms.selectAllShown')}
          />
        </span>
        <span role="columnheader">{t('school.classrooms.col.classroom')}</span>
        {!compact && <span role="columnheader">{t('school.classrooms.col.grade')}</span>}
        <span role="columnheader">{t('school.classrooms.col.seats')}</span>
        <span role="columnheader">{t('school.classrooms.col.today')}</span>
        {!compact && <span role="columnheader">{termName}</span>}
        <span role="columnheader"><span className="sr-only">{t('school.classrooms.col.open')}</span></span>
      </div>
      {groups.map((g) => (
        <div key={g.key} role="rowgroup">
          {g.label && (
            <div role="row" className="flex min-w-max items-center gap-2 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--crayon-violet-soft)/0.3)] px-4 py-2 text-sm font-semibold text-[rgb(var(--text-primary))]">
              <span role="columnheader" className="flex items-center gap-2">
                {g.staffId && <UserAvatar userId={g.staffId} userName={g.label} role="staff" size="sm" />}
                <span>{t('school.classrooms.groupHead', { name: g.label, count: g.rows.length })}</span>
                <span className="font-medium text-[rgb(var(--text-tertiary))]">{t('school.classrooms.groupSeats', { count: g.enrolled })}</span>
              </span>
            </div>
          )}
          {g.rows.map((r) => (
            <Row key={`${g.key}:${r.id}`} row={r} t={t} columns={columns} compact={compact} selected={selected.has(r.id)} open={openId === r.id} onToggle={() => onToggle(r.id)} onOpen={() => onOpen(r.id)} />
          ))}
        </div>
      ))}
    </div>
  )
}

function Row({
  row,
  t,
  columns,
  compact,
  selected,
  open,
  onToggle,
  onOpen,
}: {
  row: ClassroomRow
  t: Translate
  columns: string
  compact: boolean
  selected: boolean
  open: boolean
  onToggle: () => void
  onOpen: () => void
}) {
  const { tone, icon: Glyph } = subjectStyle(row.subjectArea)
  const marks = marksText(row, t)
  const course = [row.courseName, row.courseCode].filter(Boolean).join(' · ')
  return (
    <div
      role="row"
      className={cn(
        columns,
        'min-w-max border-t border-[rgb(var(--border-secondary))] px-4 py-2.5 hover:bg-[rgb(var(--background-primary))]',
        (open || selected) && 'bg-[rgb(var(--crayon-violet-soft)/0.5)]',
      )}
    >
      <span role="gridcell">
        <Checkbox size="sm" checked={selected} onChange={onToggle} aria-label={t('school.classrooms.select', { name: row.title })} />
      </span>
      <span role="gridcell" className="flex min-w-0 items-center gap-3">
        <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-xl', SUBJECT_COVER[tone])} aria-hidden="true">
          <Glyph className="h-4.5 w-4.5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">
            {row.title}
            {!row.isActive && <span className="ml-2 text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('school.classrooms.closed')}</span>}
          </span>
          {course && <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{course}</span>}
        </span>
      </span>
      {!compact && (
        <span role="gridcell">
          <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--crayon-violet-soft))] px-2 text-xs font-semibold text-[rgb(var(--crayon-violet-ink))]">{gradesLabel(row.grades, t)}</span>
        </span>
      )}
      <span role="gridcell"><SeatMeter enrolled={row.enrolled} max={row.max} /></span>
      <span role="gridcell"><TodayChip today={row.today} /></span>
      {!compact && <span role="gridcell" className={cn('truncate text-sm tabular-nums', MARK_TONE[marks.tone])}>{marks.text}</span>}
      <span role="gridcell">
        <button
          type="button"
          onClick={onOpen}
          data-classroom-open={row.id}
          aria-expanded={open}
          aria-controls={open ? 'classroom-quick-look' : undefined}
          aria-label={t('school.classrooms.quickLookAt', { name: row.title })}
          className={ICON_BUTTON}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}
