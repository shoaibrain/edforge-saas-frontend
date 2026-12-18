/**
 * Import students (AC-06): the rules behind Bring, Match, Check and Add, pure
 * so the page and the tests share one implementation.
 *
 * - Match: each column of the file to one of our fields, from a saved mapping
 *   (the same columns as last time) or by the column's name.
 * - Read: every row through the matches, with Devanagari digits read as 0-9,
 *   birthdays in BS (years from 2040) or AD, Excel dates, and a class cell
 *   like "7C" read as grade 7, section C against the year's real classes.
 * - Check: the server's dry run, grouped on the device into questions asked
 *   once ("23 rows say "7C". Which class is that?"), and the one-off rows left
 *   to fix.
 * - Add: where the students went, grade by grade, and the rows left out.
 */
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { csvCell } from '@edforge/ui/csv'
import type { ImportMapping, ImportRowReason, ImportRowResult, ImportUndoRow, SaveImportMappingBody } from '../../types/wave1'

export type ImportField =
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'dateOfBirth'
  | 'gender'
  | 'gradeLevel'
  | 'section'
  | 'guardianName'
  | 'guardianPhone'
  | 'guardianEmail'
  | 'guardianRelationship'

export const IMPORT_FIELDS: readonly ImportField[] = [
  'fullName',
  'firstName',
  'lastName',
  'dateOfBirth',
  'gender',
  'gradeLevel',
  'section',
  'guardianName',
  'guardianPhone',
  'guardianEmail',
  'guardianRelationship',
]

/** The template's columns, in order. */
export const TEMPLATE_FIELDS: readonly ImportField[] = ['fullName', 'dateOfBirth', 'gender', 'gradeLevel', 'guardianName', 'guardianPhone']

const SYNONYMS: Record<ImportField, readonly string[]> = {
  fullName: ['name', 'full name', 'fullname', 'student name', 'student', 'नाम', 'विद्यार्थीको नाम'],
  firstName: ['first name', 'firstname', 'given name', 'first'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'thar', 'थर'],
  dateOfBirth: ['date of birth', 'dob', 'birthday', 'birth date', 'birthdate', 'born', 'जन्म मिति'],
  gender: ['gender', 'sex', 'boy or girl', 'लिङ्ग'],
  gradeLevel: ['class', 'grade', 'current class', 'currentclass', 'grade level', 'level', 'class and section', 'कक्षा'],
  section: ['section', 'sec', 'शाखा'],
  guardianName: ['guardian name', 'guardian', 'parent name', 'parent', "guardian's name", 'father name', 'अभिभावक'],
  guardianPhone: ["guardian's mobile", 'guardian mobile', 'guardian phone', 'guardian contact number', 'parent mobile', 'parent phone', 'mobile', 'phone', 'contact number', 'contact', 'मोबाइल'],
  guardianEmail: ['guardian email', 'parent email', 'email', 'e-mail'],
  guardianRelationship: ['relationship', 'relation', 'guardian relationship', 'नाता'],
}

export type Matches = Record<ImportField, number | null>

const none = (): Matches => Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null])) as Matches

function norm(s: string): string {
  return latinDigits(s).trim().toLowerCase().replace(/[_\s]+/g, ' ')
}

/** Devanagari digits (०-९) read as 0-9. */
export function latinDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
}

/** Our field for each file column, by its heading; each column is used once. */
export function guessMatches(headers: readonly string[], fieldLabels: Partial<Record<ImportField, string>> = {}): Matches {
  const out = none()
  const used = new Set<number>()
  const heads = headers.map(norm)
  for (const f of IMPORT_FIELDS) {
    const names = [fieldLabels[f] ? norm(fieldLabels[f] as string) : null, ...SYNONYMS[f]].filter((n): n is string => !!n)
    const i = heads.findIndex((h, idx) => !used.has(idx) && h !== '' && names.includes(h))
    if (i >= 0) {
      out[f] = i
      used.add(i)
    }
  }
  return out
}

