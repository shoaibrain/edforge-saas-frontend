import type { ReactNode } from 'react'
import { ArrowRightLeft, Download, Printer } from 'lucide-react'
import { Avatar, Who, type SheetBulkAction, type SheetChoice, type SheetColumn, type SheetColumns, type SheetPresets, type TableSheet } from '@edforge/ui'
import { statusGroup } from '../../../lib/school/students'
import { LOW_ATTENDANCE_THRESHOLD } from '../../../lib/school/students'
import { personaSees, type StudentsPersona } from '../../../lib/school/students-list'
import type { StudentRow } from './useStudentsList'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface StudentsSheetContext {
  t: Translate
  formatNumber: (n: number) => string
  classOf: (row: StudentRow) => string
  grades: readonly SheetChoice[]
  /** A teacher's classes, as presets ("7 B" → its section id). */
  classes: readonly SheetChoice[]
  canMove: boolean
  onMove: (rows: readonly StudentRow[]) => void
  onExport: (rows: readonly StudentRow[]) => void
  onPrintList: (rows: readonly StudentRow[]) => void
  accountHref?: (row: StudentRow) => string
}

const face = (r: StudentRow) => <Avatar name={r.name} personId={r.id} personKind="student" size="md" decorative className="flex-none" />

function idLine(r: StudentRow, t: Translate): ReactNode {
  const id = r.student.studentNumber
  const note =
    statusGroup(r.student.status) === 'left' ? (
      <span>{t('studentsList.left')}</span>
    ) : r.review.length > 0 ? (
      <span className="text-state-warning-fg">{t('studentsList.needsReview')}</span>
    ) : null
  if (!id) return note
  return (
    <>
      {id}
      {note && <> · {note}</>}
    </>
  )
}

function attendanceText(r: StudentRow, t: Translate, formatNumber: (n: number) => string): ReactNode {
  const rate = r.attendance?.rate
  if (rate === null || rate === undefined) return <span className="text-text-tertiary">—</span>
  const pct = formatNumber(Math.round(rate))
  return rate < LOW_ATTENDANCE_THRESHOLD ? <span className="tabular-nums text-state-warning-fg">{t('studentsList.low', { pct })}</span> : <span className="tabular-nums">{t('studentsList.pct', { pct })}</span>
}

function guardianText(r: StudentRow, t: Translate): ReactNode {
  const g = r.student.guardians?.find((x) => x.isPrimary) ?? r.student.guardians?.[0]
  if (!g) return <span className="text-text-tertiary">{t('studentsList.noGuardian')}</span>
  const rel = g.relationship ? t(`school.students.relationship.${g.relationship}`) : ''
  return (
    <>
      {[g.firstName, g.lastName].filter(Boolean).join(' ')}
      {rel && !rel.startsWith('school.') && <span className="text-text-tertiary"> · {rel}</span>}
    </>
  )
}

function emergencyText(r: StudentRow, t: Translate): ReactNode {
  const c = r.student.emergencyContacts?.[0]
  if (!c) return <span className="text-text-tertiary">{t('studentsList.noEmergency')}</span>
  return <>{c.name}</>
}

function statusText(r: StudentRow, t: Translate): ReactNode {
  if (r.review.length > 0 && statusGroup(r.student.status) === 'active') return <span className="text-state-warning-fg">{t('studentsList.needsReview')}</span>
  return <span className="text-text-secondary">{t(`studentsList.status.${statusGroup(r.student.status)}`)}</span>
}

