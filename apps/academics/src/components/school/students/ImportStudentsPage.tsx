/**
 * Import students (/students/import): Choose a file → Match columns → Check →
 * Import. Three sources: the EdForge template, the government student
 * register (for archetypes whose reporting body exports one), and any other
 * CSV or Excel list matched column by column, with the matches saved per
 * source for the next file.
 *
 * Nothing is saved before Import. Every source is checked by the server's dry
 * run, which classifies each row exactly as the import will (new, returning,
 * needs a fix, skip, with the reasons). A large file, or one that admits
 * students into the year, imports as a background job; the latest jobs and
 * their status show on the first step.
 */
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, Download, FileSpreadsheet, Landmark, Table2 } from 'lucide-react'
import { Button, Checkbox, InlineAlert, Select, cn, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { useTenantContext } from '@edforge/forms'
import { useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { readApiError } from '@edforge/api-client/errors'
import { schoolDateParts } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { longDate } from '../../../lib/school-date'
import { useCurrentAcademicYear, useSchoolProfile } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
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
  ROW_KINDS,
  TEMPLATE_FIELDS,
  guessMatches,
  importPayload,
  kindCounts,
  mappingColumns,
  missingRequired,
  readRows,
  registerRows,
  rowsToFixCsv,
  savedMatches,
  serverRows,
  templateCsv,
  type CheckedRow,
  type ImportField,
  type Matches,
  type RowKind,
  type RowNote,
} from '../../../lib/school/import'
import { GENERIC_IMPORT_MAX_ROWS, GENERIC_IMPORT_SYNC_MAX_ROWS, type GenericImportJob, type GenericImportResult, type ImportJobStatus, type ImportRowResult } from '../../../types/wave1'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Source = 'template' | 'register' | 'other'
type Step = 'choose' | 'match' | 'check' | 'import'

interface Sheet {
  name: string
  headers: string[]
  cells: unknown[][]
}

const MAX_ROWS = GENERIC_IMPORT_MAX_ROWS
const RECENT_JOBS = 5

const KIND_DOT: Record<RowKind, string> = {
  new: 'bg-[rgb(var(--tint))]',
  update: 'bg-[rgb(var(--tint))]',
  fix: 'bg-[rgb(var(--state-warning-fg))]',
  skip: 'bg-[rgb(var(--text-tertiary))]',
}

const KIND_PILL: Record<RowKind, string> = {
  new: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  update: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  fix: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  skip: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

const JOB_PILL: Record<ImportJobStatus, string> = {
  queued: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  running: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  succeeded: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  failed: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}

const SOURCE_HUE: Record<Source, [string, string]> = {
  template: ['bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', 'bg-[rgb(var(--tint))]'],
  register: ['bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', 'bg-[rgb(var(--tint))]'],
  other: ['bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]', 'bg-[rgb(var(--tint))]'],
}

async function readSheet(file: File): Promise<Sheet> {
  // SheetJS is ~100 KB gzipped: fetched when a file is chosen, not with the page.
  const XLSX = await import('xlsx')
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false, cellDates: false })
  const sheet = book.Sheets[book.SheetNames[0] ?? '']
  if (!sheet) throw new Error('empty')
  const all = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: true, raw: true })
  const [head, ...cells] = all
  if (!head || cells.length === 0) throw new Error('empty')
  while (cells.length && (cells[cells.length - 1] as unknown[]).every((c) => String(c ?? '').trim() === '')) cells.pop()
  return { name: file.name, headers: head.map((h) => String(h ?? '').trim()), cells }
}