/** A saved mapping whose columns are all in this file: the same columns as last time. */
export function sameColumns(headers: readonly string[], mappings: readonly ImportMapping[]): ImportMapping | null {
  const heads = new Set(headers.map(norm))
  const fits = mappings.filter((m) => {
    const cols = Object.values(m.columns).filter((c): c is string => !!c)
    return cols.length > 0 && cols.every((c) => heads.has(norm(c)))
  })
  return fits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
}

/** The saved mapping first, then the guess for every field still open. */
export function savedMatches(headers: readonly string[], saved: ImportMapping['columns'], fieldLabels: Partial<Record<ImportField, string>> = {}): Matches {
  const heads = headers.map(norm)
  const out = none()
  const used = new Set<number>()
  for (const f of IMPORT_FIELDS) {
    const name = saved[f]
    const i = name ? heads.findIndex((h, idx) => !used.has(idx) && h === norm(name)) : -1
    if (i >= 0) {
      out[f] = i
      used.add(i)
    }
  }
  const guess = guessMatches(
    headers.map((h, i) => (used.has(i) ? '' : h)),
    fieldLabels,
  )
  for (const f of IMPORT_FIELDS) if (out[f] === null && guess[f] !== null) out[f] = guess[f]
  return out
}

/** Matches as a saved mapping: the heading each matched field reads from (unnamed columns can't be saved). */
export function mappingColumns(headers: readonly string[], m: Matches): SaveImportMappingBody['columns'] {
  const out: SaveImportMappingBody['columns'] = {}
  for (const f of IMPORT_FIELDS) {
    const header = m[f] === null ? '' : (headers[m[f] as number] ?? '').trim()
    if (header) out[f] = header
  }
  return out
}

/** The saved-mapping source for these columns: a slug of the headings, so the same columns find it again. */
export function mappingSource(headers: readonly string[]): string {
  let h = 0x811c9dc5
  for (const c of headers.map(norm).join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return `cols-${h.toString(16).padStart(8, '0')}`
}

/** Which field a column fills now; setting one takes it from the field that had it. */
export function fieldOfColumn(m: Matches, column: number): ImportField | null {
  return IMPORT_FIELDS.find((f) => m[f] === column) ?? null
}

export function setColumnField(m: Matches, column: number, field: ImportField | null): Matches {
  const out = { ...m }
  for (const f of IMPORT_FIELDS) if (out[f] === column) out[f] = null
  if (field) out[field] = column
  return out
}

export type RequiredField = 'name' | 'dateOfBirth' | 'gender' | 'gradeLevel'

/** A name (full, or first and last), a birthday, boy or girl, and a class. */
export function missingRequired(m: Matches): RequiredField[] {
  const out: RequiredField[] = []
  if (m.fullName === null && (m.firstName === null || m.lastName === null)) out.push('name')
  for (const f of ['dateOfBirth', 'gender', 'gradeLevel'] as const) if (m[f] === null) out.push(f)
  return out
}

const STAFF_WORDS = ['role', 'designation', 'post', 'hire date', 'date of joining', 'joining date', 'joined', 'pan', 'pan no', 'pan number', 'salary', 'department', 'qualification', 'employee id', 'staff id']

/** A staff list brought here by mistake: staff columns and no birthdays. The staff columns as written, or null. */
export function staffColumns(headers: readonly string[], m: Matches): string[] | null {
  if (m.dateOfBirth !== null) return null
  const hits = headers.filter((h) => STAFF_WORDS.includes(norm(h)))
  return hits.length >= 2 ? hits : null
}

// ---------------------------------------------------------------------------
// Reading rows

export interface SheetData {
  headers: string[]
  /** Data rows, header excluded, as the file holds them. */
  cells: unknown[][]
}

/** A data row of the file: its row number as the spreadsheet shows it (header is row 1) and the matched cells as text. */
export interface FileRow {
  row: number
  values: Record<ImportField, string>
  /** An Excel date serial in the birthday column. */
  dateSerial: number | null
}

function text(v: unknown): string {
  return v === null || v === undefined ? '' : latinDigits(String(v)).trim().replace(/\s+/g, ' ')
}

/** The data rows read through the matches; rows with nothing in them are dropped (the server would skip them). */
export function fileRows(sheet: SheetData, m: Matches): FileRow[] {
  const out: FileRow[] = []
  sheet.cells.forEach((cells, i) => {
    if (cells.every((c) => text(c) === '')) return
    const values = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, m[f] === null ? '' : text(cells[m[f] as number])])) as Record<ImportField, string>
    const raw = m.dateOfBirth === null ? undefined : cells[m.dateOfBirth]
    out.push({ row: i + 2, values, dateSerial: typeof raw === 'number' ? raw : null })
  })
  return out
}

