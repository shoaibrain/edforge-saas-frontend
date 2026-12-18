/**
 * Table sheet S-2 (Classes, DT-6): what fills the kit's table for the leads
 * (admin, principal and vice-principal) and the counsellor. A teacher gets
 * cards, never this table.
 */
import type { ReactNode } from 'react'
import { Bell, Download, Printer } from 'lucide-react'
import { Avatar, Who, cn, focusRing, type SheetBulkAction, type TableSheet } from '@edforge/ui'
import { nearlyFull, type ClassRow } from './classes-model'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ClassesSheetOptions {
  t: Translate
  num: (n: number) => string
  counselor: boolean
  /** The grades in the school's order, for the Grade filter. */
  grades: readonly { value: string; label: string }[]
  /** Counts for the presets; "No class teacher" shows only above 0. */
  noTeacher: number
  /** The day is a school day with its overview read: the attendance presets mean something. */
  dayKnown: boolean
  /** Remind is on for this tenant and this person (`acadStaffReminders`). */
  canRemind: boolean
  onRemind: (rows: readonly ClassRow[]) => void
  onPrint: (rows: readonly ClassRow[]) => void
  onExport: (rows: readonly ClassRow[]) => void
}

export function ClassCode({ row, size = 'md' }: { row: ClassRow; size?: 'md' | 'xl' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex-none whitespace-nowrap tabular-nums text-text-primary',
        size === 'xl'
          ? cn('font-display font-semibold leading-8.5', row.pre ? 'text-2xl' : 'text-3xl')
          : cn('min-w-11 font-bold leading-5.5 tracking-[-0.01em]', row.pre ? 'text-phone-subhead tracking-normal' : 'text-lg'),
      )}
    >
      {row.code}
    </span>
  )
}

function TeacherFace({ row }: { row: ClassRow }) {
  return <Avatar name={row.teacherName ?? undefined} personId={row.teacherId} personKind="staff" size="sm" decorative className="flex-none" />
}

function NoTeacher({ t }: { t: Translate }) {
  return <span className="text-state-warning-fg">{t('classes.noTeacher')}</span>
}

function SizeText({ row, t, num }: { row: ClassRow; t: Translate; num: (n: number) => string }) {
  if (!row.capacity) return <span className="tabular-nums">{num(row.students)}</span>
  return (
    <span className="whitespace-nowrap tabular-nums">
      {t('classes.size', { students: num(row.students), capacity: num(row.capacity) })}
      {nearlyFull(row.students, row.capacity) && <span className="ms-1 text-state-warning-fg">{t('classes.nearlyFull')}</span>}
    </span>
  )
}

function TodayText({ row, t, num }: { row: ClassRow; t: Translate; num: (n: number) => string }): ReactNode {
  if (row.today === 'notTaken') return <span className="whitespace-nowrap text-state-warning-fg">{t('classes.notMarked')}</span>
  if (row.today !== 'taken') return null
  if (row.present === undefined) return <span className="text-text-secondary">{t('classes.marked')}</span>
  return (
    <span className="whitespace-nowrap tabular-nums">
      {t('classes.present', { present: num(row.present), total: num(row.students) })} <span className="text-text-secondary">{t('classes.presentWord')}</span>
    </span>
  )
}

function RemindButton({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={name}
      className={cn(
        'relative inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-tint-ink transition-colors hover:bg-tint-soft after:absolute after:-inset-x-0 after:-inset-y-1',
        focusRing,
      )}
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {label}
    </button>
  )
}

