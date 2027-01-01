/**
 * Import students rules: matching a file's columns to ours (and to a saved
 * mapping), reading each row (birthdays in AD or BS, Excel dates, grade
 * labels like "Class 9"), the server's dry run and the register's as the same
 * Check rows (new, returning, needs a fix, skip), and the CSVs (template, rows
 * to fix). Pure, so the page and tests share one implementation.
 */
import { bsToGregorian, type ImportRowReasonCode } from '@aibrains/shared-types'
import { csvCell } from '@edforge/ui/csv'
import type { ImportMapping, ImportRowReason, ImportRowResult, SaveImportMappingBody } from '../../types/wave1'

export type ImportField = 'firstName' | 'lastName' | 'fullName' | 'dateOfBirth' | 'gender' | 'gradeLevel' | 'section' | 'reportingId' | 'guardianName' | 'guardianPhone' | 'guardianEmail'

export const IMPORT_FIELDS: readonly ImportField[] = ['firstName', 'lastName', 'fullName', 'dateOfBirth', 'gender', 'gradeLevel', 'section', 'reportingId', 'guardianName', 'guardianPhone', 'guardianEmail']

/** The template's header row: one column per field, in this order. */
export const TEMPLATE_FIELDS: readonly ImportField[] = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'gradeLevel', 'reportingId', 'guardianName', 'guardianPhone', 'guardianEmail']

const SYNONYMS: Record<ImportField, readonly string[]> = {
  firstName: ['first name', 'firstname', 'given name', 'first'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'thar'],
  fullName: ['full name', 'fullname', 'student name', 'name'],
  dateOfBirth: ['birthday', 'date of birth', 'dob', 'birth date', 'birthdate', 'born'],
  gender: ['gender', 'sex'],
  gradeLevel: ['grade', 'class', 'current class', 'currentclass', 'grade level', 'level'],
  section: ['section', 'homeroom'],
  reportingId: ['reporting id', 'student id', 'emis id', 'register id'],
  guardianName: ['guardian name', 'guardian', 'parent name', 'parent'],
  guardianPhone: ['guardian phone', 'guardian contact number', 'phone', 'mobile', 'contact number', 'contact'],
  guardianEmail: ['guardian email', 'email', 'e-mail'],
}

export type Matches = Record<ImportField, number | null>

/** The saved mapping first (a header it names that is in the file), then the guess for every field still open. */
export function savedMatches(headers: readonly string[], saved: ImportMapping['columns'], fieldLabels: Partial<Record<ImportField, string>> = {}): Matches {
  const heads = headers.map(norm)
  const out = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null])) as Matches
  const used = new Set<number>()
  for (const f of IMPORT_FIELDS) {
    const name = (saved as Partial<Record<ImportField, string>>)[f]
    const i = name ? heads.findIndex((h, idx) => !used.has(idx) && h === norm(name)) : -1
    if (i >= 0) {
      out[f] = i
      used.add(i)
    }
  }
  const guess = guessMatches(headers.map((h, i) => (used.has(i) ? '' : h)), fieldLabels)
  for (const f of IMPORT_FIELDS) if (out[f] === null) out[f] = guess[f]
  return out
}

/** The matches as a saved mapping: the header each matched field reads from (unnamed columns can't be saved). */
export function mappingColumns(headers: readonly string[], m: Matches): SaveImportMappingBody['columns'] {
  const out: Partial<Record<ImportField, string>> = {}
  for (const f of IMPORT_FIELDS) {
    const header = m[f] === null ? '' : (headers[m[f] as number] ?? '').trim()
    if (header) out[f] = header
  }
  return out
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/[_\s]+/g, ' ')
}

