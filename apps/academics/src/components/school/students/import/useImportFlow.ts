/**
 * The import's state, step by step: what was brought, how its columns match,
 * the dry run with the answers and fixes applied, and the background job.
 * Nothing is written before Add. A school register from IEMIS (PABSON) goes
 * through the register import instead, which has no undo.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { readApiError } from '@edforge/api-client/errors'
import { GENERIC_IMPORT_MAX_ROWS, type GenericImportResult, type ImportMapping } from '../../../../types/wave1'
import {
  checkCounts,
  fileRows,
  guessMatches,
  mappingColumns,
  mappingSource,
  missingRequired,
  outcomesByRow,
  questionsOf,
  rowsToFix,
  sameColumns,
  savedMatches,
  sentRows,
  staffColumns,
  type Answers,
  type Edits,
  type FixColumn,
  type ImportClass,
  type ImportField,
  type Matches,
  type Question,
  type SentRow,
} from '../../../../lib/school/import'
import { FileReadError, joinTabs, readPasted, readWorkbook, type ReadProblem, type SheetTab } from '../../../../lib/school/import-file'
import { iemisRows } from '../../../students/iemis/iemis-parser'
import type { IemisImportResult, IemisParseResult, IemisRow } from '../../../students/iemis/iemis-import.types'
import {
  useImportMappings,
  useIemisImportJob,
  usePreviewIemisImport,
  usePreviewStudentImport,
  useSaveImportMapping,
  useStartIemisImport,
  useStartStudentImport,
  useStudentImportJob,
  useStudentImportJobs,
  useUndoStudentImport,
} from '../../../../hooks/useStudents'

export type Stage = 'bring' | 'tabs' | 'waiting' | 'wrong' | 'match' | 'check' | 'add'

export type BringError = { problem: ReadProblem | 'tooMany' | 'paste'; file: string; rows?: number }

export interface FlowContext {
  schoolId: string
  yearId: string | null
  grades: readonly string[]
  classes: readonly ImportClass[]
  today: string
  fieldLabels: Record<ImportField, string>
  registerOn: boolean
  online: boolean
  enabled: boolean
}

interface Brought {
  name: string
  sheet: SheetTab
  tabCount?: number
}

interface DryRun {
  result: GenericImportResult
  sent: SentRow[]
  /** The rows and answers this result checked: Add needs it to equal what would be sent now. */
  key: string
}

interface Register {
  parsed: IemisParseResult
  preview: IemisImportResult | null
  /** The rows the preview checked, and their key. */
  checkedRows: IemisRow[]
  previewKey: string | null
  error: string | null
}

const DRY_DELAY = 350

