/**
 * Import students (/students/import), on the Bring in kit: Bring → Match →
 * Check → Add. A file, cells pasted from a spreadsheet, or (for archetypes
 * whose reporting body exports one) the government student register.
 *
 * Nothing is saved before Add. Rows are checked by the server's dry run; a
 * question the file raises (a grade the school doesn't have, birthdays that
 * read two ways) is asked once, and only one-off rows are fixed by hand. The
 * import runs as a background job, which can be undone once it ends.
 */
import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Landmark, Upload } from 'lucide-react'
import {
  AddOutcome,
  AddProgress,
  AddResult,
  BringDropZone,
  BringSheetPicker,
  BringSourceList,
  Checkbox,
  CheckClear,
  CheckCounts,
  CheckQuestions,
  Drawer,
  ImportCommitNote,
  ImportFileFacts,
  ImportNotice,
  ImportNumberFormat,
  ImportStepFrame,
  ImportTemplateNote,
  LoadingState,
  MatchColumns,
  PageHead,
  RowFixDetail,
  RowFixes,
  SkeletonRows,
  TaskAction,
  TaskCommit,
  TaskPage,
  useBreakpoint,
  useConfirm,
  useMediaQuery,
  useTaskFrame,
  type CheckQuestionData,
  type RowFix,
} from '@edforge/ui'
import { useTenantContext } from '@edforge/forms'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { useDockPlace } from '@edforge/config/dock-place'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { useCurrentAcademicYear, useSchoolProfile } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import {
  useIemisImportJob,
  useImportMappings,
  useImportStudents,
  usePreviewIemisImport,
  usePreviewStudentImport,
  useSaveImportMapping,
  useStartIemisImport,
  useStudentImportJob,
  useStudentImportJobs,
} from '../../../hooks/useStudents'
import { parseIemisXlsx } from '../../students/iemis/iemis-parser'
import type { IemisParseResult } from '../../students/iemis/iemis-import.types'
import {
  IMPORT_FIELDS,
  TEMPLATE_FIELDS,
  dayMonthOrder,
  guessMatches,
  importPayload,
  mappingColumns,
  missingRequired,
  readDate,
  readGrade,
  readRows,
  registerRows,
  rowsToFixCsv,
  savedMatches,
  sectionKey,
  serverRows,
  templateCsv,
  type CheckedRow,
  type DayMonth,
  type FixField,
  type ImportField,
  type Matches,
  type ReadRow,
  type RowNote,
} from '../../../lib/school/import'
import { GENERIC_IMPORT_MAX_ROWS, GENERIC_IMPORT_SYNC_MAX_ROWS, type GenericImportResult, type ImportJobStatus, type ImportRowResult } from '../../../types/wave1'
import { gradeName } from '../curriculum/labels'
import { sectionKeys, useAllSchoolSections } from '../../../hooks/useSections'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { createSectionsByGrade } from '../../../services/academics.service'
import { useStudentsData } from './useStudentsData'
import { readBook, readPasted, type Book, type Sheet } from './import/files'
import { RecentImports } from './import/RecentImports'
import { useUndoStudentImport } from './import/undo'

const MAX_ROWS = GENERIC_IMPORT_MAX_ROWS
const RECENT_JOBS = 5
const LEAVE = 'out'
const ENDED: readonly ImportJobStatus[] = ['succeeded', 'failed']
const PREFIX = 'school.students.import.'

type Step = 'bring' | 'sheet' | 'match' | 'check' | 'add'

/** What the Check step was told: the answers, the typed-over cells, whether new students are admitted. */
interface Choices {
  matches: Matches
  order: DayMonth | null
  grades: Record<string, string>
  sections: Record<string, string>
  fixes: Record<number, Partial<Record<FixField, string>>>
  admit: boolean
  same: SameChild[]
}

/** A child the file lists twice, and which of the two rows the office keeps. */
interface SameChild {
  name: string
  first: number
  second: number
  keep: 'first' | 'second' | 'two'
}

const EMPTY_ANSWERS = { order: null, grades: {}, sections: {}, fixes: {}, same: [] }
/** The row an answer drops: it is not sent, so the server reads the one kept as the only one. */
const droppedRow = (s: SameChild) => (s.keep === 'first' ? s.second : s.keep === 'second' ? s.first : null)
const NO_CLASS = 'none'
const ADD_CLASS = 'add'
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** A row's class as the file says it: "7C", or the grade and the class column together ("8 B"). */
function classAsWritten(grade: string, section: string): string {
  return grade.toUpperCase().endsWith(section.toUpperCase()) ? grade : `${grade} ${section}`
}

/** A child who may already be here, or who is on the list twice: not added until the person says so. */
const MAY_BE_DOUBLE = new Set(['possibleDuplicate', 'possibleDuplicateAny', 'sameInFile'])
/** A job older than this that still says running has died; it must not block the school's imports. */
const RUNNING_JOB_MS = 30 * 60 * 1000
const FIELD_OF: Record<string, FixField> = { firstName: 'name', lastName: 'name', birthDate: 'birthDate', gender: 'gender', gradeLevel: 'grade', guardianPhone: 'guardianPhone' }
const NOTE_FIELD: Record<string, FixField> = { name: 'name', birthday: 'birthDate', gender: 'gender', grade: 'grade' }

export function ImportStudentsPage() {
  if (!useResourcePermissions('students').create) return <ScreenNoAccess screen="import" />
  return <ImportStudents />
}

/** Matching and checking are a task: its own title bar and foot, no dock. */
function TaskFrameOn({ title }: { title: string }) {
  useTaskFrame({ title })
  useDockPlace({ shape: 'task', kind: 'Student' })
  return null
}

/** Bringing the file and the outcome are a page pushed from Students. */
function PlainFrameOn({ back }: { back: string }) {
  useDockPlace({ shape: 'record', kind: 'Student', back: { label: back, href: '/academics/students' } })
  return null
}