/** Our field for each file column, by header name; each column is used once. */
export function guessMatches(headers: readonly string[], fieldLabels: Partial<Record<ImportField, string>> = {}): Matches {
  const out = Object.fromEntries(IMPORT_FIELDS.map((f) => [f, null])) as Matches
  const used = new Set<number>()
  const heads = headers.map(norm)
  for (const f of IMPORT_FIELDS) {
    const names = [fieldLabels[f] ? norm(fieldLabels[f] as string) : null, ...SYNONYMS[f]].filter((n): n is string => !!n)
    const i = heads.findIndex((h, idx) => !used.has(idx) && names.includes(h))
    if (i >= 0) {
      out[f] = i
      used.add(i)
    }
  }
  return out
}

/** A name (first and last, or a full name), a birthday, a gender and a grade. */
export function missingRequired(m: Matches): ImportField[] {
  const out: ImportField[] = []
  if (m.fullName === null) {
    if (m.firstName === null) out.push('firstName')
    if (m.lastName === null) out.push('lastName')
  }
  for (const f of ['dateOfBirth', 'gender', 'gradeLevel'] as const) if (m[f] === null) out.push(f)
  return out
}

export type Gender = 'male' | 'female' | 'other'

export interface ReadRow {
  /** The row number as the spreadsheet shows it (header is row 1). */
  row: number
  firstName: string
  lastName: string
  dateOfBirth: string | null
  dateRaw: string
  gender: Gender | null
  genderRaw: string
  gradeLevel: string | null
  gradeRaw: string
  /** The class the file names (its own column, or the letter after the grade), as written and as answered. */
  sectionRaw: string
  section: string
  reportingId: string
  guardianName: string
  guardianPhone: string
  guardianEmail: string
  empty: boolean
}

function text(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim()
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Excel serial date (days since 1899-12-30) to ISO. */
function excelDate(n: number): string | null {
  if (!(n > 1000 && n < 80000)) return null
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86_400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Which number comes first in 03/09/2014. */
export type DayMonth = 'month' | 'day'

const SLASHED = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/

/**
 * How the file writes birthdays like 03/09/2014. A value only one way can read
 * settles it when such values are a real share of the file (a day-first file has
 * about 6 in 10); one stray `13/02` must not swap every other birthday. Else `ask`.
 */
export function dayMonthOrder(values: readonly unknown[]): { count: number; sample: string; order: DayMonth | 'ask' | null } {
  const found = values.map((v) => SLASHED.exec(text(v))).filter((m): m is RegExpExecArray => !!m)
  if (!found.length) return { count: 0, sample: '', order: null }
  const monthOnly = found.some((m) => Number(m[2]) > 12 && Number(m[1]) <= 12)
  const dayOnly = found.some((m) => Number(m[1]) > 12 && Number(m[2]) <= 12)
  const sample = (found.find((m) => Number(m[1]) <= 12 && Number(m[2]) <= 12) ?? found[0])[0]
  const clear = found.filter((m) => Number(m[1]) > 12 !== Number(m[2]) > 12).length
  const settled = monthOnly !== dayOnly && clear * 5 >= found.length
  return { count: found.length, sample, order: !settled ? 'ask' : monthOnly ? 'month' : 'day' }
}

/** The order a value like 13/02 or 03/03 can only be read in; undefined when both orders give a different day. */
function onlyOrder(v: unknown): DayMonth | undefined {
  const m = SLASHED.exec(text(v))
  if (!m) return undefined
  const [first, second] = [Number(m[1]), Number(m[2])]
  if (first === second || (second > 12 && first <= 12)) return 'month'
  return first > 12 && second <= 12 ? 'day' : undefined
}

/** A birthday as ISO (AD). Years from 2040 are read as BS and converted; a slashed date needs its order. */
export function readDate(v: unknown, order?: DayMonth): string | null {
  if (typeof v === 'number') return excelDate(v)
  const slashed = order ? SLASHED.exec(text(v)) : null
  const m = slashed ?? /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text(v))
  if (!m) return null
  const [y, mo, d] = slashed
    ? [Number(m[3]), Number(order === 'month' ? m[1] : m[2]), Number(order === 'month' ? m[2] : m[1])]
    : [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > 32) return null
  if (y >= 2040) {
    try {
      return bsToGregorian(y, mo, d)
    } catch {
      return null
    }
  }
  if (d > 31) return null
  const iso = `${y}-${pad(mo)}-${pad(d)}`
  return Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) || new Date(`${iso}T00:00:00Z`).getUTCDate() !== d ? null : iso
}