/** The fields Rows to fix can type over. */
export type FixColumn = 'name' | 'gradeLevel' | 'dateOfBirth' | 'gender' | 'guardianPhone'

export type Edits = Readonly<Record<number, Partial<Record<FixColumn, string>>>>

/** A row with its typed fixes. A name typed over replaces the first and last name with one full name. */
function editedValues(r: FileRow, edits: Edits): { values: Record<ImportField, string>; dateSerial: number | null } {
  const e = edits[r.row]
  if (!e) return { values: r.values, dateSerial: r.dateSerial }
  const values = { ...r.values }
  if (e.name !== undefined) Object.assign(values, { fullName: text(e.name), firstName: '', lastName: '' })
  if (e.gradeLevel !== undefined) Object.assign(values, { gradeLevel: text(e.gradeLevel), section: '' })
  if (e.dateOfBirth !== undefined) values.dateOfBirth = text(e.dateOfBirth)
  if (e.gender !== undefined) values.gender = text(e.gender)
  if (e.guardianPhone !== undefined) values.guardianPhone = text(e.guardianPhone)
  return { values, dateSerial: e.dateOfBirth !== undefined ? null : r.dateSerial }
}

function nameOf(values: Record<ImportField, string>): { first: string; last: string; full: string } {
  if (values.firstName || values.lastName) {
    const full = `${values.firstName} ${values.lastName}`.trim()
    return { first: values.firstName, last: values.lastName, full }
  }
  const parts = values.fullName.split(' ').filter(Boolean)
  if (parts.length < 2) return { first: values.fullName, last: '', full: values.fullName }
  return { first: parts.slice(0, -1).join(' '), last: parts[parts.length - 1], full: values.fullName }
}

export type Gender = 'male' | 'female' | 'other'

const GENDER_WORDS: Record<Gender, readonly string[]> = {
  male: ['m', 'male', 'boy', 'b', 'छात्र', 'पुरुष', 'केटा'],
  female: ['f', 'female', 'girl', 'g', 'छात्रा', 'महिला', 'केटी'],
  other: ['o', 'other', 'अन्य'],
}

export function readGender(v: string): Gender | null {
  const g = v.trim().toLowerCase()
  return (Object.keys(GENDER_WORDS) as Gender[]).find((k) => GENDER_WORDS[k].includes(g)) ?? null
}

type DateProblem = { key: 'format' } | { key: 'month'; month: number } | { key: 'day'; day: number; days: number } | { key: 'year'; year: number } | { key: 'future' }

export interface DateRead {
  iso: string | null
  /** The cell reads as a BS date (a year from 2040). */
  bs: boolean
  problem: DateProblem | null
}

const pad = (n: number) => String(n).padStart(2, '0')

function excelDate(n: number): string | null {
  if (!(n > 1000 && n < 80000)) return null
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

const BS_FROM = 2040
const BS_MIN = 2000
const BS_MAX = 2090

/**
 * A birthday: an Excel date, or YYYY/MM/DD (also - or .). Years from 2040 are
 * BS unless the school answered AD; BS is checked against the real month lengths.
 */
export function readDate(value: string, serial: number | null, calendar: 'bs' | 'ad', today: string): DateRead {
  if (serial !== null) {
    const iso = excelDate(serial)
    return { iso, bs: false, problem: iso ? null : { key: 'format' } }
  }
  const m = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})$/.exec(value)
  if (!m) return { iso: null, bs: false, problem: { key: 'format' } }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const bs = y >= BS_FROM
  const fail = (problem: DateProblem): DateRead => ({ iso: null, bs, problem })
  if (mo < 1 || mo > 12) return fail({ key: 'month', month: mo })
  let iso: string
  if (bs && calendar === 'bs') {
    if (y > BS_MAX || y < BS_MIN) return fail({ key: 'year', year: y })
    const days = getBsMonthDays(y, mo)
    if (d < 1 || d > days) return fail({ key: 'day', day: d, days })
    iso = bsToGregorian(y, mo, d)
  } else {
    const days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
    if (d < 1 || d > days) return fail({ key: 'day', day: d, days })
    iso = `${y}-${pad(mo)}-${pad(d)}`
  }
  if (iso > today) return fail({ key: 'future' })
  return { iso, bs, problem: null }
}