export function studentsSheet(persona: StudentsPersona, ctx: StudentsSheetContext): TableSheet<StudentRow> {
  const { t, formatNumber, classOf } = ctx
  const sees = personaSees(persona)
  const lead = {
    id: 'student',
    label: t('studentsList.col.student'),
    name: (r: StudentRow) => r.name,
    cell: (r: StudentRow) => <Who face={face(r)} name={r.name} sub={idLine(r, t)} />,
    sortKey: 'name',
    sortValue: (r: StudentRow) => r.name,
  }
  const cls: SheetColumn<StudentRow> = { id: 'class', label: t('studentsList.col.class'), cell: (r) => <span className="whitespace-nowrap">{classOf(r)}</span>, sortKey: 'class', sortValue: classOf }
  const attendance: SheetColumn<StudentRow> = {
    id: 'attendance',
    label: t('studentsList.col.attendance'),
    cell: (r) => attendanceText(r, t, formatNumber),
    sortKey: 'attendance',
    sortValue: (r) => r.attendance?.rate ?? 101,
  }
  const guardian: SheetColumn<StudentRow> = { id: 'guardian', label: t('studentsList.col.guardian'), quiet: true, besideHidden: true, cell: (r) => guardianText(r, t) }

  const exportAction: SheetBulkAction<StudentRow> = { id: 'export', label: () => t('studentsList.bulk.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, run: (rows) => ctx.onExport(rows) }
  const moveAction: SheetBulkAction<StudentRow> = {
    id: 'move',
    label: () => t('studentsList.bulk.move'),
    icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
    primary: true,
    disabledReason: (rows) => (new Set(rows.map((r) => r.grade)).size > 1 ? t('studentsList.move.oneGrade') : undefined),
    run: (rows) => ctx.onMove(rows),
  }
  const printList: SheetBulkAction<StudentRow> = {
    id: 'print',
    label: () => t('studentsList.bulk.printList'),
    icon: <Printer className="h-4 w-4" aria-hidden="true" />,
    primary: true,
    disabledReason: (rows) => (new Set(rows.map((r) => r.section?.sectionId ?? '')).size !== 1 || !rows[0]?.section ? t('studentsList.printOneClass') : undefined),
    run: (rows) => ctx.onPrintList(rows),
  }

  const absent: SheetChoice = { value: 'absent', label: t('studentsList.preset.absent') }
  const leadPresets: SheetPresets = {
    key: 'show',
    all: t('studentsList.preset.all'),
    choices: [
      { value: 'active', label: t('studentsList.preset.active') },
      { value: 'review', label: t('studentsList.preset.review') },
      { value: 'left', label: t('studentsList.preset.left') },
    ],
    ...(sees.attendance && { alert: absent }),
  }
  const gradeFilter = { key: 'grade', label: t('studentsList.grade'), all: t('studentsList.preset.all'), choices: ctx.grades }
  const sub = (r: StudentRow) => {
    const note = statusGroup(r.student.status) === 'left' ? t('studentsList.left') : r.review.length > 0 ? t('studentsList.needsReview') : null
    return (
      <>
        {classOf(r)}
        {note && <> · <span className={r.review.length > 0 && statusGroup(r.student.status) !== 'left' ? 'text-state-warning-fg' : undefined}>{note}</span></>}
      </>
    )
  }

  let columns: SheetColumns<StudentRow>
  let presets: SheetPresets | undefined
  let bulk: SheetBulkAction<StudentRow>[] = []
  let action: TableSheet<StudentRow>['action']
  switch (persona) {
    case 'admin':
    case 'principal':
      columns = [cls, guardian, attendance]
      presets = leadPresets
      bulk = ctx.canMove ? [moveAction, exportAction] : [exportAction]
      break
    case 'vice-principal':
      columns = [cls, attendance, { id: 'status', label: t('studentsList.col.status'), cell: (r) => statusText(r, t) }]
      presets = { key: 'show', all: t('studentsList.preset.all'), choices: [], alert: absent }
      bulk = [exportAction]
      break
    case 'teacher':
      columns = [cls, guardian, attendance]
      presets = ctx.classes.length > 1 ? { key: 'class', all: t('studentsList.preset.myClasses'), choices: ctx.classes } : undefined
      bulk = [printList]
      break
    case 'counselor':
      columns = [cls, attendance]
      presets = { key: 'show', all: t('studentsList.preset.all'), choices: [], alert: absent }
      bulk = [exportAction]
      break
    case 'nurse':
      columns = [cls, { id: 'emergency', label: t('studentsList.col.emergency'), cell: (r) => emergencyText(r, t) }]
      break
    case 'accountant':
      columns = [cls, guardian]
      bulk = [exportAction]
      if (ctx.accountHref) {
        const href = ctx.accountHref
        action = {
          id: 'account',
          label: t('studentsList.account'),
          cell: (r) => (
            <a href={href(r)} className="whitespace-nowrap rounded-lg px-2 py-1 text-sm font-semibold text-tint-ink hover:bg-tint-soft">
              {t('studentsList.account')}
            </a>
          ),
        }
      }
      break
    case 'librarian':
      columns = [cls]
      break
  }

  return {
    id: `academics.students.${persona}`,
    job: {
      brings: 'The school’s students and the exceptions in them.',
      decides: 'Whose record to fix, who has stopped coming, who left.',
      next: 'Open a student, move a class, export.',
    },
    label: t('studentsList.title'),
    noun: t('studentsList.noun'),
    rowId: (r) => r.id,
    lead,
    columns,
    phone: {
      face,
      title: (r) => r.name,
      sub,
      value: sees.attendance ? (r) => attendanceText(r, t, formatNumber) : undefined,
    },
    card: {
      who: (r) => <Who face={face(r)} name={r.name} sub={r.student.studentNumber} />,
      foot: (r) => (
        <>
          <span>{classOf(r)}</span>
          {sees.attendance && attendanceText(r, t, formatNumber)}
        </>
      ),
    },
    search: { placeholder: t('studentsList.search'), label: t('studentsList.searchLabel'), maxLength: 100 },
    presets,
    filters: persona === 'teacher' ? [] : [gradeFilter],
    bulk: sees.bulk ? bulk : [],
    action,
    rowTap: 'quick',
  }
}
