import type { ReactNode } from 'react'
import { isRestrictedContact } from '@edforge/types'
import { familyMarksOf } from './useStudentsData'
import { ID_CARDS_MAX, type StudentListItemDto, type StudentResponseDto } from '@aibrains/shared-types'
import { ArrowRightLeft, Download, IdCard, Phone } from 'lucide-react'
import { Avatar, JobChip, Who, type SheetBulkAction, type SheetChoice, type SheetColumn, type SheetColumns, type SheetPresets, type TableSheet } from '@edforge/ui'
import { listGuardian, noWord, telHref, type Absence } from '../../../lib/school/absent-today'
import { statusGroup } from '../../../lib/school/students'
import { callsAbsent, maskPhone, personaSees, type StudentsPersona } from '../../../lib/school/students-list'
import type { StudentRow } from './useStudentsList'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface StudentsSheetContext {
  t: Translate
  formatNumber: (n: number) => string
  /** "Aug 24", in the school's calendar. */
  formatDay: (day: string) => string
  /** The Class column's code: "7 B", "Grade 9". */
  classOf: (row: StudentRow) => string
  /** The class as staff say it, for the phone row and the card: "Grade 7 B". */
  classNameOf: (row: StudentRow) => string
  /** The Parent column fits beside the others only on a desktop. */
  wide: boolean
  /** The reader may see attendance (`attendance:view`). */
  attendanceOn: boolean
  /** Anything to fix: the To fix preset shows only above 0 (R-5). */
  toFix: number
  grades: readonly SheetChoice[]
  /** A teacher's classes, as presets ("8 B" → its section id). */
  classes: readonly SheetChoice[]
  canMove: boolean
  /** The To fix preset is showing: its pairs are read by their ids. */
  toFixView: boolean
  /** The Absent today preset is showing: each absent student's word from home and guardian. */
  absent?: ReadonlyMap<string, Absence> | null
  onMove: (rows: readonly StudentRow[]) => void
  onExport: (rows: readonly StudentRow[]) => void
  /** Absent while the school has ID cards switched off. */
  onPrintCards?: (rows: readonly StudentRow[]) => void
}

// The list's own line for low attendance: the approved frame marks a rate under 80% (students/list.js attTxt).
const LIST_LOW = 80

const face = (r: StudentRow, quiet = false) => <Avatar name={r.name} personId={r.id} personKind={quiet ? undefined : 'student'} size="md" decorative className="flex-none" />

function note(r: StudentRow, { t, formatDay, toFixView }: StudentsSheetContext): ReactNode {
  if (r.pair && !r.pair.kept) return <span>{r.added ? t('studentsList.dup.added', { day: formatDay(r.added) }) : t('studentsList.dup.newRecord')}</span>
  // Beside its second record, the kept one is read by its id alone.
  if (r.pair && toFixView) return null
  if (statusGroup(r.student.status) === 'left') return <span>{t('studentsList.left')}</span>
  if (r.review.some((x) => x !== 'duplicate')) return <span className="text-state-warning-fg">{t('studentsList.needsReview')}</span>
  if (r.joined) return <span>{t('studentsList.joined', { day: formatDay(r.joined) })}</span>
  return null
}

function idLine(r: StudentRow, ctx: StudentsSheetContext): ReactNode {
  const id = r.student.studentNumber
  const n = note(r, ctx)
  if (!id) return n
  return (
    <>
      {id}
      {n && <> · {n}</>}
    </>
  )
}

function attendanceText(r: StudentRow, t: Translate, formatNumber: (n: number) => string): ReactNode {
  if (r.pair && !r.pair.kept) return <span className="text-text-tertiary">{t('studentsList.dup.noneYet')}</span>
  const rate = r.attendance?.rate
  if (rate === null || rate === undefined) return <span className="text-text-tertiary">—</span>
  const pct = formatNumber(Math.round(rate))
  return rate < LIST_LOW ? <span className="tabular-nums text-state-warning-fg">{t('studentsList.low', { pct })}</span> : <span className="tabular-nums">{t('studentsList.pct', { pct })}</span>
}