/** One of the year's classes: its grade, the section name the server places by, and its letter. */
export interface ImportClass {
  sectionId: string
  grade: string
  sectionName: string
  /** "A"; '' for a grade's only section. */
  letter: string
}

const compact = (s: string) => s.toLowerCase().replace(/[\s\-./]+/g, '')

/** One of the school's grade codes, reading "Class 9", "Grade 9", "G9" and "कक्षा ९" as 9. */
export function readGrade(v: string, grades: readonly string[]): string | null {
  const raw = latinDigits(v).trim()
  const bare = raw.replace(/^(class|grade|g|कक्षा)\s*[-.:]?\s*/i, '').trim()
  for (const c of [raw, bare]) {
    const hit = grades.find((g) => compact(g) === compact(c))
    if (hit) return hit
  }
  if (/^\d+$/.test(bare)) return grades.find((g) => g === String(Number(bare))) ?? null
  return null
}

export interface ClassRead {
  grade: string | null
  /** The section to place in: a class's own section name, or the letter as written when no class of the grade has it. */
  section: string | null
}

/**
 * A class cell: "7 A", "7C", "Grade 9", "LKG", or a grade with the section in its own column.
 * A grade with one class this year is placed in it; without a year nothing is placed.
 */
export function readClass(value: string, sectionValue: string, grades: readonly string[], classes: readonly ImportClass[]): ClassRead {
  const v = value.trim()
  if (!v) return { grade: null, section: null }
  let grade = readGrade(v, grades)
  let letter = sectionValue.trim().toUpperCase()
  if (!grade) {
    const m = /^(.*?)[\s\-./]*([A-Za-z])$/.exec(v)
    const g = m ? readGrade(m[1], grades) : null
    if (!g || !m) return { grade: null, section: null }
    grade = g
    letter = letter || m[2].toUpperCase()
  }
  if (!classes.length) return { grade, section: null }
  const inGrade = classes.filter((c) => c.grade === grade)
  if (letter) return { grade, section: inGrade.find((c) => c.letter.toUpperCase() === letter)?.sectionName ?? letter }
  return { grade, section: inGrade.length === 1 ? inGrade[0].sectionName : null }
}

// ---------------------------------------------------------------------------
// The rows sent, with the answers and fixes applied

export type Answers = Readonly<Record<string, string>>

export interface ReadContext {
  grades: readonly string[]
  classes: readonly ImportClass[]
  today: string
}

/** A row as sent to the server, and what was read from it. */
export interface SentRow {
  row: number
  name: string
  classRaw: string
  grade: string | null
  section: string | null
  dateRaw: string
  date: DateRead
  genderRaw: string
  guardianPhone: string
  body: Record<string, string>
}

export const DATES_QUESTION = 'dates'
export const LEAVE = 'leave'

export const classQuestionId = (raw: string) => `class:${compact(raw)}`
export const genderQuestionId = (raw: string) => `gender:${raw.trim().toLowerCase()}`
export const dupQuestionId = (a: number, b: number) => `dup:${a}-${b}`

