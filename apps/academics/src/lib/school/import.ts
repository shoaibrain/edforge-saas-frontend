/**
 * Import students rules: matching a file's columns to ours, reading each row
 * (birthdays in AD or BS, Excel dates, grade labels like "Class 9"), the row
 * check (new, already here, needs a fix, skip), the register dry run as the
 * same rows, and the CSVs (template, rows to fix). Pure, so the page and
 * tests share one implementation.
 */
import { bsToGregorian } from '@aibrains/shared-types'
import { normalizeName, statusGroup, type StudentLike } from './students'

export type ImportField = 'firstName' | 'lastName' | 'fullName' | 'dateOfBirth' | 'gender' | 'gradeLevel' | 'reportingId' | 'guardianName' | 'guardianPhone' | 'guardianEmail'

export const IMPORT_FIELDS: readonly ImportField[] = ['firstName', 'lastName', 'fullName', 'dateOfBirth', 'gender', 'gradeLevel', 'reportingId', 'guardianName', 'guardianPhone', 'guardianEmail']

/** The template's header row: one column per field, in this order. */
export const TEMPLATE_FIELDS: readonly ImportField[] = ['firstName', 'lastName', 'dateOfBirth', 'gender', 'gradeLevel', 'reportingId', 'guardianName', 'guardianPhone', 'guardianEmail']

const SYNONYMS: Record<ImportField, readonly string[]> = {
  firstName: ['first name', 'firstname', 'given name', 'first'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'thar'],
  fullName: ['full name', 'fullname', 'student name', 'name'],
  dateOfBirth: ['birthday', 'date of birth', 'dob', 'birth date', 'birthdate', 'born'],
  gender: ['gender', 'sex'],
  gradeLevel: ['grade', 'class', 'current class', 'currentclass', 'grade level', 'level'],
  reportingId: ['reporting id', 'student id', 'emis id', 'register id'],
  guardianName: ['guardian name', 'guardian', 'parent name', 'parent'],
  guardianPhone: ['guardian phone', 'guardian contact number', 'phone', 'mobile', 'contact number', 'contact'],
  guardianEmail: ['guardian email', 'email', 'e-mail'],
}

export type Matches = Record<ImportField, number | null>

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

/** A birthday as ISO (AD). Years from 2040 are read as BS and converted. */
export function readDate(v: unknown): string | null {
  if (typeof v === 'number') return excelDate(v)
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text(v))
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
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

function splitName(full: string): [string, string] {
  const parts = full.split(/\s+/).filter(Boolean)
  if (parts.length < 2) return [full, '']
  return [parts.slice(0, -1).join(' '), parts[parts.length - 1]]
}

/** The data rows (header excluded) read through the matches. */
export function readRows(rows: readonly (readonly unknown[])[], m: Matches, grades: readonly string[]): ReadRow[] {
  const at = (r: readonly unknown[], f: ImportField) => (m[f] === null ? undefined : r[m[f] as number])
  return rows.map((r, i) => {
    let firstName = text(at(r, 'firstName'))
    let lastName = text(at(r, 'lastName'))
    if (!firstName && !lastName && m.fullName !== null) [firstName, lastName] = splitName(text(at(r, 'fullName')))
    const dateVal = at(r, 'dateOfBirth')
    return {
      row: i + 2,
      firstName,
      lastName,
      dateOfBirth: readDate(dateVal),
      dateRaw: text(dateVal),
      gender: readGender(at(r, 'gender')),
      genderRaw: text(at(r, 'gender')),
      gradeLevel: readGrade(at(r, 'gradeLevel'), grades),
      gradeRaw: text(at(r, 'gradeLevel')),
      reportingId: text(at(r, 'reportingId')),
      guardianName: text(at(r, 'guardianName')),
      guardianPhone: text(at(r, 'guardianPhone')),
      guardianEmail: text(at(r, 'guardianEmail')),
      empty: r.every((c) => text(c) === ''),
    }
  })
}

export type RowKind = 'new' | 'match' | 'fix' | 'skip'

export const ROW_KINDS: readonly RowKind[] = ['new', 'match', 'fix', 'skip']

export interface RowNote {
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
  note: RowNote | null
}