export function useImportFlow(ctx: FlowContext) {
  const { schoolId, yearId } = ctx
  const mappings = useImportMappings(schoolId, ctx.enabled)
  const saveMapping = useSaveImportMapping(schoolId)
  const dryRunCall = usePreviewStudentImport()
  const start = useStartStudentImport()
  const undo = useUndoStudentImport(schoolId)
  const latest = useStudentImportJobs(schoolId, 1, ctx.enabled)
  const registerPreview = usePreviewIemisImport()
  const registerStart = useStartIemisImport()

  const [stage, setStage] = useState<Stage>('bring')
  const [reading, setReading] = useState(false)
  const [readingName, setReadingName] = useState<string | null>(null)
  const [bringError, setBringError] = useState<BringError | null>(null)
  const [tabs, setTabs] = useState<{ name: string; tabs: SheetTab[] } | null>(null)
  const [file, setFile] = useState<Brought | null>(null)
  const [wrong, setWrong] = useState<string[] | null>(null)
  const [matches, setMatches] = useState<Matches | null>(null)
  const [saved, setSaved] = useState<ImportMapping | null>(null)
  const [mappingFailed, setMappingFailed] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Answers>({})
  const [edits, setEdits] = useState<Edits>({})
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set())
  const [dry, setDry] = useState<DryRun | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [asked, setAsked] = useState<Question[]>([])
  const [jobId, setJobId] = useState<string | null>(null)
  const [jobSent, setJobSent] = useState<SentRow[]>([])
  const [startError, setStartError] = useState<string | null>(null)
  const [register, setRegister] = useState<Register | null>(null)
  const [registerJobId, setRegisterJobId] = useState<string | null>(null)
  const job = useStudentImportJob(schoolId, jobId)
  const registerJob = useIemisImportJob(registerJobId)

  const rows = useMemo(() => (file && matches ? fileRows(file.sheet, matches) : []), [file, matches])
  const readCtx = useMemo(() => ({ grades: ctx.grades, classes: ctx.classes, today: ctx.today }), [ctx.grades, ctx.classes, ctx.today])
  const sent = useMemo(() => sentRows(rows, readCtx, { answers, edits, leftOut }), [rows, readCtx, answers, edits, leftOut])
  const sentKey = useMemo(() => JSON.stringify(sent.map((s) => [s.row, s.body])), [sent])

  const clearCheck = () => {
    setAnswers({})
    setEdits({})
    setLeftOut(new Set())
    setDry(null)
    setCheckError(null)
    setAsked([])
  }

  const reset = useCallback(() => {
    setStage('bring')
    setTabs(null)
    setFile(null)
    setWrong(null)
    setMatches(null)
    setSaved(null)
    setMappingFailed(null)
    setRegister(null)
    setAnswers({})
    setEdits({})
    setLeftOut(new Set())
    setDry(null)
    setCheckError(null)
    setAsked([])
  }, [])

  /** A list to work on: a register goes to its own check; anything else to Match, or straight on when the columns are known. */
  const take = (brought: Brought) => {
    setBringError(null)
    setTabs(null)
    clearCheck()
    const nonEmpty = brought.sheet.cells.filter((r) => r.some((c) => String(c ?? '').trim() !== '')).length
    if (nonEmpty > GENERIC_IMPORT_MAX_ROWS) {
      setBringError({ problem: 'tooMany', file: brought.name, rows: nonEmpty })
      setStage('bring')
      return
    }
    setFile(brought)
    if (ctx.registerOn) {
      const parsed = iemisRows(brought.name, brought.sheet.headers, brought.sheet.cells)
      if (parsed.missingRequired.length === 0) {
        setRegister({ parsed, preview: null, checkedRows: [], previewKey: null, error: null })
        setMatches(null)
        setStage(ctx.online ? 'check' : 'waiting')
        return
      }
    }
    setRegister(null)
    const known = sameColumns(brought.sheet.headers, mappings.data?.items ?? [])
    const m = known ? savedMatches(brought.sheet.headers, known.columns, ctx.fieldLabels) : guessMatches(brought.sheet.headers, ctx.fieldLabels)
    setSaved(known)
    setMatches(m)
    const staff = staffColumns(brought.sheet.headers, m)
    setWrong(staff)
    setStage(!ctx.online ? 'waiting' : staff ? 'wrong' : 'match')
  }

  const bringFile = async (f: File) => {
    setReading(true)
    setReadingName(f.name)
    setBringError(null)
    try {
      const all = await readWorkbook(f)
      if (all.length > 1) {
        setTabs({ name: f.name, tabs: all })
        setStage('tabs')
      } else take({ name: f.name, sheet: all[0] })
    } catch (err) {
      setBringError({ problem: err instanceof FileReadError ? err.problem : 'format', file: f.name })
    } finally {
      setReading(false)
    }
  }

  const bringPasted = (text: string, name: string) => {
    try {
      take({ name, sheet: readPasted(text) })
    } catch {
      setBringError({ problem: 'paste', file: name })
    }
  }

  const pickTab = (id: string) => {
    if (!tabs) return
    const tab = id === '*' ? joinTabs(tabs.tabs) : tabs.tabs.find((t) => t.name === id)
    if (tab) take({ name: tabs.name, sheet: tab, tabCount: tabs.tabs.length })
  }

  useEffect(() => {
    if (stage !== 'waiting' || !ctx.online) return
    setStage(register ? 'check' : wrong ? 'wrong' : 'match')
  }, [stage, ctx.online, register, wrong])

  const carryOnWrong = () => setStage('match')

  const changeMatches = (next: Matches) => {
    setMatches(next)
    setSaved(null)
  }

  const goCheck = () => {
    if (!file || !matches || missingRequired(matches).length) return
    const columns = mappingColumns(file.sheet.headers, matches)
    setMappingFailed(null)
    if (Object.keys(columns).length) {
      saveMapping.mutate({ source: mappingSource(file.sheet.headers), body: { label: file.name.slice(0, 80) || undefined, columns } }, { onError: (err) => setMappingFailed(readApiError(err).message) })
    }
    clearCheck()
    setStage('check')
  }

  // The dry run, again whenever an answer, a fix or a left-out row changes what is sent.
  const ask = useRef(0)
  const runDry = useCallback(() => {
    if (!sent.length) return
    const n = ++ask.current
    setCheckError(null)
    dryRunCall
      .mutateAsync({ students: sent.map((s) => s.body), schoolId, ...(yearId && { enrollInAcademicYearId: yearId }) })
      .then((result) => n === ask.current && setDry({ result, sent, key: sentKey }))
      .catch((err) => n === ask.current && setCheckError(readApiError(err).message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent, sentKey, schoolId, yearId])
  useEffect(() => {
    if (stage !== 'check' || register) return
    const timer = setTimeout(runDry, dry ? DRY_DELAY : 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, register, runDry])

  const byRow = useMemo(() => (dry ? outcomesByRow(dry.sent, dry.result.rows) : new Map()), [dry])
  useEffect(() => {
    if (!dry) return
    const now = questionsOf(dry.sent, byRow)
    const current = new Map(now.map((q) => [q.id, q]))
    setAsked((before) => {
      const kept = before.filter((q) => answers[q.id] !== undefined || current.has(q.id)).map((q) => (answers[q.id] === undefined ? (current.get(q.id) ?? q) : q))
      const seen = new Set(kept.map((q) => q.id))
      return [...kept, ...now.filter((q) => !seen.has(q.id))]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dry, byRow])

  const fixes = useMemo(() => (dry ? rowsToFix(dry.sent, byRow) : []), [dry, byRow])
  const counts = dry ? checkCounts(rows.length, dry.result.rows) : null
  const openQuestions = asked.filter((q) => answers[q.id] === undefined).length

  const answer = (id: string, option: string) => setAnswers((a) => ({ ...a, [id]: option }))
  const fix = (row: number, column: string, value: string) => setEdits((e) => ({ ...e, [row]: { ...e[row], [column as FixColumn]: value } }))
  const leaveOut = (row: number) => setLeftOut((s) => new Set([...s, row]))
  const leaveAllOut = () => setLeftOut((s) => new Set([...s, ...fixes.map((f) => f.row)]))

  // The register's own dry run.
  const registerRows = useMemo(() => (register ? register.parsed.rows.map((r, i) => ({ row: i + 2, data: applyRegisterEdits(r, edits[i + 2]) })).filter((r) => !leftOut.has(r.row)) : []), [register, edits, leftOut])
  const registerKey = useMemo(() => JSON.stringify(registerRows.map((r) => [r.row, r.data])), [registerRows])
  const [registerAgain, setRegisterAgain] = useState(0)
  useEffect(() => {
    if (stage !== 'check' || !register) return
    let live = true
    const students = registerRows.map((r) => r.data)
    const key = registerKey
    const timer = setTimeout(() => {
      registerPreview
        .mutateAsync({ students, schoolId })
        .then((preview) => live && setRegister((x) => (x ? { ...x, preview, checkedRows: students, previewKey: key, error: null } : x)))
        .catch((err) => live && setRegister((x) => (x ? { ...x, error: readApiError(err).message } : x)))
    }, register.preview ? DRY_DELAY : 0)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, registerKey, schoolId, registerAgain])

  // Add waits for a passed check of exactly the rows and answers it would send: a pending, failed or older check blocks it.
  const checked = register
    ? !!register.preview && register.previewKey === registerKey && !register.error && !registerPreview.isPending
    : !!dry && dry.key === sentKey && !checkError && !dryRunCall.isPending

  const add = async (only?: readonly number[]) => {
    setStartError(null)
    if (register) {
      if (!checked) return
      try {
        const ack = await registerStart.mutateAsync({ students: register.checkedRows, schoolId, ...(yearId && { enrollInAcademicYearId: yearId }) })
        setRegisterJobId(ack.jobId)
        setStage('add')
      } catch (err) {
        setStartError(readApiError(err).message)
      }
      return
    }
    if (!only && (!checked || !dry)) return
    const source = only ? jobSent.filter((s) => only.includes(s.row)) : (dry?.sent ?? [])
    if (!source.length) return
    try {
      const ack = await start.mutateAsync({ students: source.map((s) => s.body), schoolId, ...(yearId && { enrollInAcademicYearId: yearId }) })
      setJobSent(source)
      setJobId(ack.jobId)
      undo.reset()
      setStage('add')
    } catch (err) {
      setStartError(readApiError(err).message)
    }
  }

  // Coming back while a job still runs: show it.
  const resumed = useRef(false)
  useEffect(() => {
    const last = latest.data?.items?.[0]
    if (resumed.current || !last || stage !== 'bring' || jobId) return
    resumed.current = true
    if (last.status === 'queued' || last.status === 'running') {
      setJobId(last.jobId)
      setJobSent([])
      setStage('add')
    }
  }, [latest.data, stage, jobId])

  const another = () => {
    reset()
    setJobId(null)
    setJobSent([])
    setRegisterJobId(null)
    undo.reset()
    setStartError(null)
  }

  return {
    stage,
    registerOn: ctx.registerOn,
    reading,
    readingName,
    bringError,
    tabs,
    file,
    wrong,
    matches,
    saved,
    mappingFailed,
    mappingsLoading: mappings.isLoading,
    mappingsFailed: mappings.isError,
    retryMappings: () => void mappings.refetch(),
    rows,
    sent,
    dry,
    byRow,
    checked,
    checking: stage === 'check' && !checked && !(register ? register.error : checkError),
    checkError,
    retryCheck: register ? () => setRegisterAgain((n) => n + 1) : runDry,
    asked,
    answers,
    openQuestions,
    fixes,
    edits,
    leftOut,
    counts,
    register,
    registerRows,
    registerJob,
    job,
    jobId,
    jobSent,
    starting: start.isPending || registerStart.isPending,
    startError,
    undo,
    bringFile,
    bringPasted,
    pickTab,
    carryOnWrong,
    changeMatches,
    goCheck,
    answer,
    fix,
    leaveOut,
    leaveAllOut,
    add,
    reset,
    another,
  }
}

export type ImportFlow = ReturnType<typeof useImportFlow>

export const REGISTER_COLUMN: Record<FixColumn, keyof IemisRow> = {
  name: 'FullName',
  gradeLevel: 'CurrentClass',
  dateOfBirth: 'DOB',
  gender: 'Gender',
  guardianPhone: 'Guardian Contact Number',
}

function applyRegisterEdits(row: IemisRow, edit: Edits[number] | undefined): IemisRow {
  if (!edit) return row
  const out = { ...row }
  for (const [column, value] of Object.entries(edit)) if (value !== undefined) out[REGISTER_COLUMN[column as FixColumn]] = value
  return out
}