export function readGender(v: unknown): Gender | null {
  const g = text(v).toLowerCase()
  if (['m', 'male', 'boy', 'b'].includes(g)) return 'male'
  if (['f', 'female', 'girl', 'g'].includes(g)) return 'female'
  if (['o', 'other'].includes(g)) return 'other'
  return null
}

/** One of the school's grade codes, reading "Class 9", "Grade 9" and "G9" as 9. */
export function readGrade(v: unknown, grades: readonly string[]): string | null {
  const raw = text(v)
  const bare = raw.replace(/^(class|grade|g)\s*[-.:]?\s*/i, '').trim()
  for (const c of [raw, bare]) {
    const hit = grades.find((g) => g.toLowerCase() === c.toLowerCase())
    if (hit) return hit
  }
  if (/^\d+$/.test(bare)) return grades.find((g) => g === String(Number(bare))) ?? null
  return null
}

/** "7C" or "Grade 7 C": the grade and the class letter after it, when the first part is one of the school's grades. */
function readGradeAndSection(v: string, grades: readonly string[]): { grade: string | null; section: string } {
  const whole = readGrade(v, grades)
  if (whole) return { grade: whole, section: '' }
  const m = /^(.*\d)\s*-?\s*([A-Za-z])$/.exec(v)
  const grade = m ? readGrade(m[1], grades) : null
  return { grade, section: grade && m ? m[2].toUpperCase() : '' }
}

/** A grade and a class name as one key, compared as the server compares them. */
export function sectionKey(grade: string, section: string): string {
  return `${grade}|${section}`.toLowerCase().replace(/\s+/g, ' ')
}

function splitName(full: string): [string, string] {
  const parts = full.split(/\s+/).filter(Boolean)
  if (parts.length < 2) return [full, '']
  return [parts.slice(0, -1).join(' '), parts[parts.length - 1]]
}

/** A value typed over on the Check step. */
export type FixField = 'name' | 'grade' | 'birthDate' | 'gender' | 'guardianPhone'

export interface ReadOptions {
  order?: DayMonth
  /** A grade the file wrote that the school doesn't have, and the one it means. */
  gradeAnswers?: Record<string, string>
  /** A class the school doesn't have (by `sectionKey`), and the one it means; '' adds without a class. */
  sectionAnswers?: Record<string, string>
  /** By row number. */
  fixes?: Record<number, Partial<Record<FixField, string>>>
}

/** The data rows (header excluded) read through the matches. */
export function readRows(rows: readonly (readonly unknown[])[], m: Matches, grades: readonly string[], opts: ReadOptions = {}): ReadRow[] {
  const at = (r: readonly unknown[], f: ImportField) => (m[f] === null ? undefined : r[m[f] as number])
  return rows.map((r, i) => {
    let firstName = text(at(r, 'firstName'))
    let lastName = text(at(r, 'lastName'))
    if (!firstName && !lastName && m.fullName !== null) [firstName, lastName] = splitName(text(at(r, 'fullName')))
    const fix = opts.fixes?.[i + 2] ?? {}
    if (fix.name !== undefined) [firstName, lastName] = splitName(fix.name)
    const dateVal = fix.birthDate ?? at(r, 'dateOfBirth')
    const gradeRaw = fix.grade ?? text(at(r, 'gradeLevel'))
    const genderVal = fix.gender ?? at(r, 'gender')
    const answered = opts.gradeAnswers?.[gradeRaw]
    const read = answered ? { grade: answered, section: '' } : readGradeAndSection(gradeRaw, grades)
    // A class typed over on the Check step wins over the file's class column.
    const sectionRaw = (fix.grade !== undefined && read.section) || text(at(r, 'section')) || read.section
    const section = read.grade ? (opts.sectionAnswers?.[sectionKey(read.grade, sectionRaw)] ?? sectionRaw) : sectionRaw
    return {
      row: i + 2,
      firstName,
      lastName,
      dateOfBirth: readDate(dateVal, opts.order ?? onlyOrder(dateVal)),
      dateRaw: text(dateVal),
      gender: readGender(genderVal),
      genderRaw: text(genderVal),
      gradeLevel: read.grade,
      gradeRaw,
      sectionRaw,
      section,
      reportingId: text(at(r, 'reportingId')),
      guardianName: text(at(r, 'guardianName')),
      guardianPhone: fix.guardianPhone ?? text(at(r, 'guardianPhone')),
      guardianEmail: text(at(r, 'guardianEmail')),
      empty: r.every((c) => text(c) === ''),
    }
  })
}