function StepStrip({ step, t }: { step: Step; t: Translate }) {
  const steps: Step[] = ['choose', 'match', 'check', 'import']
  const at = steps.indexOf(step)
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label={t('school.students.import.steps')}>
      {steps.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className={cn('inline-flex h-8 items-center gap-2 rounded-full pl-1 pr-3 text-sm font-semibold', i < at ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : i === at ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-tertiary))]')}>
          <span className={cn('grid h-6 w-6 place-items-center rounded-full text-xs font-bold', i < at ? 'bg-[rgb(var(--tint))] text-[rgb(var(--action-primary-fg))]' : 'bg-[rgb(var(--background-primary))]')}>
            {i < at ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
          </span>
          {t(`school.students.import.step.${s}`)}
        </li>
      ))}
    </ol>
  )
}

export function ImportStudentsPage() {
  const { t } = useAcademicsI18n()
  const canCreate = useResourcePermissions('students').create
  if (!canCreate) {
    // Importing admits students: roles that can't admit see why, not a wizard
    // that fails at its last step.
    return (
      <div className="min-h-full bg-[rgb(var(--background-primary))] px-6 py-5">
        <h1 className="sr-only">{t('school.students.importStudents')}</h1>
        <Link to="/students" search={{} as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('school.students.add.back')}
        </Link>
        <InlineAlert variant="info" className="mt-4">{t('school.students.add.adminOnly')}</InlineAlert>
      </div>
    )
  }
  return <ImportStudentsForm />
}