function ImportStudents() {
  const { t, locale } = useAcademicsI18n()
  const navigate = useNavigate()
  const tr = (key: string, values?: Record<string, unknown>) => t(PREFIX + key, values)
  const schoolId = useActiveSchoolId() || ''
  const archetype = useTenantContext().archetype ?? null
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const title = t('school.students.importStudents')
  const bp = useBreakpoint()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const desktop = bp === 'desktop' && !touch
  const phone = bp === 'phone'
  const number = (v: number) => v.toLocaleString(locale === 'ne' ? 'ne-NP' : 'en-US')

  const data = useStudentsData(schoolId)
  const { data: profile } = useSchoolProfile(schoolId)
  const { data: year } = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year)
  const grades = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const queryClient = useQueryClient()
  const dryRun = usePreviewStudentImport()
  const runImport = useImportStudents()
  const preview = usePreviewIemisImport()
  const startRegister = useStartIemisImport()
  const mappings = useImportMappings(schoolId)
  const saveMapping = useSaveImportMapping(schoolId)
  const recent = useStudentImportJobs(schoolId, RECENT_JOBS)
  const undo = useUndoStudentImport(schoolId)
  const { confirm, sheet: confirmSheet } = useConfirm()
  const registerInput = useRef<HTMLInputElement>(null)
  const request = useRef(0)

  const [step, setStep] = useState<Step>('bring')
  const [book, setBook] = useState<Book | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [choices, setChoices] = useState<Choices | null>(null)
  const [savedAt, setSavedAt] = useState(false)
  const [picking, setPicking] = useState<number | null>(null)
  const [dry, setDry] = useState<{ sent: ReadRow[]; result: GenericImportResult } | null>(null)
  const [left, setLeft] = useState<number[]>([])
  const [addDoubles, setAddDoubles] = useState(false)
  /** Why the last press on Add sent nothing. */
  const [notSent, setNotSent] = useState<'stillRunning' | 'runningUnknown' | 'listChanged' | null>(null)
  const sending = useRef(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [mappingFailed, setMappingFailed] = useState<string | null>(null)
  const [register, setRegister] = useState<{ parsed: IemisParseResult; rows: CheckedRow[] } | null>(null)
  const [registerAdmit, setRegisterAdmit] = useState(false)
  const [payload, setPayload] = useState<ReadRow[]>([])
  const [jobId, setJobId] = useState<string | null>(null)
  const [registerJobId, setRegisterJobId] = useState<string | null>(null)
  const [undone, setUndone] = useState<{ removed: number; kept: number } | null>(null)
  const [undoFailed, setUndoFailed] = useState<string | null>(null)
  const job = useStudentImportJob(schoolId, jobId)
  const registerJob = useIemisImportJob(registerJobId)

  const offersRegister = archetype === 'PABSON'
  // Classes are asked about only once the rows are being admitted: without a year no one is placed.
  const classes = useAllSchoolSections(schoolId, choices?.admit ? year?.yearId : undefined)
  const fieldLabels = useMemo(() => Object.fromEntries(IMPORT_FIELDS.map((f) => [f, t(`${PREFIX}field.${f}`)])) as Record<ImportField, string>, [t])
  const numbers = useMemo(() => new Map(data.students.map((s) => [s.studentId, s.studentNumber])), [data.students])

  const noteText = (n: RowNote) => (n.key === 'server' ? String(n.values?.message ?? '') : tr(`note.${n.key}`, n.values))
  const notesText = (r: CheckedRow) => r.notes.map(noteText).filter(Boolean).join(' · ')
  const refusal = (err: unknown) => {
    const { code, message } = readApiError(err)
    return code === 'IMPORT_ENROLL_NEEDS_BACKGROUND' ? tr('enrollNeedsBackground') : message
  }
  const notChecked = (err: unknown) => tr('checkFailed', { message: refusal(err) })

  /* ------------------------------------------------------------------ check */

  const read = (s: Sheet, c: Choices) =>
    readRows(s.cells, c.matches, grades, {
      order: c.order ?? autoOrder(s, c.matches),
      gradeAnswers: Object.fromEntries(Object.entries(c.grades).filter(([, g]) => g !== LEAVE)),
      sectionAnswers: Object.fromEntries(Object.entries(c.sections).flatMap(([k, v]) => (v === LEAVE ? [] : [[k, v === NO_CLASS || v === ADD_CLASS ? '' : v]]))),
      fixes: c.fixes,
    }).filter((r) => !c.same.some((s) => droppedRow(s) === r.row))

  const check = async (s: Sheet, c: Choices) => {
    const ticket = ++request.current
    setChoices(c)
    setStep('check')
    setCheckError(null)
    setAddDoubles(false)
    setNotSent(null)
    const sent = read(s, c)
    const enroll = c.admit && year?.yearId ? year.yearId : undefined
    try {
      const result = await dryRun.mutateAsync({ students: sent.map((r) => importPayload(r, !!enroll)), schoolId, ...(enroll && { enrollInAcademicYearId: enroll }) })
      if (ticket === request.current) setDry({ sent, result })
    } catch (err) {
      if (ticket === request.current) setCheckError(notChecked(err))
    }
  }

  const change = (patch: Partial<Choices>) => {
    if (sheet && choices) void check(sheet, { ...choices, ...patch })
  }

  const checked = useMemo(
    () => (register ? register.rows : dry ? serverRows(dry.sent, dry.result.rows, (id) => numbers.get(id)) : []),
    [register, dry, numbers],
  )

  const dates = useMemo(() => {
    if (!sheet || !choices || choices.matches.dateOfBirth === null) return null
    return dayMonthOrder(sheet.cells.map((r) => r[choices.matches.dateOfBirth as number]))
  }, [sheet, choices])

  /** Grades the file wrote that the school doesn't have, with how many rows say each. */
  const unknownGrades = useMemo(() => {
    const out = new Map<string, number[]>()
    if (!sheet || !choices || choices.matches.gradeLevel === null) return out
    sheet.cells.forEach((r, i) => {
      const raw = String(r[choices.matches.gradeLevel as number] ?? '').trim()
      if (raw && !readGrade(raw, grades) && !readGrade(raw.replace(/\s*-?\s*[A-Za-z]$/, ''), grades)) out.set(raw, [...(out.get(raw) ?? []), i + 2])
    })
    return out
  }, [sheet, choices, grades])

  /** The classes of each grade this year, by the name a file would write. */
  const classNames = useMemo(() => {
    const out = new Map<string, Map<string, string>>()
    for (const s of classes.sections) {
      const name = (s.sectionNumber || (s as { sectionName?: string }).sectionName || '').trim()
      if (!s.gradeLevel || !name) continue
      const inGrade = out.get(s.gradeLevel) ?? new Map<string, string>()
      for (const written of [name, (s as { sectionName?: string }).sectionName]) if (written?.trim()) inGrade.set(sectionKey(s.gradeLevel, written.trim()), name)
      out.set(s.gradeLevel, inGrade)
    }
    return out
  }, [classes.sections])

  /** Classes the file wrote that the school doesn't have this year, with the rows that say each. */
  const unknownSections = new Map<string, { grade: string; value: string; written: string; rows: number[] }>()
  if (choices?.admit && !classes.isLoading && !classes.isError) {
    for (const r of dry?.sent ?? []) {
      if (!r.gradeLevel || !r.sectionRaw) continue
      const key = sectionKey(r.gradeLevel, r.sectionRaw)
      if (classNames.get(r.gradeLevel)?.has(key)) continue
      const q = unknownSections.get(key) ?? { grade: r.gradeLevel, value: r.sectionRaw, written: classAsWritten(r.gradeRaw, r.sectionRaw), rows: [] }
      q.rows.push(r.row)
      unknownSections.set(key, q)
    }
  }

  /* A missing class can be added where one course carries the grade and the letters before it are that course's. */
  const setsUpClasses = useAcadFlag('acadSectionsSetup')
  const createsClasses = useResourcePermissions('classrooms').create && setsUpClasses
  const courses = useAllSchoolCourses(schoolId, {}, createsClasses && unknownSections.size > 0)
  const newClass = (grade: string, value: string): { courseId: string; count: number } | null => {
    if (!createsClasses || courses.isLoading || courses.isError) return null
    const at = LETTERS.indexOf(value.toUpperCase())
    if (value.length !== 1 || at < 0) return null
    const carrying = courses.courses.filter((c) => c.isActive !== false && !c.archived && c.gradeLevels?.includes(grade))
    if (carrying.length !== 1) return null
    const { courseId } = carrying[0]
    const here = new Set(classes.sections.filter((s) => s.courseId === courseId).map((s) => (s.sectionNumber ?? '').trim().toUpperCase()))
    return [...LETTERS.slice(0, at)].every((letter) => here.has(letter)) ? { courseId, count: at + 1 } : null
  }

  const listLocale = locale === 'ne' ? 'ne-NP' : 'en-US'
  const sampleIso = dates?.order === 'ask' ? readDate(dates.sample, 'month') : null
  const monthFirst = sampleIso ? new Intl.DateTimeFormat(listLocale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${sampleIso}T00:00:00Z`)) : null

  const out = new Set([
    ...left,
    ...[...unknownGrades].flatMap(([value, rows]) => (choices?.grades[value] === LEAVE ? rows : [])),
    ...[...unknownSections].flatMap(([key, { rows }]) => (choices?.sections[key] === LEAVE ? rows : [])),
  ])
  const filled = checked.filter((r) => !(r.kind === 'skip' && r.notes[0]?.key === 'empty'))
  const ready = filled.filter((r) => (r.kind === 'new' || r.kind === 'update') && !out.has(r.row))
  const confirmed = new Set(choices?.same.filter((s) => s.keep === 'two').map((s) => s.second))
  /** "Two children" answers only the file's own repeat: a child who may be on the school's list is still held. */
  const mayBeDouble = (r: CheckedRow) => r.notes.some((n) => MAY_BE_DOUBLE.has(n.key) && !(n.key === 'sameInFile' && confirmed.has(r.row)))
  const doubles = ready.filter(mayBeDouble)
  const going = addDoubles ? ready : ready.filter((r) => !doubles.includes(r))
  const alreadyHere = filled.filter((r) => r.kind === 'skip').length
  const fixRows = filled.filter((r) => r.kind === 'fix' && !out.has(r.row))

  /** Rows the server reads as the same child as an earlier one, until the office says which to keep. */
  const twice = filled.flatMap((r) => {
    const note = r.notes.find((n) => n.key === 'sameInFile')
    const first = Number(note?.values?.row)
    return note && first && !choices?.same.some((s) => s.second === r.row) ? [{ name: r.name, first, second: r.row, held: r.kind === 'fix' }] : []
  })
  const sameQuestions: CheckQuestionData[] = [
    ...(choices?.same ?? []).map((s) => ({ ...s, held: false, answer: s.keep })),
    ...twice.map((s) => ({ ...s, answer: undefined })),
  ].map(({ name, first, second, held, answer }) => ({
    id: `same:${first}:${second}`,
    title: tr('question.same', { name }),
    detail: tr('question.sameDetail', { first, second }),
    options: [
      { id: 'first', label: tr('question.keepRow', { row: first }) },
      { id: 'second', label: tr('question.keepRow', { row: second }) },
      // A school that holds repeated rows back cannot send both.
      ...(held ? [] : [{ id: 'two', label: tr('question.twoChildren') }]),
    ],
    answer,
  }))
  const answerSame = (id: string, keep: SameChild['keep']) => {
    const [, first, second] = id.split(':').map(Number)
    const name = choices?.same.find((s) => s.second === second)?.name ?? twice.find((s) => s.second === second)?.name ?? ''
    change({ same: [...(choices?.same ?? []).filter((s) => s.second !== second), { name, first, second, keep }] })
  }

  const questions: CheckQuestionData[] = [
    ...[...unknownGrades].map(([value, rows]) => ({
      id: `grade:${value}`,
      title: tr('question.grade', { count: rows.length, n: number(rows.length), value }),
      detail: tr('question.gradeDetail'),
      options: [...grades.map((g) => ({ id: g, label: gradeName(g, t) })), { id: LEAVE, label: tr('question.leaveThem') }],
      answer: choices?.grades[value],
    })),
    ...[...unknownSections].map(([key, { grade, value, written, rows }]) => {
      const named = (name: string) => (/^\d+$/.test(grade) ? `${grade} ${name}` : name)
      const here = [...new Set(classNames.get(grade)?.values())].sort()
      const words = { missing: named(value), grade: gradeName(grade, t), list: new Intl.ListFormat(listLocale).format(here.map(named)) }
      return {
        id: `class:${key}`,
        title: tr('question.class', { count: rows.length, n: number(rows.length), value: written }),
        detail: tr(here.length ? 'question.classDetail' : 'question.classNone', words),
        options: [
          ...here.map((name) => ({ id: name, label: named(name) })),
          newClass(grade, value)
            ? { id: ADD_CLASS, label: tr('question.addClass', { name: named(value.toUpperCase()) }) }
            : { id: NO_CLASS, label: tr('question.noClass') },
          { id: LEAVE, label: tr('question.leaveThem') },
        ],
        answer: choices?.sections[key],
      }
    }),
    ...(dates?.order === 'ask'
      ? [
          {
            id: 'order',
            title: tr('question.order', { count: dates.count, n: number(dates.count), value: dates.sample }),
            detail: monthFirst ? tr('question.orderDetail', { value: dates.sample, date: monthFirst }) : undefined,
            options: [
              { id: 'month', label: tr('question.monthFirst') },
              { id: 'day', label: tr('question.dayFirst') },
            ],
            answer: choices?.order ?? undefined,
          },
        ]
      : []),
    ...sameQuestions,
  ]

  const askingOrder = dates?.order === 'ask' && !choices?.order
  /** A birthday that only waits for the month-or-day answer isn't a fault to name. */
  const faults = (r: CheckedRow): CheckedRow => (askingOrder && !r.dateOfBirth ? { ...r, notes: r.notes.filter((n) => n.key !== 'birthday') } : r)

  /** A row a question will settle isn't fixed by hand. */
  const waitsForAnswer = (r: CheckedRow) =>
    (!!r.gradeRaw && !r.gradeLevel && unknownGrades.has(r.gradeRaw)) ||
    r.notes[0]?.key === 'section' || twice.some((s) => s.second === r.row) || (askingOrder && !r.dateOfBirth && faults(r).notes.length === 0)
  const toFix: RowFix[] = register
    ? []
    : fixRows
        .filter((r) => !waitsForAnswer(r))
        .map((r) => {
          const index = (dry?.sent ?? []).findIndex((s) => s.row === r.row)
          const sent = dry?.sent[index]
          const reason = dry?.result.rows.find((x) => x.row === index + 1)?.reasons[0]
          return {
            rowNumber: r.row,
            label: r.name || tr('blankRow'),
            cells: {
              name: r.name,
              grade: sent ? classAsWritten(sent.gradeRaw, sent.sectionRaw) : '',
              birthDate: sent?.dateRaw ?? '',
              gender: sent?.genderRaw ?? '',
              guardianPhone: sent?.guardianPhone ?? '',
            },
            problem: { columnId: FIELD_OF[reason?.field ?? ''] ?? NOTE_FIELD[r.notes[0]?.key ?? ''] ?? 'name', message: notesText(faults(r)) },
          }
        })
  // As drawn: the gender column only when a row's problem is the gender.
  const columns = [
    { id: 'name', label: tr('grid.name') },
    { id: 'grade', label: tr('grid.class') },
    { id: 'birthDate', label: tr('grid.born') },
    ...(toFix.some((r) => r.problem.columnId === 'gender') ? [{ id: 'gender', label: tr('field.gender') }] : []),
    { id: 'guardianPhone', label: tr('grid.mobile') },
  ]
  const fix = (row: number, column: string, value: string) =>
    change({ fixes: { ...choices?.fixes, [row]: { ...choices?.fixes[row], [column]: value } } })
  const leaveOut = (row: number) => {
    setLeft((l) => [...l, row])
    setSelected(null)
  }

  const downloadLeftOut = (rows: CheckedRow[]) =>
    downloadCsv(rowsToFixCsv(rows.map((r) => ({ ...r, kind: 'fix' as const })), [tr('col.row'), tr('col.student'), tr('col.fix')], (r) => notesText(r) || tr('leftByYou')), 'rows-left-out.csv')

  /* ------------------------------------------------------------------ bring */

  const reset = () => {
    request.current++
    setStep('bring')
    setBook(null)
    setSheet(null)
    setChoices(null)
    setDry(null)
    setLeft([])
    setError(null)
    setCheckError(null)
    setMappingFailed(null)
    setRegister(null)
    setRegisterAdmit(false)
    setPayload([])
    setJobId(null)
    setRegisterJobId(null)
    setUndone(null)
    setUndoFailed(null)
  }

  const open = (s: Sheet) => {
    if (s.cells.length > MAX_ROWS) {
      setError(tr('tooMany', { max: MAX_ROWS }))
      setStep('bring')
      return
    }
    setSheet(s)
    setDry(null)
    setLeft([])
    const template = TEMPLATE_FIELDS.every((f) => s.headers.includes(fieldLabels[f]))
    const saved = mappings.data?.items?.find((x) => x.source === (template ? 'template' : 'other'))
    const matches = saved ? savedMatches(s.headers, saved.columns, fieldLabels) : guessMatches(s.headers, fieldLabels)
    const c: Choices = { matches, admit: false, ...EMPTY_ANSWERS }
    setChoices(c)
    setSavedAt(!!saved)
    if (missingRequired(matches).length === 0 && (template || saved)) void check(s, c)
    else setStep('match')
  }

  const bring = (b: Book) => {
    setError(null)
    setBook(b)
    if (b.sheets.length > 1) setStep('sheet')
    else open(b.sheets[0])
  }

  const onFiles = async (files: File[]) => {
    if (!files[0]) return
    reset()
    const read = await readBook(files[0]).catch((err) => (console.error(err), null))
    if (read) bring(read)
    else setError(tr('unreadable'))
  }

  const onPaste = async () => {
    reset()
    try {
      bring(readPasted(tr('pasted'), await navigator.clipboard.readText()))
    } catch {
      setError(tr('pasteFailed'))
    }
  }

  const onRegister = async (file: File | undefined) => {
    if (!file) return
    reset()
    try {
      const parsed = await parseIemisXlsx(file)
      if (parsed.rowCount > MAX_ROWS) return setError(tr('tooMany', { max: MAX_ROWS }))
      if (parsed.missingRequired.length) return setError(tr('registerMissing', { columns: parsed.missingRequired.join(', ') }))
      const result = await preview.mutateAsync({ students: parsed.rows, schoolId })
      setRegister({ parsed, rows: registerRows(parsed.rows, result, grades) })
      setStep('check')
    } catch (err) {
      setError(err instanceof Error && err.message !== 'empty' ? err.message : tr('unreadable'))
    }
  }

  const downloadTemplate = () =>
    downloadCsv(
      templateCsv(
        TEMPLATE_FIELDS.map((f) => fieldLabels[f]),
        ['Jordan', 'Reed', calendarSystem === 'bikram_sambat' ? '2073-01-02' : '2016-04-14', 'F', grades[0] ?? '1', '', 'Sam Reed', '5550100100', ''],
      ),
      'students-template.csv',
    )

  /* ------------------------------------------------------------------ match */

  const missing = choices ? missingRequired(choices.matches) : []
  const fieldAt = (column: number) => IMPORT_FIELDS.find((f) => choices?.matches[f] === column) ?? null
  const setField = (column: number, field: ImportField | null) => {
    if (!choices) return
    const matches = { ...choices.matches }
    for (const f of IMPORT_FIELDS) if (matches[f] === column) matches[f] = null
    if (field) matches[field] = column
    setChoices({ ...choices, matches })
    setSavedAt(false)
    setPicking(null)
  }
  const samples = (column: number) =>
    (sheet?.cells ?? []).slice(0, 2).map((r) => String(r[column] ?? '')).filter(Boolean).join(', ')

  const checkMatched = () => {
    if (!sheet || !choices) return
    const template = TEMPLATE_FIELDS.every((f) => sheet.headers.includes(fieldLabels[f]))
    const body = mappingColumns(sheet.headers, choices.matches)
    setMappingFailed(null)
    if (Object.keys(body).length) saveMapping.mutate({ source: template ? 'template' : 'other', body: { columns: body } }, { onError: (err) => setMappingFailed(readApiError(err).message) })
    setLeft([])
    void check(sheet, { ...choices, ...EMPTY_ANSWERS })
  }

  /* -------------------------------------------------------------------- add */

  /** Nothing is saved before Add, so the classes answered "Add class" are made now (unless one exists by now), then named on their rows. */
  const placeInAddedClasses = async (rows: ReadRow[], academicYearId: string) => {
    const names = new Map<string, string>()
    const placed: ReadRow[] = []
    for (const r of rows) {
      const key = r.gradeLevel && r.sectionRaw ? sectionKey(r.gradeLevel, r.sectionRaw) : ''
      if (!r.gradeLevel || choices?.sections[key] !== ADD_CLASS) {
        placed.push(r)
        continue
      }
      let name = classNames.get(r.gradeLevel)?.get(key) ?? names.get(key)
      if (!name) {
        const make = newClass(r.gradeLevel, r.sectionRaw)
        if (!make) throw new Error(tr('addClassFailed', { name: classAsWritten(r.gradeLevel, r.sectionRaw.toUpperCase()) }))
        await createSectionsByGrade({ schoolId, academicYearId, gradeLevel: r.gradeLevel, ...make })
        void queryClient.invalidateQueries({ queryKey: sectionKeys.lists() })
        name = r.sectionRaw.toUpperCase()
        names.set(key, name)
      }
      placed.push({ ...r, section: name })
    }
    return placed
  }

  const send = async (rows: ReadRow[], admit: boolean) => {
    setPayload(rows)
    setJobId(null)
    setStep('add')
    setCheckError(null)
    const enroll = admit && year?.yearId ? year.yearId : undefined
    try {
      const placed = enroll ? await placeInAddedClasses(rows, enroll) : rows
      const res = await runImport.mutateAsync({ students: placed.map((r) => importPayload(r, !!enroll)), schoolId, background: true, ...(enroll && { enrollInAcademicYearId: enroll }) })
      if ('jobId' in res) setJobId(res.jobId)
    } catch (err) {
      setCheckError(refusal(err))
      setStep('check')
    }
  }

  /**
   * Every send goes through here. The school may have changed since the check,
   * so the rows are checked again, and nothing is sent while another import
   * runs, while that can't be told, or when a row the office hasn't seen as a
   * possible double now is one.
   */
  const sendChecked = async (all: ReadRow[], going: ReadRow[], accepted: ReadonlySet<number>) => {
    if (sending.current) return
    sending.current = true
    const ticket = request.current
    try {
      setNotSent(null)
      // Two imports running at once each miss what the other is adding.
      const latest = await recent.refetch()
      if (ticket !== request.current) return
      if (latest.isError || !latest.data) return setNotSent('runningUnknown')
      if (latest.data.items.some((j) => (j.status === 'queued' || j.status === 'running') && Date.now() - Date.parse(j.createdAt) < RUNNING_JOB_MS)) return setNotSent('stillRunning')
      const enroll = choices?.admit && year?.yearId ? year.yearId : undefined
      let result: GenericImportResult
      try {
        result = await dryRun.mutateAsync({ students: all.map((r) => importPayload(r, !!enroll)), schoolId, ...(enroll && { enrollInAcademicYearId: enroll }) })
      } catch (err) {
        if (ticket !== request.current) return
        setCheckError(notChecked(err))
        return setStep('check')
      }
      if (ticket !== request.current) return
      const fresh = new Map(serverRows(all, result.rows, (id) => numbers.get(id)).map((r) => [r.row, r]))
      const unseen = going.some((r) => {
        const now = fresh.get(r.row)
        return !accepted.has(r.row) && !!now && mayBeDouble(now)
      })
      if (unseen) {
        setDry({ sent: all, result })
        setAddDoubles(false)
        setStep('check')
        return setNotSent('listChanged')
      }
      await send(going, !!choices?.admit)
    } finally {
      sending.current = false
    }
  }

  /** A retry or a resume: rows the office already chose to add are checked again on their own. */
  const sendAgain = (rows: ReadRow[]) => sendChecked(rows, rows, addDoubles ? new Set(doubles.map((r) => r.row)) : new Set())

  const add = async () => {
    if (register) {
      setStep('add')
      try {
        const ack = await startRegister.mutateAsync({ students: register.parsed.rows, schoolId, enrollInAcademicYearId: registerAdmit ? year?.yearId : undefined })
        setRegisterJobId(ack.jobId)
      } catch (err) {
        setCheckError(refusal(err))
        setStep('check')
      }
      return
    }
    const rows = new Set(going.map((r) => r.row))
    const all = dry?.sent ?? []
    await sendChecked(all, all.filter((r) => rows.has(r.row)), addDoubles ? new Set(doubles.map((r) => r.row)) : new Set())
  }

  const outcome = register ? registerJob.data : job.data
  const ended = !!outcome && ENDED.includes(outcome.status)
  const total = outcome?.totalRows ?? (register ? register.parsed.rowCount : payload.length)
  const done = outcome ? outcome.studentsCreated + outcome.failed + outcome.skipped : 0
  const rowOutcomes: ImportRowResult[] = (!register && job.data?.rowOutcomes) || []
  const failedRows = rowOutcomes.filter((r) => r.outcome === 'fix')

  const addedByGrade = new Map<string, number>()
  for (const r of rowOutcomes) {
    const grade = r.outcome === 'new' ? payload[r.row - 1]?.gradeLevel : null
    if (grade) addedByGrade.set(grade, (addedByGrade.get(grade) ?? 0) + 1)
  }
  const where = grades.filter((g) => addedByGrade.has(g))

  /** Every page of the undo, asked first (nothing removed) and then done. */
  const undoPages = async (dry: boolean) => {
    const all = { remove: 0, keep: 0 }
    let fromRow: number | undefined
    do {
      const page = await undo.mutateAsync({ jobId: jobId as string, dryRun: dry, fromRow })
      all.remove += dry ? page.counts.remove : page.removed
      all.keep += page.counts.keep
      fromRow = page.nextFromRow
    } while (fromRow)
    return all
  }

  const onUndo = async () => {
    setUndoFailed(null)
    try {
      const plan = await undoPages(true)
      const yes = await confirm({
        tier: 2,
        title: tr('undo.title', { count: plan.remove, n: number(plan.remove) }),
        body: plan.keep ? tr('undo.kept', { count: plan.keep, n: number(plan.keep) }) : undefined,
        confirmLabel: tr('undo.confirm', { count: plan.remove, n: number(plan.remove) }),
      })
      if (!yes) return
      const res = await undoPages(false)
      setUndone({ removed: res.remove, kept: res.keep })
    } catch (err) {
      setUndoFailed(readApiError(err).message)
    }
  }

  /* ----------------------------------------------------------------- render */

  const task = step === 'match' || step === 'check'
  const checking = step === 'check' && !register && !checkError && (dryRun.isPending || !dry)
  const toAdd = going.length
  const leftOut = filled.length - alreadyHere - going.length
  const commit =
    step === 'match'
      ? { label: tr('checkRows'), shortLabel: tr('checkShort'), onPress: checkMatched, enabled: missing.length === 0 }
      : step === 'check' && !checking && !checkError && toAdd > 0
        ? { label: tr('addN', { count: toAdd, n: number(toAdd) }), shortLabel: tr('addShort', { n: number(toAdd) }), onPress: () => void add(), enabled: true }
        : undefined
  const note = step === 'match' ? <ImportCommitNote leftOut={0} next /> : step === 'check' && leftOut > 0 && going.length > 0 ? <ImportCommitNote leftOut={leftOut} /> : undefined

  const facts = <ImportFileFacts fileName={register?.parsed.fileName ?? book?.name ?? ''} kept={false} rowCount={register?.parsed.rowCount ?? sheet?.cells.length ?? 0} />
  const chosenRow = toFix.find((r) => r.rowNumber === selected)

  const body = () => {
    if (step === 'bring') {
      return (
        <>
          {error && <ImportNotice tone="warning">{error}</ImportNotice>}
          <BringDropZone title={tr('bring.title')} description={tr('bring.body')} accept=".xlsx,.xls,.csv" onFiles={(f) => void onFiles(f)} onPaste={() => void onPaste()} />
          <ImportTemplateNote className="-mt-1" lead={tr('bring.template')} link={{ label: tr('downloadTemplate'), onSelect: downloadTemplate }} rest={tr('bring.templateRest')} />
          {offersRegister && (
            <>
              <BringSourceList
                sources={[
                  {
                    id: 'register',
                    icon: Landmark,
                    title: tr('source.register'),
                    description: tr(profile?.emisSchoolCode ? 'source.registerBody' : 'source.registerNeedsCode'),
                    onSelect: () => (profile?.emisSchoolCode ? registerInput.current?.click() : void 0),
                  },
                ]}
              />
              <input ref={registerInput} type="file" hidden accept=".csv,.xlsx,.xls" aria-label={tr('source.register')} data-testid="import-register" onChange={(e) => void onRegister(e.target.files?.[0])} />
            </>
          )}
          <RecentImports jobs={recent.data?.items} failed={recent.isError} onRetry={() => void recent.refetch()} />
        </>
      )
    }
    if (step === 'sheet' && book) {
      return (
        <>
          <ImportFileFacts fileName={book.name} kept={false} tabCount={book.sheets.length} />
          <BringSheetPicker
            question={tr('tabQuestion')}
            tabs={book.sheets.map((s) => ({ id: s.tab, name: s.tab, rowCount: s.cells.length, sample: s.headers.filter(Boolean).slice(0, 4).join(', ') }))}
            onPick={(id) => {
              const s = book.sheets.find((x) => x.tab === id)
              if (s) open(s)
            }}
          />
        </>
      )
    }
    if (step === 'match' && sheet) {
      return (
        <>
          {facts}
          {savedAt && <ImportNotice tone="neutral">{tr('fromSaved')}</ImportNotice>}
          {missing.length > 0 && <ImportNotice tone="warning">{tr('stillNeeded', { fields: missing.map((f) => fieldLabels[f]).join(', ') })}</ImportNotice>}
          <MatchColumns
            columns={sheet.headers.map((h, i) => {
              const field = fieldAt(i)
              return { sourceColumn: h || tr('unnamed', { n: i + 1 }), samples: samples(i), field: field ? fieldLabels[field] : null, onChange: () => setPicking(i) }
            })}
          />
        </>
      )
    }
    if (step === 'check') {
      return (
        <>
          {facts}
          {mappingFailed && <ImportNotice tone="warning">{tr('mappingNotSaved', { message: mappingFailed })}</ImportNotice>}
          {checkError ? (
            <ImportNotice tone="warning" action={sheet && choices ? { label: tr('checkAgain'), onSelect: () => void check(sheet, choices) } : undefined}>
              {checkError}
            </ImportNotice>
          ) : checking ? (
            <LoadingState label={tr('checking', { count: sheet?.cells.length ?? 0 })} size="page">
              <SkeletonRows rows={4} value={!phone} />
            </LoadingState>
          ) : (
            <>
              {register || questions.length + toFix.length > 0 ? (
                <CheckCounts ready={going.length} total={filled.length} questions={questions.filter((q) => !q.answer).length} rowsToFix={register ? fixRows.length : toFix.length} alreadyHere={alreadyHere} />
              ) : going.length === filled.length && going.length > 0 ? (
                <CheckClear title={tr('clear.title', { count: going.length, n: number(going.length) })} detail={tr('clear.detail')} />
              ) : (
                <CheckCounts ready={going.length} total={filled.length} questions={0} rowsToFix={0} alreadyHere={alreadyHere} />
              )}
              {year && !register && (
                <div className="rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3.5">
                  <Checkbox
                    checked={!!choices?.admit}
                    onChange={(e) => change({ admit: e.target.checked })}
                    label={tr('admit', { count: going.length, n: number(going.length), year: yearName })}
                    description={tr(dry?.sent.some((r) => r.sectionRaw) ? 'admitWithClassHelp' : 'admitHelp')}
                  />
                </div>
              )}
              {year && register && <Checkbox checked={registerAdmit} onChange={(e) => setRegisterAdmit(e.target.checked)} label={tr('admit', { count: going.length, n: number(going.length), year: yearName })} />}
              <CheckQuestions
                questions={questions}
                onAnswer={(q, o) =>
                  q.startsWith('same:')
                    ? answerSame(q, o as SameChild['keep'])
                    : q === 'order'
                    ? change({ order: o as DayMonth })
                    : q.startsWith('class:')
                      ? change({ sections: { ...choices?.sections, [q.slice('class:'.length)]: o } })
                      : change({ grades: { ...choices?.grades, [q.slice('grade:'.length)]: o } })
                }
              />
              <RowFixes
                rows={toFix}
                columns={columns}
                layout={desktop ? 'sheet' : phone ? 'list' : 'split'}
                selectedRow={selected}
                onSelectRow={setSelected}
                onFix={fix}
                onLeaveOut={leaveOut}
                onLeaveAllOut={() => setLeft((l) => [...l, ...toFix.map((r) => r.rowNumber)])}
              />
              {notSent && <ImportNotice tone="warning">{tr(notSent)}</ImportNotice>}
              {/* The server matches a register file by register ID only. */}
              {register && <ImportNotice tone="warning">{tr('registerNotChecked')}</ImportNotice>}
              {doubles.length > 0 && (
                <ImportNotice tone="warning" action={{ label: tr(addDoubles ? 'doubles.leave' : 'doubles.add', { count: doubles.length }), onSelect: () => setAddDoubles((v) => !v) }}>
                  {tr(addDoubles ? 'doubles.adding' : 'doubles.held', { count: doubles.length, n: number(doubles.length) })}
                  <ul className="m-0 mt-1 list-none p-0">
                    {doubles.map((r) => (
                      <li key={r.row}>{tr('rowError', { row: r.row, message: `${r.name} · ${notesText(r)}` })}</li>
                    ))}
                  </ul>
                </ImportNotice>
              )}
              {register && fixRows.length > 0 && (
                <ImportNotice tone="warning" action={{ label: tr('downloadFixes', { count: fixRows.length }), onSelect: () => downloadLeftOut(fixRows) }}>
                  <ul className="m-0 list-none p-0">
                    {fixRows.slice(0, 10).map((r) => (
                      <li key={r.row}>{tr('rowError', { row: r.row, message: notesText(r) })}</li>
                    ))}
                  </ul>
                </ImportNotice>
              )}
            </>
          )}
        </>
      )
    }
    if (undone) {
      return (
        <AddResult
          kind="undone"
          title={tr('undo.done', { count: undone.removed, n: number(undone.removed) })}
          body={undone.kept ? tr('undo.kept', { count: undone.kept, n: number(undone.kept) }) : ''}
          actions={[{ label: tr('another'), onSelect: reset }]}
        />
      )
    }
    if (!ended || outcome?.status === 'failed') {
      const stopped = outcome?.status === 'failed'
      return (
        <>
          {(register ? registerJob.isError : job.isError) && <ImportNotice tone="warning">{tr('jobUnreadable')}</ImportNotice>}
          {notSent && <ImportNotice tone="warning">{tr(notSent)}</ImportNotice>}
          <AddProgress
            title={stopped ? tr('stopped', { done: number(outcome.studentsCreated), total: number(total) }) : tr('adding', { count: total, n: number(total) })}
            done={done}
            total={total}
            stopped={stopped}
            note={
              stopped
                ? tr('jobFailed', { error: outcome.error ?? '' })
                : // Only a long one is worth telling to walk away from.
                  tr(total > GENERIC_IMPORT_SYNC_MAX_ROWS ? 'leaveNote' : 'progressNote', { done: number(done), total: number(total) })
            }
            resume={stopped && !register ? { label: tr('checkAgain'), onSelect: () => void sendAgain(payload) } : undefined}
          />
        </>
      )
    }
    const added = outcome.studentsCreated
    const failed = outcome.failed
    const skipped = alreadyHere + outcome.skipped
    const enrolled = outcome.studentsEnrolled
    const notAdded = filled.filter((r) => !going.some((g) => g.row === r.row) && r.kind !== 'skip')
    return (
      <>
        {notSent && <ImportNotice tone="warning">{tr(notSent)}</ImportNotice>}
        {undoFailed && <ImportNotice tone="warning">{tr('undo.failed', { message: undoFailed })}</ImportNotice>}
        <AddResult
          title={failed ? tr('partial', { added: number(added), failed: number(failed) }) : tr('added', { count: added, n: number(added) })}
          body={[
            enrolled > 0 && tr('enrolled', { count: enrolled, year: yearName }),
            skipped > 0 && tr('leftAlone', { count: skipped }),
            failed > 0 && tr('failed', { count: failed }),
            notAdded.length > 0 && tr('leftOutRows', { count: notAdded.length, n: number(notAdded.length) }),
          ]
            .filter(Boolean)
            .join(' · ')}
          actions={[
            ...(failedRows.length ? [{ label: tr('tryThose', { count: failedRows.length, n: number(failedRows.length) }), onSelect: () => void sendAgain(failedRows.map((r) => payload[r.row - 1])) }] : []),
            { label: tr('viewStudents'), onSelect: () => void navigate({ to: '/students' }) },
            ...(notAdded.length ? [{ label: tr('downloadLeftOut'), onSelect: () => downloadLeftOut(notAdded) }] : []),
            { label: tr('reviewSiblings'), onSelect: () => void navigate({ to: '/students', search: { tab: 'families' } as never }) },
            { label: tr('another'), onSelect: reset },
          ]}
          canUndo={!register && !!jobId && added > 0}
          onUndo={() => void onUndo()}
        />
      </>
    )
  }

  const finished = step === 'add' && ended && !undone && outcome?.status === 'succeeded'
  return (
    <ImportNumberFormat format={number}>
      <TaskPage variant="bring-in" className={task ? undefined : 'pt-0'}>
        {task ? <TaskFrameOn title={title} /> : <PlainFrameOn back={t('school.students.title')} />}
        {desktop || !task ? (
          <PageHead
            title={title}
            className="mt-0"
            actions={desktop && commit ? <TaskAction filled icon={step === 'check' ? Upload : undefined} label={commit.label} onPress={commit.onPress} enabled={commit.enabled} /> : undefined}
          />
        ) : null}
        <ImportStepFrame
          current={finished ? null : step === 'sheet' ? 'bring' : step}
          aside={
            finished && !phone && where.length ? (
              <AddOutcome
                title={tr('where')}
                groups={where.map((g) => ({ id: g, label: gradeName(g, t), sections: [{ id: g, count: addedByGrade.get(g), note: tr('addedWord') }] }))}
              />
            ) : undefined
          }
          footer={desktop ? note : undefined}
        >
          {body()}
        </ImportStepFrame>
        {task && !desktop ? <TaskCommit outcome={phone ? undefined : note} wayOut={{ label: tr('cancel'), onPress: reset }} commit={commit} /> : null}
        <Drawer
          open={picking !== null}
          onClose={() => setPicking(null)}
          title={picking === null ? '' : tr('columnFor', { field: sheet?.headers[picking] || tr('unnamed', { n: picking + 1 }) })}
          size="sm"
          presentation="auto"
          sheetHeight="auto"
        >
          {picking !== null && (
            <div role="radiogroup" className="flex flex-col">
              {[null, ...IMPORT_FIELDS].map((f) => (
                <button
                  key={f ?? 'none'}
                  type="button"
                  role="radio"
                  aria-checked={fieldAt(picking) === f}
                  onClick={() => setField(picking, f)}
                  className="min-h-11 rounded-[var(--radius-md)] px-3 text-left text-[rgb(var(--text-primary))] aria-checked:bg-[rgb(var(--tint-soft))] aria-checked:font-semibold aria-checked:text-[rgb(var(--tint-ink))]"
                >
                  {f ? fieldLabels[f] : tr('notInFile')}
                </button>
              ))}
            </div>
          )}
        </Drawer>
        <Drawer
          open={phone && !!chosenRow}
          onClose={() => setSelected(null)}
          title={chosenRow?.label ?? ''}
          description={chosenRow ? tr('rowAsSent', { row: chosenRow.rowNumber }) : undefined}
          size="sm"
          presentation="auto"
          sheetHeight="auto"
        >
          {chosenRow && <RowFixDetail bare row={chosenRow} columns={columns} onFix={fix} onLeaveOut={leaveOut} />}
        </Drawer>
        {confirmSheet}
      </TaskPage>
    </ImportNumberFormat>
  )
}

/** The order only when the file settles it; a file that reads both ways waits for the answer. */
function autoOrder(sheet: Sheet, matches: Matches): DayMonth | undefined {
  if (matches.dateOfBirth === null) return undefined
  const { order } = dayMonthOrder(sheet.cells.map((r) => r[matches.dateOfBirth as number]))
  return order === 'month' || order === 'day' ? order : undefined
}