/** The server's outcomes: added, re-enrolled (a returning student), held back until fixed, or left as is. */
export type RowKind = 'new' | 'update' | 'fix' | 'skip'

export interface RowNote {
  /** A key under `school.students.import.note`, or `server` for the server's own words in `values.message`. */
  key: string
  values?: Record<string, string | number>
}

/** A row as the Check step shows it, from either source. */
export interface CheckedRow {
  row: number
  name: string
  reportingId: string
  dateOfBirth: string | null
  dateRaw: string
  gradeLevel: string | null
  gradeRaw: string
  guardian: string
  kind: RowKind
  notes: RowNote[]
}

/**
 * The generic import's row shape (POST /academics/students/import). The server's gender reading wins,
 * so an unread gender goes as typed. A class is sent only when the rows are admitted into a year:
 * without one the server holds the row back.
 */
export function importPayload(r: ReadRow, place = false): Record<string, string> {
  const out: Record<string, string> = {
    firstName: r.firstName,
    lastName: r.lastName,
    birthDate: r.dateOfBirth ?? '',
    gender: r.gender ?? r.genderRaw,
    gradeLevel: r.gradeLevel ?? '',
  }
  if (place && r.section) out.section = r.section
  if (r.guardianName) out.guardianName = r.guardianName
  if (r.guardianPhone) out.guardianPhone = r.guardianPhone
  if (r.guardianEmail) out.guardianEmail = r.guardianEmail
  return out
}

/** A server reason in our words, with what the file held; codes we don't know keep the server's message. */
export function reasonNote(reason: ImportRowReason, r: Pick<ReadRow, 'dateRaw' | 'genderRaw' | 'gradeRaw' | 'section'>, numberOf: (studentId: string) => string | undefined, sent: readonly ReadRow[] = []): RowNote {
  const id = reason.studentIds?.[0] ? numberOf(reason.studentIds[0]) : undefined
  const server: RowNote = { key: 'server', values: { message: reason.message } }
  // The published codes; the page's local type stops short of the class ones.
  switch (reason.code as ImportRowReasonCode) {
    case 'empty_row':
      return { key: 'empty' }
    case 'first_name_required':
    case 'last_name_required':
      return { key: 'name' }
    case 'birth_date_invalid':
      return { key: 'birthday', values: { value: r.dateRaw || '—' } }
    case 'gender_unknown':
      return { key: 'gender', values: { value: r.genderRaw || '—' } }
    case 'grade_required':
      return { key: 'grade', values: { value: r.gradeRaw || '—' } }
    case 'section_not_found':
      return { key: 'section', values: { value: r.section } }
    case 'repeated_in_file':
      return reason.otherRow ? { key: 'sameInFile', values: { row: sent[reason.otherRow - 1]?.row ?? reason.otherRow + 1 } } : server
    case 'already_here':
      return id ? { key: 'alreadyHere', values: { id } } : server
    case 'possible_duplicate':
      return id ? { key: 'possibleDuplicate', values: { id } } : { key: 'possibleDuplicateAny' }
    case 'returning_student':
      return id ? { key: 'returning', values: { id } } : server
    case 'returning_needs_year':
      return { key: 'returningNeedsYear' }
    case 'ambiguous_match':
      return { key: 'ambiguous' }
    case 'section_needs_year':
      return { key: 'sectionNeedsYear' }
    case 'section_enroll_failed':
      return { key: 'sectionNotJoined' }
    case 'relationship_unknown':
      return { key: 'relationship' }
    default:
      return server
  }
}