export function classesSheet(o: ClassesSheetOptions): TableSheet<ClassRow> {
  const { t, num, counselor } = o
  const teacherCell = (r: ClassRow) => (r.teacherName ? <Who face={<TeacherFace row={r} />} name={r.teacherName} /> : <NoTeacher t={t} />)
  const remindable = (r: ClassRow) => o.canRemind && r.today === 'notTaken' && !!r.teacherId
  const exportAction: SheetBulkAction<ClassRow> = { id: 'export', label: () => t('classes.bulk.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, run: (rows) => o.onExport(rows) }
  const bulk: SheetBulkAction<ClassRow>[] = counselor
    ? [exportAction]
    : [
        ...(o.canRemind
          ? [
              {
                id: 'remind',
                label: () => t('classes.bulk.remind'),
                icon: <Bell className="h-4 w-4" aria-hidden="true" />,
                primary: true,
                disabledReason: (rows: readonly ClassRow[]) => (rows.some(remindable) ? undefined : t('classes.notMarked')),
                run: (rows: readonly ClassRow[]) => o.onRemind(rows.filter(remindable)),
              },
            ]
          : []),
        { id: 'print', label: () => t('classes.bulk.print'), icon: <Printer className="h-4 w-4" aria-hidden="true" />, run: (rows) => o.onPrint(rows) },
        exportAction,
      ]
  return {
    id: counselor ? 'academics.classes.counselor' : 'academics.classes.lead',
    job: counselor
      ? { brings: 'Every class and its class teacher.', decides: 'Which class to look into.', next: 'Open the class.' }
      : { brings: 'Every class: staffed, within its room, attendance in.', decides: 'Who to remind, which class has no class teacher, where seats are left.', next: 'Remind, choose a class teacher, or open the class.' },
    label: t('classes.title'),
    noun: t('classes.noun'),
    rowId: (r) => r.id,
    lead: { id: 'class', label: t('classes.col.class'), name: (r) => r.name, cell: (r) => <ClassCode row={r} /> },
    columns: counselor
      ? [
          { id: 'teacher', label: t('classes.col.teacher'), cell: teacherCell },
          { id: 'students', label: t('classes.col.students'), cell: (r) => <SizeText row={r} t={t} num={num} /> },
        ]
      : [
          { id: 'teacher', label: t('classes.col.teacher'), cell: teacherCell },
          { id: 'students', label: t('classes.col.students'), cell: (r) => <SizeText row={r} t={t} num={num} /> },
          { id: 'today', label: t('classes.col.today'), cell: (r) => <TodayText row={r} t={t} num={num} /> },
        ],
    phone: {
      face: (r) => <ClassCode row={r} />,
      title: (r) => r.teacherName ?? <NoTeacher t={t} />,
      sub: counselor ? undefined : (r) => <TodayText row={r} t={t} num={num} />,
      value: (r) => <span className="tabular-nums text-text-secondary">{num(r.students)}</span>,
    },
    card: {
      who: (r) => (
        <>
          <ClassCode row={r} size="xl" />
          <span className="min-w-0">
            <b className="block truncate text-sm font-semibold leading-5 text-text-primary">{r.teacherName ?? t('classes.noTeacher')}</b>
            <small className="block whitespace-nowrap text-phone-footnote leading-4.5 tabular-nums text-text-secondary">
              {r.capacity ? t('classes.size', { students: num(r.students), capacity: num(r.capacity) }) : num(r.students)} {t('classes.col.students').toLowerCase()}
            </small>
          </span>
        </>
      ),
      foot: counselor ? undefined : (r) => <TodayText row={r} t={t} num={num} />,
    },
    search: { placeholder: t('classes.search'), maxLength: 100 },
    presets: counselor
      ? undefined
      : {
          key: 'today',
          all: t('classes.presets.all'),
          choices: [
            ...(o.dayKnown
              ? [
                  { value: 'marked', label: t('classes.presets.marked') },
                  { value: 'not', label: t('classes.presets.notMarked') },
                ]
              : []),
          ],
          ...(o.noTeacher > 0 && { alert: { value: 'noteacher', label: t('classes.presets.noTeacher') } }),
        },
    filters: [{ key: 'grade', label: t('classes.grade.label'), all: t('classes.grade.all'), choices: o.grades }],
    bulk,
    action: counselor
      ? undefined
      : {
          id: 'remind',
          label: t('classes.col.remind'),
          cell: (r) =>
            remindable(r) ? (
              <RemindButton label={t('classes.remind')} name={t('classes.remindLabel', { name: r.teacherName ?? '', class: r.name })} onPress={() => o.onRemind([r])} />
            ) : null,
        },
    rowTap: 'quick',
    quickLook: counselor ? ['Room and class teacher', 'Size against the room', 'Open class'] : ['Room and class teacher', "Today's attendance", "This week's bars", "Today's periods", 'Size against the room', 'Next step'],
  }
}

/** What each preset keeps. */
export function matchesPreset(row: ClassRow, preset: string | undefined): boolean {
  if (preset === 'marked') return row.today === 'taken'
  if (preset === 'not') return row.today === 'notTaken'
  if (preset === 'noteacher') return !row.teacherName
  return true
}
