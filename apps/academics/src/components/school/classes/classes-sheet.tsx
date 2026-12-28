/**
 * The Classes table sheet (design v2 `classes/list`, DT-6): what fills the
 * kit's table for the leaders (admin, principal, vice-principal) and the
 * counselor. A teacher gets cards, never this table.
 *
 * Leaders: Class, Homeroom teacher, Students, Attendance today; presets All,
 * Attendance in, Not marked, then To fix (no homeroom teacher, or a student
 * enrolled in another grade). The counselor: Class, Homeroom teacher,
 * Students, with Export only.
 */
import type { ReactNode } from 'react'
import { Bell, Check, Download, Printer } from 'lucide-react'
import { Avatar, Who, cn, focusRing, type SheetBulkAction, type TableSheet } from '@edforge/ui'
import { nearlyFull, overCapacity, type ClassRow } from './classes-model'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface ClassesSheetOptions {
  t: Translate
  num: (n: number) => string
  counselor: boolean
  /** The grades in the school's order, for the Grade pill. */
  grades: readonly { value: string; label: string }[]
  /** The day is a school day with its overview read: the attendance presets mean something. */
  dayKnown: boolean
  /** Too early in the day to list classes as not marked. */
  early?: boolean
  /** How many classes have no classwork this term; the preset is offered only above zero. */
  noWork?: number
  /** While No classwork yet is the preset: the class's subjects with none. It takes the attendance column's place. */
  noWorkIn?: (row: ClassRow) => readonly string[]
  /** Remind is on for this school and this person (`acadAttendanceNudge`). */
  canRemind: boolean
  /** The time a class's teacher was reminded today, once Remind has gone. */
  remindedAt: (row: ClassRow) => string | undefined
  /** While To fix is the preset: the line a mismatched class shows in its attendance cell. */
  mismatchLine: (row: ClassRow) => string | undefined
  onRemind: (rows: readonly ClassRow[]) => void
  onPrint: (rows: readonly ClassRow[]) => void
  onExport: (rows: readonly ClassRow[]) => void
  /** The class's address, so a phone row is a link; none where a tap opens the sheet instead. */
  href: (row: ClassRow) => string | undefined
}

export function ClassCode({ row, size = 'md' }: { row: ClassRow; size?: 'md' | 'row' | 'xl' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex-none whitespace-nowrap tabular-nums text-text-primary',
        size === 'xl'
          ? 'font-display text-3xl font-[650] leading-[1.15] tracking-[-0.01em]'
          : cn(
              'inline-block font-bold',
              row.pre ? 'text-phone-subhead' : 'text-lg tracking-[-0.01em]',
              // After the size: tailwind-merge drops a leading that comes before it.
              'leading-5.5',
              // The frame's widths: 44px at least in the table, 68px in a phone row (100px for an early-years name).
              size === 'md' ? 'min-w-11' : row.pre ? 'w-25' : 'w-17',
              // A phone row's slot is fixed: a long name wraps inside it instead of printing over the teacher.
              size === 'row' && 'line-clamp-2 whitespace-normal break-words',
              // A class with no grade keeps its own name, which is too long for the code's slot.
              size === 'row' && !row.grade && 'w-25 text-phone-subhead',
            ),
      )}
    >
      {row.code}
    </span>
  )
}

// The frame's small face is 28px (`.ef-av.sm`); the kit's sm is 32, which makes every row 4px taller than drawn.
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
      {num(row.students)} <span className="text-text-secondary">{t('classes.ofCapacity', { capacity: num(row.capacity) })}</span>
      {nearlyFull(row.students, row.capacity) && <span className="ms-1 text-state-warning-fg">{t('classes.nearlyFull')}</span>}
      {overCapacity(row.students, row.capacity) && <span className="ms-1 text-state-warning-fg">{t('classes.overCapacity')}</span>}
    </span>
  )
}

function TodayText({ row, t, num }: { row: ClassRow; t: Translate; num: (n: number) => string }): ReactNode {
  if (row.today === 'notTaken') return <span className="whitespace-nowrap text-state-warning-fg">{t('classes.notMarked')}</span>
  if (row.noneDue) return <span className="text-text-secondary">{t('classes.noneToday')}</span>
  if (row.today !== 'taken') return null
  if (row.present === undefined) return <span className="text-text-secondary">{t('classes.marked')}</span>
  return (
    <span className="whitespace-nowrap tabular-nums">
      {t('classes.present', { present: num(row.present), total: num(row.students) })} <span className="text-text-secondary">{t('classes.presentWord')}</span>
    </span>
  )
}

function Reminded({ time, t }: { time: string; t: Translate }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-phone-footnote leading-4.5 text-text-secondary">
      <Check className="h-4 w-4" aria-hidden="true" />
      {t('classes.reminded', { time })}
    </span>
  )
}

function RemindButton({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onPress()
      }}
      aria-label={name}
      className={cn(
        'relative inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-background-tertiary pl-3 pr-3.5 text-sm font-medium text-text-primary transition-colors hover:bg-tint-soft hover:text-tint-ink after:absolute after:inset-x-0 after:-inset-y-1 touch:h-11',
        focusRing,
      )}
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {label}
    </button>
  )
}