const fullName = (g: { firstName?: string; lastName?: string }) => [g.firstName, g.lastName].filter(Boolean).join(' ')

/**
 * The parent's number a list row carries: beside the guardians, never on them, and already masked for some readers
 * (flag acadStudentListPhone). `shown` is how it reads masked; a record still under duplicate review has none.
 * Where a guardian is contact-restricted, the number shows only when the row says it is an open guardian's.
 */
export function rowPhone(r: StudentRow): { number: string; masked: boolean; shown: string; name?: string; relationship?: string } | undefined {
  // The published types do not yet carry whose number it is.
  const row = r.student as StudentResponseDto & Pick<StudentListItemDto, 'guardianPhone' | 'guardianPhoneMasked'> & { guardianName?: string; guardianRelationship?: string }
  const number = r.pair || familyMarksOf(r.student) ? undefined : row.guardianPhone
  if (!number) return undefined
  const guardians = row.guardians ?? []
  if (guardians.some((g) => g.contactRestricted) && !guardians.some((g) => !g.contactRestricted && fullName(g) === row.guardianName)) return undefined
  const masked = !!row.guardianPhoneMasked
  return { number, masked, shown: masked ? `•••-${number.replace(/\D/g, '')}` : maskPhone(number), name: row.guardianName, relationship: row.guardianRelationship }
}

function parentText(r: StudentRow, t: Translate): ReactNode {
  // A name beside a number is that number's guardian; a row that doesn't say whose it is shows the number alone.
  const phone = rowPhone(r)
  if (phone) {
    return (
      <>
        {phone.name && `${phone.name} · `}
        <span className="tabular-nums">{phone.shown}</span>
      </>
    )
  }
  const { guardian: g } = listGuardian(r.student.guardians)
  if (!g) return <span className="text-text-tertiary">{t('studentsList.noGuardian')}</span>
  if (familyMarksOf(r.student) === 'failed') return `${fullName(g)} · ${t('studentRecord.askOffice')}`
  return fullName(g)
}

/** The guardian to call: the day's own contact, else the list row's. A name and a number are always one person's. */
function toCall(r: StudentRow, a: Absence | undefined) {
  const { guardian: g, mayCall } = listGuardian(r.student.guardians)
  const named = { name: g ? fullName(g) : null, phone: null, tel: null }
  if (!mayCall || familyMarksOf(r.student)) return named
  const restricted = a?.guardian && isRestrictedContact(a.guardian, r.student.guardians ?? [])
  if (a?.guardian && !restricted) return { name: a.guardian.name, phone: a.guardian.phone, tel: telHref(a.guardian.phone) }
  const row = rowPhone(r)
  if (!row) return named
  const phone = row.masked ? null : row.number
  return { name: row.name ?? null, phone, tel: telHref(phone) }
}

export function wordText(a: Absence | undefined, t: Translate, day: (iso: string) => string): ReactNode {
  if (!a) return null
  if (a.late) return <span>{a.late.at ? t('studentsList.out.late', { time: a.late.at }) : t('studentsList.out.lateNoTime')}</span>
  if (noWord(a)) return <span className="text-state-warning-fg">{t(a.unsure ? 'studentsList.out.noReason' : 'studentsList.out.none')}</span>
  if (!a.word && a.leave) {
    const { state, reason, at } = a.leave
    const approved = state === 'approved'
    const word = reason && at
      ? t(approved ? 'studentsList.out.leaveReasonApproved' : 'studentsList.out.leaveReasonAsked', { reason, date: day(at) })
      : reason ?? t(approved ? 'studentsList.out.leaveApproved' : 'studentsList.out.leaveAsked')
    return <span data-clarity-mask="true">{word}</span>
  }
  return <span data-clarity-mask="true">{a.word ?? t('studentsList.out.excused')}</span>
}