/** The server's row outcomes (1-based data rows of the rows sent) as Check rows. */
export function serverRows(rows: readonly ReadRow[], results: readonly ImportRowResult[], numberOf: (studentId: string) => string | undefined): CheckedRow[] {
  const byRow = new Map(results.map((r) => [r.row, r]))
  return rows.map((r, i): CheckedRow => {
    const res = byRow.get(i + 1)
    return {
      row: r.row,
      name: `${r.firstName} ${r.lastName}`.trim(),
      reportingId: r.reportingId,
      dateOfBirth: r.dateOfBirth,
      dateRaw: r.dateRaw,
      gradeLevel: r.gradeLevel,
      gradeRaw: r.gradeRaw,
      guardian: r.guardianName,
      kind: res?.outcome ?? 'skip',
      // The server counts the rows it was sent; the office knows the file's own numbers.
      notes: (res?.reasons ?? []).map((reason) => reasonNote(reason, r, numberOf, rows)),
    }
  })
}

export interface RegisterRowLike {
  FullName?: string | number
  'Student Id'?: string | number
  DOB?: string | number
  CurrentClass?: string | number
  'Guardian Name'?: string | number
  'Father Name'?: string | number
}

export interface RegisterDryRun {
  findings: readonly { row: number; level: 'warn' | 'error'; message: string }[]
  duplicates: readonly { row: number; emisStudentId: string }[]
}

/** The register's dry run as Check rows. Finding and duplicate rows are 1-based data rows. */
export function registerRows(rows: readonly RegisterRowLike[], dry: RegisterDryRun, grades: readonly string[]): CheckedRow[] {
  return rows.map((r, i): CheckedRow => {
    const n = i + 1
    const errors = dry.findings.filter((f) => f.row === n && f.level === 'error')
    const warns = dry.findings.filter((f) => f.row === n && f.level === 'warn')
    const dup = dry.duplicates.find((d) => d.row === n)
    const dateRaw = text(r.DOB)
    const base = {
      row: n + 1,
      name: text(r.FullName),
      reportingId: text(r['Student Id']),
      dateOfBirth: readDate(r.DOB),
      dateRaw,
      gradeLevel: readGrade(r.CurrentClass, grades),
      gradeRaw: text(r.CurrentClass),
      guardian: text(r['Guardian Name']) || text(r['Father Name']),
    }
    if (!base.name && !base.reportingId) return { ...base, kind: 'skip', notes: [{ key: 'empty' }] }
    if (errors.length) return { ...base, kind: 'fix', notes: errors.map((e) => ({ key: 'server', values: { message: e.message } })) }
    if (dup) return { ...base, kind: 'skip', notes: [{ key: 'alreadyHereReporting', values: { id: dup.emisStudentId } }] }
    return { ...base, kind: 'new', notes: warns.map((w) => ({ key: 'server', values: { message: w.message } })) }
  })
}

export function kindCounts(rows: readonly CheckedRow[]): Record<RowKind, number> {
  const out: Record<RowKind, number> = { new: 0, update: 0, fix: 0, skip: 0 }
  for (const r of rows) out[r.kind]++
  return out
}

export function templateCsv(headers: readonly string[], example: readonly string[]): string {
  return [headers.map(csvCell).join(','), example.map(csvCell).join(',')].join('\n')
}

/** Row, student, what to fix: for the rows held back. */
export function rowsToFixCsv(rows: readonly CheckedRow[], headers: readonly [string, string, string], noteText: (r: CheckedRow) => string): string {
  return [headers.map(csvCell).join(','), ...rows.filter((r) => r.kind === 'fix').map((r) => [String(r.row), r.name, noteText(r)].map(csvCell).join(','))].join('\n')
}