export interface CheckContext {
  today: string
  roster: readonly StudentLike[]
}

/**
 * The browser check for the template and other files, until the generic
 * import has a dry run (shoaibrain/edforge#1263). A student already here by
 * name and birthday is left as they are, as the server does.
 */
export function checkRows(rows: readonly ReadRow[], ctx: CheckContext): CheckedRow[] {
  const known = new Map<string, StudentLike>()
  for (const s of ctx.roster) if (s.dateOfBirth) known.set(`${normalizeName(`${s.firstName} ${s.lastName}`)}|${s.dateOfBirth.slice(0, 10)}`, s)
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const base = {
      row: r.row,
      name: `${r.firstName} ${r.lastName}`.trim(),
      reportingId: r.reportingId,
      dateOfBirth: r.dateOfBirth,
      dateRaw: r.dateRaw,
      gradeLevel: r.gradeLevel,
      gradeRaw: r.gradeRaw,
      guardian: r.guardianName,
    }
    const fix = (key: string, values?: RowNote['values']): CheckedRow => ({ ...base, kind: 'fix', note: { key, values } })
    if (r.empty) return { ...base, kind: 'skip', note: { key: 'empty' } }
    if (r.firstName.length < 2 || r.lastName.length < 2) return fix('name')
    if (!r.dateOfBirth) return fix('birthday', { value: r.dateRaw || '—' })
    if (r.dateOfBirth > ctx.today) return fix('future')
    if (!r.gender) return fix('gender', { value: r.genderRaw || '—' })
    if (!r.gradeLevel) return fix('grade', { value: r.gradeRaw || '—' })
    const key = `${normalizeName(base.name)}|${r.dateOfBirth}`
    const twin = seen.get(key)
    if (twin !== undefined) return fix('sameInFile', { row: twin })
    seen.set(key, r.row)
    const here = known.get(key)
    if (here) {
      const left = statusGroup(here.status) === 'left'
      return { ...base, kind: 'match', note: { key: left ? 'leftBefore' : 'alreadyHere', values: { id: here.studentNumber ?? '' } } }
    }
    return { ...base, kind: 'new', note: null }
  })
}

/** The generic import's row shape (POST /academics/students/import). */
export function importPayload(r: ReadRow): Record<string, string> {
  const out: Record<string, string> = {
    firstName: r.firstName,
    lastName: r.lastName,
    birthDate: r.dateOfBirth ?? '',
    gender: r.gender ?? '',
    gradeLevel: r.gradeLevel ?? '',
  }
  if (r.guardianName) out.guardianName = r.guardianName
  if (r.guardianPhone) out.guardianPhone = r.guardianPhone
  if (r.guardianEmail) out.guardianEmail = r.guardianEmail
  return out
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
    if (!base.name && !base.reportingId) return { ...base, kind: 'skip' as const, note: { key: 'empty' } }
    if (errors.length) return { ...base, kind: 'fix' as const, note: { key: 'server', values: { message: errors.map((e) => e.message).join(' · ') } } }
    if (dup) return { ...base, kind: 'match' as const, note: { key: 'alreadyHereReporting', values: { id: dup.emisStudentId } } }
    return { ...base, kind: 'new' as const, note: warns.length ? { key: 'server', values: { message: warns.map((w) => w.message).join(' · ') } } : null }
  })
}

export function kindCounts(rows: readonly CheckedRow[]): Record<RowKind, number> {
  const out: Record<RowKind, number> = { new: 0, match: 0, fix: 0, skip: 0 }
  for (const r of rows) out[r.kind]++
  return out
}

function cell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

export function templateCsv(headers: readonly string[], example: readonly string[]): string {
  return [headers.map(cell).join(','), example.map(cell).join(',')].join('\n')
}

/** Row, student, what to fix: for the rows held back. */
export function rowsToFixCsv(rows: readonly CheckedRow[], headers: readonly [string, string, string], noteText: (r: CheckedRow) => string): string {
  return [headers.map(cell).join(','), ...rows.filter((r) => r.kind === 'fix').map((r) => [String(r.row), r.name, noteText(r)].map(cell).join(','))].join('\n')
}

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