function ImportStudentsForm() {
  const { t, locale } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const archetype = useTenantContext().archetype ?? null
  const perms = useResourcePermissions('students')
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const data = useStudentsData(schoolId)
  const { data: profile } = useSchoolProfile(schoolId)
  const { data: year } = useCurrentAcademicYear(schoolId)
  const yearName = useYearLabel()(year)
  const grades = useSchoolEnabledGradeOptions(schoolId).options.map((o) => o.value)
  const preview = usePreviewIemisImport()
  const start = useStartIemisImport()
  const dryRun = usePreviewStudentImport()
  const runGeneric = useImportStudents()
  const mappings = useImportMappings(schoolId, !!perms.create)
  const saveMapping = useSaveImportMapping(schoolId)
  const recent = useStudentImportJobs(schoolId, RECENT_JOBS, !!perms.create)
  const fileInput = useRef<HTMLInputElement>(null)

  const [source, setSource] = useState<Source | null>(null)
  const [step, setStep] = useState<Step>('choose')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [matches, setMatches] = useState<Matches | null>(null)
  const [fromSaved, setFromSaved] = useState(false)
  const [remember, setRemember] = useState(true)
  const [mappingFailed, setMappingFailed] = useState<string | null>(null)
  const [register, setRegister] = useState<IemisParseResult | null>(null)
  const [registerChecked, setRegisterChecked] = useState<CheckedRow[] | null>(null)
  const [dry, setDry] = useState<GenericImportResult | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [filter, setFilter] = useState<RowKind | null>(null)
  const [admit, setAdmit] = useState(false)
  const [result, setResult] = useState<GenericImportResult | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [genericJobId, setGenericJobId] = useState<string | null>(null)
  const job = useIemisImportJob(jobId)
  const genericJob = useStudentImportJob(schoolId, genericJobId)

  const offersRegister = archetype === 'PABSON'
  const registerReady = !!profile?.emisSchoolCode
  const fieldLabels = useMemo(() => Object.fromEntries(IMPORT_FIELDS.map((f) => [f, t(`school.students.import.field.${f}`)])) as Record<ImportField, string>, [t])
  const numbers = useMemo(() => new Map(data.students.map((s) => [s.studentId, s.studentNumber])), [data.students])
  const numberOf = useCallback((id: string) => numbers.get(id), [numbers])

  const read = useMemo(() => (sheet && matches ? readRows(sheet.cells, matches, grades) : []), [sheet, matches, grades])
  const checked: CheckedRow[] = useMemo(() => {
    if (source === 'register') return registerChecked ?? []
    return dry ? serverRows(read, dry.rows, numberOf) : []
  }, [source, registerChecked, dry, read, numberOf])
  const counts = kindCounts(checked)
  const shown = filter ? checked.filter((r) => r.kind === filter) : checked
  const missing = matches ? missingRequired(matches) : []
  const toImport = counts.new + counts.update
  const background = admit || read.length > GENERIC_IMPORT_SYNC_MAX_ROWS
  const enrollYear = admit && year?.yearId ? year.yearId : undefined

  const noteText = (n: RowNote) => (n.key === 'server' ? String(n.values?.message ?? '') : t(`school.students.import.note.${n.key}`, n.values))
  const notesText = (r: CheckedRow) => r.notes.map(noteText).filter(Boolean).join(' · ')
  const refusal = (err: unknown) => {
    const { code, message } = readApiError(err)
    return code === 'IMPORT_ENROLL_NEEDS_BACKGROUND' ? t('school.students.import.enrollNeedsBackground') : message
  }

  const reset = () => {
    setSheet(null)
    setMatches(null)
    setFromSaved(false)
    setMappingFailed(null)
    setRegister(null)
    setRegisterChecked(null)
    setDry(null)
    setCheckError(null)
    setFilter(null)
    setError(null)
    setStep('choose')
  }

  const choose = (s: Source) => {
    reset()
    setSource(s)
  }

  /** The server's dry run of the file as matched; the year matters when returning students are re-enrolled. */
  const check = async (s: Sheet, m: Matches, year?: string) => {
    setStep('check')
    setDry(null)
    setCheckError(null)
    setFilter(null)
    try {
      setDry(await dryRun.mutateAsync({ students: readRows(s.cells, m, grades).map(importPayload), schoolId, ...(year && { enrollInAcademicYearId: year }) }))
    } catch (err) {
      setCheckError(refusal(err))
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file || !source) return
    setReading(true)
    setError(null)
    try {
      if (source === 'register') {
        const parsed = await parseIemisXlsx(file)
        if (parsed.rowCount > MAX_ROWS) throw new Error(t('school.students.import.tooMany', { max: MAX_ROWS }))
        setRegister(parsed)
        if (parsed.missingRequired.length) {
          setStep('match')
          return
        }
        const result = await preview.mutateAsync({ students: parsed.rows, schoolId })
        setRegisterChecked(registerRows(parsed.rows, result, grades))
        setStep('check')
      } else {
        const s = await readSheet(file)
        if (s.cells.length > MAX_ROWS) throw new Error(t('school.students.import.tooMany', { max: MAX_ROWS }))
        const saved = mappings.data?.items.find((x) => x.source === source)
        const m = saved ? savedMatches(s.headers, saved.columns, fieldLabels) : guessMatches(s.headers, fieldLabels)
        setSheet(s)
        setMatches(m)
        setFromSaved(!!saved)
        if (missingRequired(m).length === 0 && (source === 'template' || saved)) await check(s, m, enrollYear)
        else setStep('match')
      }
    } catch (err) {
      setError(err instanceof Error && err.message !== 'empty' ? err.message : t('school.students.import.unreadable'))
    } finally {
      setReading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const checkMatched = () => {
    if (!sheet || !matches || !source) return
    const columns = mappingColumns(sheet.headers, matches)
    setMappingFailed(null)
    if (remember && Object.keys(columns).length) {
      saveMapping.mutate({ source, body: { columns } }, { onError: (err) => setMappingFailed(readApiError(err).message) })
    }
    void check(sheet, matches, enrollYear)
  }

  const downloadTemplate = () =>
    downloadCsv(
      templateCsv(
        TEMPLATE_FIELDS.map((f) => fieldLabels[f]),
        ['Asha', 'Sharma', calendarSystem === 'bikram_sambat' ? '2073-01-02' : '2016-04-14', 'F', grades[0] ?? '1', '', 'Sita Sharma', '9841000000', ''],
      ),
      'students-template.csv',
    )

  const downloadFixes = () =>
    downloadCsv(rowsToFixCsv(checked, [t('school.students.import.col.row'), t('school.students.import.col.student'), t('school.students.import.col.fix')], notesText), 'rows-to-fix.csv')

  const toggleAdmit = (on: boolean) => {
    setAdmit(on)
    if (source !== 'register' && sheet && matches) void check(sheet, matches, on && year?.yearId ? year.yearId : undefined)
  }

  const runImport = async () => {
    setStep('import')
    if (source === 'register' && register) {
      try {
        const ack = await start.mutateAsync({ students: register.rows, schoolId, enrollInAcademicYearId: enrollYear })
        setJobId(ack.jobId)
      } catch {
        setStep('check')
      }
      return
    }
    try {
      const res = await runGeneric.mutateAsync({ students: read.map(importPayload), schoolId, background, ...(enrollYear && { enrollInAcademicYearId: enrollYear }) })
      if ('jobId' in res) setGenericJobId(res.jobId)
      else setResult(res)
    } catch (err) {
      setCheckError(refusal(err))
      setStep('check')
    }
  }

  const another = () => {
    reset()
    setSource(null)
    setResult(null)
    setJobId(null)
    setGenericJobId(null)
    setAdmit(false)
  }

  const ended = (status?: ImportJobStatus) => status === 'succeeded' || status === 'failed'
  const finished = source === 'register' ? ended(job.data?.status) : !!result || ended(genericJob.data?.status)
  const runningJob: { done: number; total: number } | null =
    source === 'register'
      ? { done: (job.data?.studentsCreated ?? 0) + (job.data?.failed ?? 0) + (job.data?.skipped ?? 0), total: job.data?.totalRows ?? register?.rowCount ?? 0 }
      : genericJobId
        ? { done: (genericJob.data?.studentsCreated ?? 0) + (genericJob.data?.failed ?? 0) + (genericJob.data?.skipped ?? 0), total: genericJob.data?.totalRows ?? read.length }
        : null
  const fixRows = (rows: readonly ImportRowResult[] | undefined) => (rows ? serverRows(read, rows, numberOf).filter((r) => r.kind === 'fix') : [])

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] px-6 py-5">
      <Link to="/students" search={{} as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('school.students.add.back')}
      </Link>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold text-[rgb(var(--text-primary))]">{t('school.students.importStudents')}</h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.import.subtitle')}</p>
        </div>
        <StepStrip step={step} t={t} />
      </div>

      {step === 'choose' && (
        <div className="mt-5 flex flex-col gap-4">
          <div role="radiogroup" aria-label={t('school.students.import.sourceLabel')} className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(['template', ...(offersRegister ? ['register' as const] : []), 'other'] as Source[]).map((s) => {
              const off = s === 'register' && !registerReady
              const Icon = s === 'template' ? FileSpreadsheet : s === 'register' ? Landmark : Table2
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={source === s}
                  disabled={off}
                  onClick={() => choose(s)}
                  className={cn('flex flex-col gap-2 rounded-2xl border-2 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-60', source === s ? 'border-[rgb(var(--tint))] bg-[rgb(var(--background-secondary))]' : 'border-transparent bg-[rgb(var(--background-secondary))] hover:border-[rgb(var(--border-primary)/0.5)]')}
                >
                  <span className={cn('grid h-9 w-9 place-items-center rounded-xl text-[rgb(var(--action-primary-fg))]', SOURCE_HUE[s][1])} aria-hidden="true"><Icon className="h-5 w-5" /></span>
                  <b className="text-base font-bold text-[rgb(var(--text-primary))]">{t(`school.students.import.source.${s}`)}</b>
                  <span className="text-sm text-[rgb(var(--text-secondary))]">{off ? t('school.students.import.source.registerNeedsCode') : t(`school.students.import.source.${s}Body`)}</span>
                </button>
              )
            })}
          </div>
          {source && (
            <div className={cn('flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3', SOURCE_HUE[source][0])}>
              <span className="min-w-0 flex-1 text-sm font-semibold">{t(`school.students.import.pick.${source}`)}</span>
              {source === 'template' && (
                <Button variant="outline" onClick={downloadTemplate}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t('school.students.import.downloadTemplate')}
                </Button>
              )}
              <input ref={fileInput} type="file" hidden accept=".csv,.xlsx,.xls" onChange={(e) => onFile(e.target.files?.[0])} aria-label={t('school.students.import.chooseFile')} data-testid="import-file" />
              <Button onClick={() => fileInput.current?.click()} disabled={reading}>
                {reading ? t('school.students.import.reading') : t('school.students.import.chooseFile')}
              </Button>
            </div>
          )}
          {error && <p role="alert" className="rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{error}</p>}
          {perms.create && <RecentImports jobs={recent.data?.items} failed={recent.isError} onRetry={() => void recent.refetch()} t={t} locale={locale} />}
        </div>
      )}

      {(step === 'match' || step === 'check') && (
        <FileBar
          t={t}
          name={sheet?.name ?? register?.fileName ?? ''}
          rows={sheet?.cells.length ?? register?.rowCount ?? 0}
          matched={matches ? IMPORT_FIELDS.filter((f) => matches[f] !== null).length : register?.mappedColumns.length ?? 0}
          left={sheet && matches ? sheet.headers.filter((h, i) => h && !IMPORT_FIELDS.some((f) => matches[f] === i)) : register?.extraColumns ?? []}
          saved={fromSaved}
          onChange={matches && step === 'check' ? () => setStep('match') : undefined}
          onAnother={reset}
        />
      )}

      {step === 'match' && source === 'register' && register && (
        <p role="alert" className="mt-4 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('school.students.import.registerMissing', { columns: register.missingRequired.join(', ') })}
        </p>
      )}

      {step === 'match' && sheet && matches && (
        <section aria-labelledby="imp-match-h" className="mt-4 rounded-2xl bg-[rgb(var(--background-secondary))] p-5">
          <h2 id="imp-match-h" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.students.import.matchTitle')}</h2>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.import.matchBody')}</p>
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
            {IMPORT_FIELDS.map((f) => {
              const needed = missing.includes(f)
              return (
                <div key={f} className="flex items-center gap-3">
                  <span className="w-40 flex-none text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {fieldLabels[f]}
                    {needed && <span className="ml-1.5 text-xs font-bold text-[rgb(var(--state-danger-fg))]">{t('school.students.import.needed')}</span>}
                  </span>
                  <Select
                    className="min-w-0 flex-1"
                    value={matches[f] === null ? 'none' : String(matches[f])}
                    onChange={(v) => setMatches({ ...matches, [f]: v === null || v === 'none' ? null : Number(v) })}
                    aria-label={t('school.students.import.columnFor', { field: fieldLabels[f] })}
                    options={[{ value: 'none', label: t('school.students.import.notInFile') }, ...sheet.headers.map((h, i) => ({ value: String(i), label: h || t('school.students.import.unnamed', { n: i + 1 }) }))]}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1 text-sm text-[rgb(var(--text-secondary))]">{missing.length ? t('school.students.import.stillNeeded', { fields: missing.map((f) => fieldLabels[f]).join(', ') }) : t('school.students.import.allMatched')}</span>
            {source && source !== 'register' && <Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} label={t('school.students.import.remember')} />}
            <Button disabled={missing.length > 0} onClick={checkMatched}>{t('school.students.import.checkRows')}</Button>
          </div>
        </section>
      )}

      {step === 'check' && (
        <div className="mt-4 flex flex-col gap-4">
          {mappingFailed && <InlineAlert variant="warning">{t('school.students.import.mappingNotSaved', { message: mappingFailed })}</InlineAlert>}
          {checkError ? (
            <InlineAlert variant="danger">
              <span className="flex flex-wrap items-center justify-between gap-3">
                {t('school.students.import.checkFailed', { message: checkError })}
                {sheet && matches && <Button variant="outline" size="sm" onClick={() => void check(sheet, matches, enrollYear)}>{t('school.students.import.checkAgain')}</Button>}
              </span>
            </InlineAlert>
          ) : source !== 'register' && !dry ? (
            <p className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-6 text-center text-sm text-[rgb(var(--text-secondary))]" aria-live="polite" aria-busy="true">
              {t('school.students.import.checking', { count: read.length })}
            </p>
          ) : (
            <>
              <div role="group" aria-label={t('school.students.import.summary')} className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {ROW_KINDS.filter((k) => k !== 'update' || counts.update > 0).map((k) => (
                  <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)} className={cn('flex flex-col gap-1 rounded-2xl border-2 bg-[rgb(var(--background-secondary))] px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', filter === k ? 'border-[rgb(var(--tint))]' : 'border-transparent')}>
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                      <i className={cn('block h-2 w-2 rounded-full', KIND_DOT[k])} aria-hidden="true" />
                      {t(`school.students.import.kind.${k}`)}
                    </span>
                    <b className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{counts[k]}</b>
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`school.students.import.kindCap.${k}`)}</span>
                    <span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{filter === k ? t('school.students.import.showAll') : t('school.students.import.showThese')}</span>
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl bg-[rgb(var(--background-secondary))]">
                <Table className="w-full text-sm" aria-label={filter ? t('school.students.import.rowsOf', { kind: t(`school.students.import.kind.${filter}`) }) : t('school.students.import.rowsAll')}>
                  <TableHeader>
                    <TableRow className="border-b border-[rgb(var(--border-secondary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                      {(['row', 'student', 'born', 'grade', 'guardian', 'will'] as const).map((c) => (
                        <TableHead key={c} scope="col" className="px-4 py-2.5">{t(`school.students.import.col.${c}`)}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((r) => (
                      <TableRow key={r.row} className="border-b border-[rgb(var(--border-secondary))] last:border-0">
                        <TableCell className="px-4 py-2.5 tabular-nums text-[rgb(var(--text-tertiary))]">{r.row}</TableCell>
                        <TableCell className="px-4 py-2.5">
                          <span className="flex flex-col">
                            <b className="font-semibold text-[rgb(var(--text-primary))]">{r.name || t('school.students.import.blankRow')}</b>
                            {r.kind !== 'skip' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{r.reportingId ? t('school.students.import.reportingId', { id: r.reportingId }) : t('school.students.import.noReportingId')}</span>}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-2.5">
                          {r.dateOfBirth ? (
                            <span className="flex flex-col">
                              <span className="text-[rgb(var(--text-primary))]">{longDate(r.dateOfBirth, calendarSystem)}</span>
                              {calendarSystem === 'bikram_sambat' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{longDate(r.dateOfBirth, 'gregorian')}</span>}
                            </span>
                          ) : (
                            <span className="text-[rgb(var(--text-tertiary))]">{r.dateRaw || '—'}</span>
                          )}
                        </TableCell>
                        <TableCell className="px-4 py-2.5">{r.gradeLevel ? gradeName(r.gradeLevel, t) : <span className="text-[rgb(var(--state-danger-fg))]">{r.gradeRaw || '—'}</span>}</TableCell>
                        <TableCell className="px-4 py-2.5 text-[rgb(var(--text-secondary))]">{r.guardian || '—'}</TableCell>
                        <TableCell className="px-4 py-2.5">
                          <span className="flex flex-col gap-1">
                            <span className={cn('inline-flex h-6 w-fit items-center rounded-full px-2.5 text-xs font-bold', KIND_PILL[r.kind])}>{t(`school.students.import.kind.${r.kind}`)}</span>
                            {r.notes.length > 0 && !(r.kind === 'skip' && r.notes[0].key === 'empty') && <span className="text-xs text-[rgb(var(--text-secondary))]">{notesText(r)}</span>}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3">
            {year && (
              <Checkbox checked={admit} onChange={(e) => toggleAdmit(e.target.checked)} label={t('school.students.import.admit', { year: yearName })} />
            )}
            <span className="flex-1" />
            {counts.fix > 0 && (
              <Button variant="outline" onClick={downloadFixes}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('school.students.import.downloadFixes', { count: counts.fix })}
              </Button>
            )}
            <Button disabled={toImport === 0 || !perms.create || dryRun.isPending || !!checkError} onClick={runImport}>
              {t('school.students.import.importN', { count: toImport })}
            </Button>
          </div>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">
            {t('school.students.import.returningNote')}
            {source !== 'register' && background && ` ${t('school.students.import.backgroundNote')}`}
          </p>
        </div>
      )}

      {step === 'import' && (
        <section aria-labelledby="imp-run-h" className="mt-5 flex flex-col gap-4 rounded-2xl bg-[rgb(var(--background-secondary))] p-5" aria-live="polite">
          <h2 id="imp-run-h" className="text-base font-bold text-[rgb(var(--text-primary))]">{finished ? t('school.students.import.doneTitle') : t('school.students.import.running')}</h2>
          {!finished && runningJob && <Progress done={runningJob.done} total={runningJob.total} label={t('school.students.import.progress')} />}
          {!finished && genericJob.isError && (
            <InlineAlert variant="warning">
              <span className="flex flex-wrap items-center justify-between gap-3">
                {t('school.students.import.jobUnreadable')}
                <Button variant="outline" size="sm" onClick={() => void genericJob.refetch()}>{t('school.students.import.checkAgain')}</Button>
              </span>
            </InlineAlert>
          )}
          {finished && source === 'register' && job.data && (
            <Results t={t}>
              {job.data.status === 'failed' && <li className="text-[rgb(var(--state-danger-fg))]">{t('school.students.import.jobFailed', { error: job.data.error ?? '' })}</li>}
              <li>{t('school.students.import.added', { count: job.data.studentsCreated })}</li>
              {job.data.studentsEnrolled > 0 && <li>{t('school.students.import.enrolled', { count: job.data.studentsEnrolled, year: yearName })}</li>}
              {job.data.skipped > 0 && <li>{t('school.students.import.leftAlone', { count: job.data.skipped })}</li>}
              {job.data.failed > 0 && <li>{t('school.students.import.failed', { count: job.data.failed })}</li>}
            </Results>
          )}
          {finished && source !== 'register' && (result || genericJob.data) && (
            <GenericResults
              t={t}
              year={yearName}
              outcome={result ? { added: result.imported, enrolled: result.enrolled, skipped: result.counts.skip, failed: result.counts.fix } : jobOutcome(genericJob.data as GenericImportJob)}
              jobError={genericJob.data?.status === 'failed' ? genericJob.data.error ?? '' : null}
              truncated={!!genericJob.data?.rowOutcomesTruncated}
              fixes={fixRows(result ? result.rows : genericJob.data?.rowOutcomes).map((r) => ({ row: r.row, text: notesText(r) }))}
            />
          )}
          {finished && (
            <div className="flex flex-wrap gap-2">
              <Link to="/students" search={{} as never} className="inline-flex h-10 items-center rounded-xl bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))]">{t('school.students.import.viewStudents')}</Link>
              <Link to="/students" search={{ tab: 'families' } as never} className="inline-flex h-10 items-center rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 text-sm font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.students.import.reviewSiblings')}</Link>
              <Button variant="outline" onClick={another}>{t('school.students.import.another')}</Button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function jobOutcome(job: GenericImportJob) {
  return { added: job.studentsCreated, enrolled: job.studentsEnrolled, skipped: job.skipped, failed: job.failed }
}

function GenericResults({ t, year, outcome, jobError, truncated, fixes }: { t: Translate; year: string; outcome: { added: number; enrolled: number; skipped: number; failed: number }; jobError: string | null; truncated: boolean; fixes: { row: number; text: string }[] }) {
  return (
    <Results t={t}>
      {jobError !== null && <li className="text-[rgb(var(--state-danger-fg))]">{t('school.students.import.jobFailed', { error: jobError })}</li>}
      <li>{t('school.students.import.added', { count: outcome.added })}</li>
      {outcome.enrolled > 0 && <li>{t('school.students.import.enrolled', { count: outcome.enrolled, year })}</li>}
      {outcome.skipped > 0 && <li>{t('school.students.import.leftAlone', { count: outcome.skipped })}</li>}
      {outcome.failed > 0 && <li>{t('school.students.import.failed', { count: outcome.failed })}</li>}
      {fixes.slice(0, 10).map((f) => (
        <li key={f.row} className="text-xs text-[rgb(var(--text-secondary))]">{t('school.students.import.rowError', { row: f.row, message: f.text })}</li>
      ))}
      {truncated && <li className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.import.truncated')}</li>}
    </Results>
  )
}

function RecentImports({ jobs, failed, onRetry, t, locale }: { jobs?: GenericImportJob[]; failed: boolean; onRetry: () => void; t: Translate; locale: string }) {
  if (failed) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
        {t('school.students.import.recent.failed')}
        <Button variant="link" size="sm" className="h-auto px-0" onClick={onRetry}>{t('school.students.import.checkAgain')}</Button>
      </p>
    )
  }
  if (!jobs?.length) return null
  return (
    <section aria-labelledby="imp-recent-h" className="flex flex-col gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
      <h2 id="imp-recent-h" className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('school.students.import.recent.title')}</h2>
      <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))]">
        {jobs.map((j) => {
          const when = schoolDateParts(j.createdAt, 'medium', { secondary: true, language: locale })
          return (
            <li key={j.jobId} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[rgb(var(--text-primary))]">{when?.primary ?? '—'}</span>
                {when?.secondary && <span className="text-xs text-[rgb(var(--text-tertiary))]">{when.secondary}</span>}
              </span>
              <span className="text-[rgb(var(--text-secondary))]">{t('school.students.import.fileRows', { count: j.totalRows })}</span>
              {j.status === 'succeeded' && <span className="text-[rgb(var(--text-secondary))]">{t('school.students.import.added', { count: j.studentsCreated })}</span>}
              <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', JOB_PILL[j.status])}>{t(`school.students.import.recent.status.${j.status}`)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function FileBar({ t, name, rows, matched, left, saved, onChange, onAnother }: { t: Translate; name: string; rows: number; matched: number; left: readonly string[]; saved: boolean; onChange?: () => void; onAnother: () => void }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm">
      <FileSpreadsheet className="h-5 w-5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="text-[rgb(var(--text-primary))]">{name}</b>
        <span className="text-[rgb(var(--text-secondary))]"> · {t('school.students.import.fileRows', { count: rows })} · {t('school.students.import.fileMatched', { count: matched })}</span>
        {left.length > 0 && <span className="text-[rgb(var(--text-secondary))]"> · {t('school.students.import.fileLeft', { count: left.length, columns: left.join(', ') })}</span>}
        {saved && <span className="text-[rgb(var(--text-secondary))]"> · {t('school.students.import.fromSaved')}</span>}
      </span>
      {onChange && <Button size="sm" variant="ghost" onClick={onChange}>{t('school.students.import.changeMatches')}</Button>}
      <Button size="sm" variant="outline" onClick={onAnother}>{t('school.students.import.chooseAnother')}</Button>
    </div>
  )
}

function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="flex flex-col gap-1.5">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
        <span className="block h-full rounded-full bg-[rgb(var(--tint))] transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{done} / {total}</span>
    </div>
  )
}

function Results({ t, children }: { t: Translate; children: ReactNode }) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm text-[rgb(var(--text-primary))]" aria-label={t('school.students.import.doneTitle')}>
      {children}
    </ul>
  )
}