/** The rows to send: left-out rows and the rows a question leaves out dropped, answers and fixes applied. */
export function sentRows(rows: readonly FileRow[], ctx: ReadContext, plan: { answers: Answers; edits: Edits; leftOut: ReadonlySet<number> }): SentRow[] {
  const calendar = plan.answers[DATES_QUESTION] === 'ad' ? 'ad' : 'bs'
  const dropped = new Set(plan.leftOut)
  for (const [id, answer] of Object.entries(plan.answers)) {
    const dup = /^dup:(\d+)-(\d+)$/.exec(id)
    if (dup && answer === 'first') dropped.add(Number(dup[2]))
    if (dup && answer === 'second') dropped.add(Number(dup[1]))
  }
  const out: SentRow[] = []
  for (const r of rows) {
    if (dropped.has(r.row)) continue
    const { values, dateSerial } = editedValues(r, plan.edits)
    const classAnswer = values.gradeLevel ? plan.answers[classQuestionId(values.gradeLevel)] : undefined
    const genderAnswer = values.gender ? plan.answers[genderQuestionId(values.gender)] : undefined
    if (classAnswer === LEAVE || genderAnswer === LEAVE) continue
    const chosen = classAnswer ? ctx.classes.find((c) => c.sectionId === classAnswer) : undefined
    const cls = chosen ? { grade: chosen.grade, section: chosen.sectionName } : readClass(values.gradeLevel, values.section, ctx.grades, ctx.classes)
    const date = readDate(values.dateOfBirth, dateSerial, calendar, ctx.today)
    const name = nameOf(values)
    const gender = (genderAnswer as Gender | undefined) ?? readGender(values.gender)
    const body: Record<string, string> = {
      firstName: name.first,
      lastName: name.last,
      birthDate: date.iso ?? '',
      gender: gender ?? values.gender,
      gradeLevel: cls.grade ?? '',
    }
    if (cls.section) body.section = cls.section
    if (values.guardianName) body.guardianName = values.guardianName
    if (values.guardianPhone) body.guardianPhone = values.guardianPhone
    if (values.guardianEmail) body.guardianEmail = values.guardianEmail
    if (values.guardianRelationship) body.guardianRelationship = values.guardianRelationship
    out.push({
      row: r.row,
      name: name.full,
      classRaw: values.gradeLevel,
      grade: cls.grade,
      section: cls.section,
      dateRaw: values.dateOfBirth,
      date,
      genderRaw: values.gender,
      guardianPhone: values.guardianPhone,
      body,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Check: questions answered once, then the one-off rows

/** The server's outcome for each sent row, by the row's number in the file. */
export function outcomesByRow(sent: readonly SentRow[], results: readonly ImportRowResult[]): Map<number, ImportRowResult> {
  const out = new Map<number, ImportRowResult>()
  for (const r of results) {
    const s = sent[r.row - 1]
    if (s) out.set(s.row, r)
  }
  return out
}

const has = (r: ImportRowResult | undefined, ...codes: ImportRowReason['code'][]) => !!r?.reasons.some((x) => codes.includes(x.code))

export type Question =
  | { id: string; kind: 'class'; raw: string; rows: number[]; grade: string | null }
  | { id: string; kind: 'gender'; raw: string; rows: number[] }
  | { id: string; kind: 'dates'; rows: number[]; example: { raw: string; iso: string } | null; invalid: number }
  | { id: string; kind: 'dup'; rows: [number, number]; name: string; sameClass: string | null; samePhone: boolean; bothKept: boolean }

/**
 * The questions the dry run raises, grouped by field and value: a class the
 * school doesn't have, a gender word it can't read, birthdays that read as BS,
 * and the same child twice in the file.
 */
export function questionsOf(sent: readonly SentRow[], byRow: ReadonlyMap<number, ImportRowResult>): Question[] {
  const out: Question[] = []
  const classes = new Map<string, Extract<Question, { kind: 'class' }>>()
  const genders = new Map<string, Extract<Question, { kind: 'gender' }>>()
  for (const s of sent) {
    const r = byRow.get(s.row)
    if (s.classRaw && has(r, 'grade_required', 'section_not_found')) {
      const id = classQuestionId(s.classRaw)
      const q = classes.get(id) ?? { id, kind: 'class' as const, raw: s.classRaw, rows: [], grade: s.grade }
      q.rows.push(s.row)
      classes.set(id, q)
    }
    if (s.genderRaw && has(r, 'gender_unknown')) {
      const id = genderQuestionId(s.genderRaw)
      const q = genders.get(id) ?? { id, kind: 'gender' as const, raw: s.genderRaw, rows: [] }
      q.rows.push(s.row)
      genders.set(id, q)
    }
  }
  out.push(...classes.values(), ...genders.values())
  const bs = sent.filter((s) => s.date.bs)
  if (bs.length) {
    const ok = bs.find((s) => s.date.iso)
    out.push({
      id: DATES_QUESTION,
      kind: 'dates',
      rows: bs.map((s) => s.row),
      example: ok?.date.iso ? { raw: ok.dateRaw, iso: ok.date.iso } : null,
      invalid: bs.filter((s) => s.date.problem && s.date.problem.key !== 'future').length,
    })
  }
  for (const s of sent) {
    const r = byRow.get(s.row)
    const reason = r?.reasons.find((x) => x.code === 'repeated_in_file')
    const other = reason?.otherRow ? sent[reason.otherRow - 1] : undefined
    if (!other) continue
    out.push({
      id: dupQuestionId(other.row, s.row),
      kind: 'dup',
      rows: [other.row, s.row],
      name: s.name,
      sameClass: other.grade && other.grade === s.grade ? s.grade : null,
      samePhone: !!s.guardianPhone && s.guardianPhone === other.guardianPhone,
      bothKept: r?.outcome !== 'fix',
    })
  }
  return out
}

/** A question's rows are covered by it: they wait on the answer, not on a typed fix. */
function covered(s: SentRow, r: ImportRowResult): boolean {
  if (s.classRaw && has(r, 'grade_required', 'section_not_found')) return true
  if (s.genderRaw && has(r, 'gender_unknown')) return true
  return has(r, 'repeated_in_file')
}

export interface FixProblem {
  column: FixColumn
  /** A key under `school.students.import.why`, or `server` for the server's own words in `values.message`. */
  key: string
  values?: Record<string, string | number>
}

/** Why a row can't be added, in the school's words, and the cell to type over. */
export function fixProblem(s: SentRow, r: ImportRowResult): FixProblem {
  const reason = r.reasons.find((x) => x.code !== 'possible_duplicate' && x.code !== 'repeated_in_file') ?? r.reasons[0]
  const server = (column: FixColumn): FixProblem => ({ column, key: 'server', values: { message: reason?.message ?? '' } })
  switch (reason?.code) {
    case 'first_name_required':
      return { column: 'name', key: 'firstName' }
    case 'last_name_required':
      return { column: 'name', key: 'lastName' }
    case 'birth_date_invalid': {
      const p = s.date.problem
      if (!s.dateRaw) return { column: 'dateOfBirth', key: 'noBirthday' }
      if (p?.key === 'month') return { column: 'dateOfBirth', key: 'month', values: { month: p.month } }
      if (p?.key === 'day') return { column: 'dateOfBirth', key: 'day', values: { days: p.days } }
      if (p?.key === 'future') return { column: 'dateOfBirth', key: 'future' }
      if (p?.key === 'year') return { column: 'dateOfBirth', key: 'year' }
      return { column: 'dateOfBirth', key: 'notADate' }
    }
    case 'gender_unknown':
      return { column: 'gender', key: 'noGender' }
    case 'grade_required':
      return { column: 'gradeLevel', key: 'noClass' }
    case 'section_not_found':
    case 'section_needs_year':
    case 'returning_needs_year':
      return server('gradeLevel')
    default:
      return server('name')
  }
}

export interface RowToFix {
  row: number
  problem: FixProblem
}

/** The rows held back that no question covers. */
export function rowsToFix(sent: readonly SentRow[], byRow: ReadonlyMap<number, ImportRowResult>): RowToFix[] {
  return sent.flatMap((s) => {
    const r = byRow.get(s.row)
    if (!r || r.outcome !== 'fix' || covered(s, r)) return []
    return [{ row: s.row, problem: fixProblem(s, r) }]
  })
}

export interface CheckCountsData {
  /** Rows in the file (empty rows aside). */
  total: number
  ready: number
  alreadyHere: number
  held: number
}

export function checkCounts(total: number, results: readonly ImportRowResult[]): CheckCountsData {
  let ready = 0
  let alreadyHere = 0
  let held = 0
  for (const r of results) {
    if (r.outcome === 'new' || r.outcome === 'update') ready++
    else if (r.outcome === 'fix') held++
    else if (has(r, 'already_here')) alreadyHere++
  }
  return { total, ready, alreadyHere, held }
}

// ---------------------------------------------------------------------------
// Add: where they went, what was left out

export interface PlaceCount {
  grade: string
  /** The class's letter; '' when the grade has one class or the row has no section. */
  letter: string
  count: number
  failed: number
}

/** Students added (new or re-enrolled) per grade and section, and rows that could not be saved. */
export function placements(sent: readonly SentRow[], results: readonly ImportRowResult[], classes: readonly ImportClass[]): PlaceCount[] {
  const out = new Map<string, PlaceCount>()
  for (const r of results) {
    const s = sent[r.row - 1]
    if (!s?.grade) continue
    const added = r.outcome === 'new' || r.outcome === 'update'
    const failed = has(r, 'create_failed')
    if (!added && !failed) continue
    const letter = classes.filter((c) => c.grade === s.grade).length > 1 ? (classes.find((c) => c.grade === s.grade && c.sectionName === s.section)?.letter ?? '') : ''
    const key = `${s.grade}|${letter}`
    const p = out.get(key) ?? { grade: s.grade, letter, count: 0, failed: 0 }
    if (failed) p.failed++
    else p.count++
    out.set(key, p)
  }
  return [...out.values()]
}

/** The file rows the server could not save (create_failed): trying them again is safe. */
export function unsavedRows(sent: readonly SentRow[], results: readonly ImportRowResult[]): number[] {
  return results.filter((r) => has(r, 'create_failed')).flatMap((r) => (sent[r.row - 1] ? [sent[r.row - 1].row] : []))
}

/** The rows a stopped job never reached (no outcome), to carry on from. */
export function unreachedRows(sent: readonly SentRow[], results: readonly ImportRowResult[]): number[] {
  const seen = new Set(results.map((r) => r.row))
  return sent.flatMap((s, i) => (seen.has(i + 1) ? [] : [s.row]))
}

export interface UndoSummary {
  removed: number
  kept: { row: number; studentId: string; name: string; reasons: ImportUndoRow['reasons'] }[]
  /** Per grade and section: removed, or how many were kept. */
  places: { grade: string; letter: string; kept: number }[]
}

export function undoSummary(sent: readonly SentRow[], rows: readonly ImportUndoRow[], classes: readonly ImportClass[]): UndoSummary {
  const places = new Map<string, { grade: string; letter: string; kept: number }>()
  const kept: UndoSummary['kept'] = []
  let removed = 0
  for (const u of rows) {
    const s = sent[u.row - 1]
    if (u.outcome === 'remove') removed++
    if (u.outcome === 'keep') kept.push({ row: s?.row ?? u.row, studentId: u.studentId, name: s?.name ?? '', reasons: u.reasons })
    if (!s?.grade) continue
    const letter = classes.filter((c) => c.grade === s.grade).length > 1 ? (classes.find((c) => c.grade === s.grade && c.sectionName === s.section)?.letter ?? '') : ''
    const key = `${s.grade}|${letter}`
    const p = places.get(key) ?? { grade: s.grade, letter, kept: 0 }
    if (u.outcome === 'keep') p.kept++
    places.set(key, p)
  }
  return { removed, kept, places: [...places.values()] }
}

/** The file's own columns plus a Why column, for the rows left out: fix them and bring them back. */
export function leftOutCsv(sheet: SheetData, rows: readonly { row: number; why: string }[], whyHeader: string): string {
  const lines = [[...sheet.headers, whyHeader].map(csvCell).join(',')]
  for (const r of rows) {
    const cells = sheet.cells[r.row - 2] ?? []
    lines.push([...sheet.headers.map((_, i) => String(cells[i] ?? '')), r.why].map(csvCell).join(','))
  }
  return lines.join('\n')
}

/** The template: our columns, and one row per class of the year with its Class filled in. */
export function templateCsv(headers: readonly string[], classColumn: number, classNames: readonly string[]): string {
  const blank = headers.map(() => '')
  const rows = (classNames.length ? classNames : ['']).map((c) => blank.map((_, i) => (i === classColumn ? c : '')))
  return [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')
}