export function studentsSheet(persona: StudentsPersona, ctx: StudentsSheetContext): TableSheet<StudentRow> {
  const { t, formatNumber, classOf, classNameOf, toFixView } = ctx
  const sees = personaSees(persona)
  const teacher = persona === 'teacher'
  const lead = {
    id: 'student',
    label: t('studentsList.col.student'),
    name: (r: StudentRow) => r.name,
    cell: (r: StudentRow) => <Who face={face(r, !!r.pair && !r.pair.kept)} name={r.name} sub={idLine(r, ctx)} />,
  }
  const cls: SheetColumn<StudentRow> = { id: 'class', label: t('studentsList.col.class'), cell: (r) => <span className="whitespace-nowrap">{classOf(r)}</span> }
  const attendance: SheetColumn<StudentRow> = {
    id: 'attendance',
    label: t('studentsList.col.attendance'),
    cell: (r) => attendanceText(r, t, formatNumber),
  }
  const parent: SheetColumn<StudentRow> = { id: 'parent', label: t('studentsList.col.parent'), quiet: true, besideHidden: true, cell: (r) => parentText(r, t) }

  const exportAction: SheetBulkAction<StudentRow> = { id: 'export', label: () => t('studentsList.bulk.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, run: (rows) => ctx.onExport(rows) }
  // The server prints one class's cards at a time.
  const cardsBlocked = (rows: readonly StudentRow[]) => {
    if (rows.some((r) => !r.section)) return t('studentsList.cards.noClass')
    if (new Set(rows.map((r) => r.section?.sectionId)).size > 1) return t('studentsList.cards.oneClass')
    return rows.length > ID_CARDS_MAX ? t('studentsList.cards.tooMany', { max: formatNumber(ID_CARDS_MAX) }) : undefined
  }
  const { onPrintCards } = ctx
  const cardsAction: SheetBulkAction<StudentRow>[] = onPrintCards
    ? [{ id: 'cards', label: () => t('studentsList.bulk.cards'), icon: <IdCard className="h-4 w-4" aria-hidden="true" />, disabledReason: cardsBlocked, run: (rows) => onPrintCards(rows) }]
    : []
  const moveAction: SheetBulkAction<StudentRow> = {
    id: 'move',
    label: () => t('studentsList.bulk.move'),
    icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
    disabledReason: (rows) => (new Set(rows.map((r) => r.grade)).size > 1 ? t('studentsList.move.oneGrade') : undefined),
    run: (rows) => ctx.onMove(rows),
  }

  // Ruling R-5: the v1 alert keeps the alert slot for everyone; To fix is the last ordinary preset, leaders only, shown above 0.
  const schoolPresets: SheetPresets = {
    key: 'show',
    all: t('studentsList.preset.all'),
    choices: [
      { value: 'review', label: t('studentsList.preset.review') },
      { value: 'new', label: t('studentsList.preset.new') },
      { value: 'left', label: t('studentsList.preset.left') },
      ...(callsAbsent(persona) && ctx.attendanceOn ? [{ value: 'today', label: t('studentsList.preset.today') }] : []),
      ...(sees.bulk && ctx.toFix > 0 ? [{ value: 'tofix', label: t('studentsList.preset.tofix') }] : []),
    ],
    ...(ctx.attendanceOn && { alert: { value: 'absent', label: t('studentsList.preset.absent') } }),
    ...(callsAbsent(persona) && ctx.attendanceOn && { tight: true }),
  }
  const presets: SheetPresets | undefined = teacher ? (ctx.classes.length > 1 ? { key: 'class', all: t('studentsList.preset.myClasses'), choices: ctx.classes } : undefined) : schoolPresets
  const gradeFilter = { key: 'grade', label: t('studentsList.grade'), all: t('studentsList.preset.all'), choices: ctx.grades }
  const sub = (r: StudentRow) => {
    const n = r.pair ? null : statusGroup(r.student.status) === 'left' ? t('studentsList.left') : r.review.some((x) => x !== 'duplicate') ? t('studentsList.needsReview') : null
    if (out) {
      const who = toCall(r, out.get(r.id))
      return (
        <>
          <span className="block">{classNameOf(r)}{who.name && <> · {who.name}</>}</span>
          {familyMarksOf(r.student) === 'failed' && <span className="block">{t('studentRecord.askOffice')}</span>}
          <span className="block">{wordText(out.get(r.id), t, ctx.formatDay)}</span>
        </>
      )
    }
    return (
      <>
        {classNameOf(r)}
        {toFixView && r.pair && r.student.studentNumber && <> · {r.student.studentNumber}</>}
        {n && <> · {n}</>}
      </>
    )
  }

  const out = ctx.absent
  const guardian: SheetColumn<StudentRow> = {
    id: 'parent',
    label: t('studentsList.col.parent'),
    quiet: true,
    cell: (r) => {
      const who = toCall(r, out?.get(r.id))
      if (!who.name && !who.phone) return <span className="text-text-tertiary">{t('studentsList.noGuardian')}</span>
      return (
        <span data-clarity-mask="true">
          {who.name}
          {(ctx.wide || !who.name) && who.phone && <span className="tabular-nums">{who.name && ' · '}{who.phone}</span>}
          {familyMarksOf(r.student) === 'failed' && <span className="block">{t('studentRecord.askOffice')}</span>}
        </span>
      )
    },
  }
  const word: SheetColumn<StudentRow> = { id: 'today', label: t('studentsList.col.today'), cell: (r) => wordText(out?.get(r.id), t, ctx.formatDay) }
  const call = (r: StudentRow) => {
    // A student who came in is here: nobody to call.
    if (out?.get(r.id)?.late) return null
    const who = toCall(r, out?.get(r.id))
    if (!who.tel) return null
    return (
      <JobChip href={who.tel} label={who.name ? t('studentsList.out.callName', { name: who.name }) : t('studentsList.out.call')} icon={<Phone aria-hidden="true" />}>
        {t('studentsList.out.call')}
      </JobChip>
    )
  }
  const columns: SheetColumns<StudentRow> = (out ? [cls, guardian, word] : [cls, ...(ctx.wide ? [parent] : []), ...(ctx.attendanceOn ? [attendance] : [])]) as unknown as SheetColumns<StudentRow>
  const bulk: SheetBulkAction<StudentRow>[] = sees.bulk ? [...(ctx.canMove ? [moveAction] : []), ...cardsAction, exportAction] : []

  return {
    id: `academics.students.${persona}`,
    job: {
      brings: 'The school’s students and the exceptions in them.',
      decides: 'Whose record to fix, who has stopped coming, who is new, who left.',
      next: 'Open a student, move a class, export.',
    },
    label: t('studentsList.title'),
    noun: t('studentsList.noun'),
    rowId: (r) => r.id,
    lead,
    columns,
    phone: {
      face: (r) => face(r, !!r.pair && !r.pair.kept),
      title: (r) => r.name,
      sub,
      href: (r) => `/academics/students/${r.id}`,
      // The second record of a pair says "Check"; beside it, in To fix, the kept one says nothing.
      value: (r) => {
        if (out) return null
        if (r.pair && !r.pair.kept) return t('studentsList.dup.check')
        if (r.pair && toFixView) return null
        return ctx.attendanceOn ? attendanceText(r, t, formatNumber) : null
      },
    },
    card: {
      who: (r) => <Who face={face(r)} name={r.name} sub={r.student.studentNumber} />,
      foot: (r) => (
        <>
          <span>{classNameOf(r)}</span>
          {ctx.attendanceOn && attendanceText(r, t, formatNumber)}
        </>
      ),
    },
    search: { placeholder: t('studentsList.search'), label: t('studentsList.searchLabel'), maxLength: 100 },
    presets,
    filters: teacher ? [] : [gradeFilter],
    bulk,
    ...(out && { action: { id: 'call', label: t('studentsList.out.call'), cell: call, onPhone: true } }),
    rowTap: 'quick',
  }
}
