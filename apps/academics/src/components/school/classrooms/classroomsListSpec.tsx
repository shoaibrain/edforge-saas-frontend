/**
 * The Classrooms list as a ListSpec (S8-06, P-4 board "Classrooms"): one set
 * of fields for the table and its card slots.
 *
 * - `classroom` is the first column; `sub` (its room, else its course) is the
 *   second line of that cell, never a column of its own.
 * - Students is priority 2: Quick look drops it. Marks is priority 3: a
 *   tablet drops it, and so does Quick look. Classroom, Class teacher and
 *   Today stay beside Quick look.
 */
import { roomText } from '../../../lib/room-text'
import type { FieldSpec, ListSpec } from '@edforge/ui'
import { cn, Avatar } from '@edforge/ui'
import { TodayChip } from '../Chips'
import { marksText, type ClassroomRow } from '../../../lib/school/classrooms'
import { todayLabel } from '../../../lib/school/attendance'
import { MARK_TONE } from './styles'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** The URL keys the desktop list's filters take (`classrooms-search.ts`). */
export const CLASSROOMS_FILTER_IDS = ['teacher', 'state', 'today', 'grade', 'focus'] as const
export const CLASSROOMS_SORT_KEYS = ['grade', 'attention', 'fullest', 'emptiest', 'teacher'] as const

export interface ClassroomsSpecContext {
  t: Translate
  formatNumber: (n: number) => string
  /** The row's link: its quick look on tablet and desktop. */
  rowHref: (r: ClassroomRow) => string
  /** Who may add classrooms sees "New classroom" in the empty state. */
  addHref?: string
  emptyTitle: string
}

/** "Room 6", else "Social Studies · SOC045". */
function classroomSubText(r: ClassroomRow, t: Translate): string {
  if (r.room) return roomText(r.room, (room) => t('phoneLists.classes.room', { room }))
  return [r.courseName, r.courseCode].filter(Boolean).join(' · ')
}

export function classroomsListSpec(ctx: ClassroomsSpecContext): ListSpec<ClassroomRow> {
  const { t } = ctx
  const fields: FieldSpec<ClassroomRow>[] = [
    {
      id: 'classroom',
      label: t('school.classrooms.col.classroom'),
      value: (r) => r.title,
      text: (r) => r.title,
      card: 'title',
      priority: 1,
    },
    {
      id: 'sub',
      label: t('school.classrooms.col.classroom'),
      value: (r) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{classroomSubText(r, t)}</span>
          {!r.isActive && <span className="whitespace-nowrap font-medium">{t('school.classrooms.closed')}</span>}
        </span>
      ),
      text: (r) => classroomSubText(r, t),
      card: 'meta',
      priority: 1,
    },
    {
      id: 'teacher',
      label: t('school.classrooms.col.teacher'),
      value: (r) =>
        r.teacherName && r.teacherName !== '—' ? (
          <span className="flex min-w-0 items-center gap-2">
            <Avatar personKind="staff" personId={r.teacherId} name={r.teacherName} size="xs" />
            <span className="truncate font-medium text-[rgb(var(--text-primary))]">{r.teacherName}</span>
            {r.teacherLeft && (
              <span className="inline-flex shrink-0 items-center rounded bg-[rgb(var(--state-warning-bg))] px-1.5 py-0.5 text-2xs font-semibold text-[rgb(var(--state-warning-fg))]">
                {t('school.classrooms.teacherLeft')}
              </span>
            )}
          </span>
        ) : (
          <span className="text-[rgb(var(--text-tertiary))]">—</span>
        ),
      text: (r) => r.teacherName,
      card: 'none',
      priority: 1,
    },
    {
      id: 'students',
      label: t('school.classrooms.col.students'),
      value: (r) => <span className="tabular-nums text-[rgb(var(--text-primary))]">{ctx.formatNumber(r.enrolled)}</span>,
      text: (r) => String(r.enrolled),
      card: 'none',
      column: { align: 'end' },
      priority: 2,
    },
    {
      id: 'today',
      label: t('school.classrooms.col.today'),
      value: (r) => <TodayChip today={r.today} />,
      text: (r) => todayLabel(r.today, t),
      card: 'trailing',
      priority: 1,
    },
    {
      id: 'marks',
      label: t('school.classrooms.col.marks'),
      value: (r) => {
        const m = marksText(r, t)
        return <span className={cn('truncate text-sm tabular-nums', MARK_TONE[m.tone])}>{m.text}</span>
      },
      text: (r) => marksText(r, t).text,
      card: 'none',
      priority: 3,
    },
  ]
  return {
    id: 'academics.classrooms',
    fields,
    rowId: (r) => r.id,
    rowHref: ctx.rowHref,
    quickLook: { width: 384 },
    empty: { title: ctx.emptyTitle, ...(ctx.addHref && { action: { label: t('school.classrooms.newClassroom'), href: ctx.addHref } }) },
  }
}

/** The table's columns: `sub` is the classroom cell's second line. */
export function tableFields(spec: ListSpec<ClassroomRow>): FieldSpec<ClassroomRow>[] {
  return spec.fields.filter((f) => f.id !== 'sub')
}