export function classesSheet(o: ClassesSheetOptions): TableSheet<ClassRow> {
  const { t, num, counselor } = o
  const teacherCell = (r: ClassRow) => (r.teacherName ? <Who face={<TeacherFace row={r} />} name={r.teacherName} /> : <NoTeacher t={t} />)
  const remindable = (r: ClassRow) => o.canRemind && r.today === 'notTaken' && !!r.teacherId && !o.remindedAt(r)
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
                disabledReason: (rows: readonly ClassRow[]) => (rows.some(remindable) ? undefined : t('classes.bulk.remindNone')),
                run: (rows: readonly ClassRow[]) => o.onRemind(rows.filter(remindable)),
              },
            ]
          : []),
        { id: 'print', label: () => t('classes.bulk.print'), icon: <Printer className="h-4 w-4" aria-hidden="true" />, run: (rows) => o.onPrint(rows) },
        exportAction,
      ]
  const todayCell = (r: ClassRow) => {
    const fix = o.mismatchLine(r)
    if (fix) return <span className="whitespace-nowrap text-state-warning-fg">{fix}</span>
    if (r.today !== 'notTaken') return <TodayText row={r} t={t} num={num} />
    return (
      <span className="flex items-center gap-3">
        <TodayText row={r} t={t} num={num} />
        {o.remindedAt(r) && <Reminded time={o.remindedAt(r) ?? ''} t={t} />}
        {remindable(r) && <RemindButton label={t('classes.remind')} name={t('classes.remindLabel', { name: r.teacherName ?? '', class: r.name })} onPress={() => o.onRemind([r])} />}
      </span>
    )
  }
  const noWorkIn = o.noWorkIn
  const noWorkText = (r: ClassRow, key: 'none' | 'in') => <span className="text-state-warning-fg">{t(`classes.noWork.${key}`, { subjects: noWorkIn!(r).join(', ') })}</span>
  return {
    id: counselor ? 'academics.classes.counselor' : 'academics.classes.lead',
    job: counselor
      ? { brings: 'Every class and its homeroom teacher.', decides: 'Which class to look into.', next: 'Open the class.' }
      : { brings: 'Every class: staffed, within its room, attendance in.', decides: 'Who to remind, which class has no homeroom teacher, what to fix.', next: 'Remind, choose a homeroom teacher, fix a grade, or open the class.' },
    label: t('classes.title'),
    noun: t('classes.noun'),
    rowId: (r) => r.id,
    lead: { id: 'class', label: t('classes.col.class'), name: (r) => r.name, cell: (r) => <ClassCode row={r} /> },
    columns: counselor
      ? [
          { id: 'teacher', label: t('classes.col.teacher'), cell: teacherCell },
          { id: 'students', label: t('classes.col.students'), cell: (r) => <SizeText row={r} t={t} num={num} /> },
          // On my watch list: no counselor watch list exists yet (edforge#2499), so the column is left out.
        ]
      : [
          { id: 'teacher', label: t('classes.col.teacher'), cell: teacherCell },
          { id: 'students', label: t('classes.col.students'), cell: (r) => <SizeText row={r} t={t} num={num} /> },
          noWorkIn
            ? { id: 'classwork', label: t('classes.col.classwork'), cell: (r) => noWorkText(r, 'none') }
            : { id: 'today', label: t('classes.col.today'), cell: todayCell },
        ],
    phone: {
      href: o.href,
      // The code is drawn for the eye; the row's link still says which class it is.
      face: (r) => (
        <>
          <span className="sr-only">{r.name}</span>
          <ClassCode row={r} size="row" />
        </>
      ),
      title: (r) => r.teacherName ?? <NoTeacher t={t} />,
      sub: counselor
        ? undefined
        : (r) => {
            if (noWorkIn) return noWorkText(r, 'in')
            const at = o.remindedAt(r)
            return (
              <>
                <TodayText row={r} t={t} num={num} />
                {at && <span className="text-text-secondary"> · {t('classes.reminded', { time: at })}</span>}
              </>
            )
          },
      value: (r) => <span className="tabular-nums text-text-secondary">{num(r.students)}</span>,
    },
    card: {
      who: (r) => (
        <>
          <ClassCode row={r} size="xl" />
          <span className="min-w-0">
            <b className="block truncate text-sm font-semibold leading-5 text-text-primary">{r.teacherName ?? t('classes.noTeacher')}</b>
            <small className="block whitespace-nowrap text-phone-footnote leading-4.5 tabular-nums text-text-secondary">
              {r.capacity ? t('classes.cardSize', { students: num(r.students), capacity: num(r.capacity) }) : t('classes.cardCount', { count: r.students, value: num(r.students) })}
            </small>
          </span>
        </>
      ),
      foot: counselor
        ? undefined
        : (r) => {
            if (noWorkIn) return noWorkText(r, 'in')
            const at = o.remindedAt(r)
            return (
              <>
                <TodayText row={r} t={t} num={num} />
                {at && <span className="text-text-secondary"> · {t('classes.reminded', { time: at })}</span>}
              </>
            )
          },
    },
    search: { placeholder: t('classes.search'), label: t('classes.searchLabel'), maxLength: 100 },
    // To fix is the leaders' last ordinary preset (R-5); the attendance presets only mean something on a read school day.
    presets: counselor
      ? undefined
      : {
          key: 'today',
          all: t('classes.presets.all'),
          choices: [
            ...(o.dayKnown
              ? [
                  { value: 'marked', label: t('classes.presets.marked') },
                  ...(o.early ? [] : [{ value: 'not', label: t('classes.presets.notMarked') }]),
                ]
              : []),
            { value: 'tofix', label: t('classes.presets.toFix') },
          ],
          ...(o.noWork ? { alert: { value: 'nowork', label: t('classes.presets.noClasswork'), dot: true } } : {}),
        },
    filters: [{ key: 'grade', label: t('classes.grade.label'), all: t('classes.grade.all'), choices: o.grades }],
    bulk,
    rowTap: 'quick',
    quickLook: counselor ? ['Room and homeroom teacher', 'Size against the room', 'Open class'] : ['Room and homeroom teacher', "Today's attendance", 'Present this week', 'Size against the room', 'Next step'],
  }
}
