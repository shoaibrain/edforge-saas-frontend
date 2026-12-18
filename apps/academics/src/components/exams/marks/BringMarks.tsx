/**
 * Bring marks in from a spreadsheet (AC-10, `classes/marks-bring.html`),
 * on the SK-4 kit: Bring (choose the file, or download this class's sheet to
 * fill), Match (each column and the part it fills), Check (how many come in,
 * marks that differ from the ledger, rows to fix or leave out), Add. Adding
 * puts the marks in the ledger as if typed: they are kept on the device and
 * sent the usual way, so nothing is written until then.
 *
 * Reading a photo of the mark slip (MK-13, Bedrock) and printing a blank slip
 * are not served, so not offered.
 */
import { useMemo, useRef, useState } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import {
  AddResult,
  BringSourceList,
  BringWaiting,
  Button,
  CheckClear,
  CheckCounts,
  CheckQuestions,
  ImportNotice,
  ImportStepFrame,
  MatchColumns,
  RowFixes,
  useImportSteps,
  type RowFix,
} from '@edforge/ui'
import { guessColumns, matchRows, readSheetRows, type SheetColumns, type SheetRow } from '../../../lib/exams/mark-sheet-read'
import type { LedgerPart, LedgerRow } from './ledger-model'

type Step = 'bring' | 'match' | 'check' | 'add'

interface BringWords {
  t: (key: string, o?: Record<string, unknown>) => string
  num: (v: number) => string
}

interface Props {
  rows: readonly LedgerRow[]
  parts: readonly LedgerPart[]
  className: string
  w: BringWords
  onDownload: () => void
  /** Puts each row's marks in the ledger; blank cells leave the ledger's mark as it is. */
  onApply: (marks: ReadonlyArray<{ id: string; values: Record<string, string> }>) => void
  onClose: () => void
}

export function BringMarks({ rows, parts, className, w, onDownload, onApply, onClose }: Props) {
  const steps = useImportSteps()
  const input = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>('bring')
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [cols, setCols] = useState<SheetColumns | null>(null)
  const [fixes, setFixes] = useState<Record<number, Record<string, string>>>({})
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set())
  const [differ, setDiffer] = useState<'sheet' | 'ledger' | undefined>(undefined)
  const [added, setAdded] = useState(0)

  const roster = useMemo(() => rows.map((r) => ({ id: r.id, name: r.name, number: r.number })), [rows])
  const sheetParts = useMemo(() => parts.map((p) => ({ code: p.code, label: p.label, full: p.full })), [parts])
  const words = { name: [w.t('sheetStudent'), 'name', 'student', 'नाम', 'विद्यार्थी'], number: [w.t('sheetNumber'), 'student number', 'student no', 'number', 'विद्यार्थी नं'] }

  const take = async (picked: File | undefined) => {
    if (!picked) return
    setFailed(false)
    setReading(picked.name)
    try {
      const read = await readSheetRows(picked)
      if (read.length < 2) throw new Error('empty')
      setFile({ name: picked.name, rows: read })
      setCols(guessColumns(read[0] ?? [], sheetParts, words))
      setFixes({})
      setLeftOut(new Set())
      setDiffer(undefined)
      setStep('match')
    } catch {
      setFailed(true)
    } finally {
      setReading(null)
    }
  }

  const matched: SheetRow[] = useMemo(() => {
    if (!file || !cols) return []
    const fixed = file.rows.map((r, i) => {
      const f = fixes[i + 1]
      if (!f) return r
      const copy = [...r]
      for (const [code, v] of Object.entries(f)) {
        const at = cols.parts[code]
        if (at != null) copy[at] = v
      }
      return copy
    })
    return matchRows(fixed, cols, roster, sheetParts)
  }, [file, cols, fixes, roster, sheetParts])

  const ledgerText = (id: string, code: string) => rows.find((r) => r.id === id)?.cells.find((c) => c.code === code)?.text ?? ''
  const kept = matched.filter((r) => !leftOut.has(r.rowNumber))
  const good = kept.filter((r) => r.id && !r.problem && parts.some((p) => r.values[p.code]))
  const changes = good.filter((r) => parts.some((p) => r.values[p.code] && r.values[p.code] !== ledgerText(r.id as string, p.code)))
  const differs = changes.filter((r) => parts.some((p) => r.values[p.code] && ledgerText(r.id as string, p.code)))
  const fresh = changes.filter((r) => !differs.includes(r))
  const same = good.length - changes.length
  const problems = kept.filter((r) => r.problem)
  const coming = differ === 'ledger' ? fresh : changes

  const fixColumns = [{ id: 'name', label: w.t('sheetStudent') }, ...parts.map((p) => ({ id: p.code, label: `${p.label} /${w.num(p.full)}` }))]
  const fixRows: RowFix[] = problems.map((r) => ({
    rowNumber: r.rowNumber,
    cells: { name: r.name || r.number, ...r.values },
    problem: {
      columnId: r.problem!.code,
      message:
        r.problem!.kind === 'unmatched'
          ? w.t('unmatched', { class: className })
          : r.problem!.kind === 'twice'
            ? w.t('twice')
            : r.problem!.kind === 'over'
              ? w.t('over', { part: parts.find((p) => p.code === r.problem!.code)?.label ?? '', full: w.num(parts.find((p) => p.code === r.problem!.code)?.full ?? 0) })
              : w.t('half'),
    },
  }))

  const add = () => {
    onApply(coming.map((r) => ({ id: r.id as string, values: r.values })))
    setAdded(coming.length)
    setStep('add')
  }

  const fieldOptions = [null, '__name', '__number', ...parts.map((p) => p.code)] as const
  const fieldLabel = (f: string | null) => (f === '__name' ? w.t('sheetStudent') : f === '__number' ? w.t('sheetNumber') : f ? (parts.find((p) => p.code === f)?.label ?? null) : null)
  const fieldAt = (i: number): string | null => {
    if (!cols) return null
    if (cols.name === i) return '__name'
    if (cols.number === i) return '__number'
    return Object.entries(cols.parts).find(([, at]) => at === i)?.[0] ?? null
  }
  const cycle = (i: number) => {
    if (!cols) return
    const now = fieldAt(i)
    const next = fieldOptions[(fieldOptions.indexOf(now as never) + 1) % fieldOptions.length] ?? null
    const out: SheetColumns = { name: cols.name === i ? null : cols.name, number: cols.number === i ? null : cols.number, parts: Object.fromEntries(Object.entries(cols.parts).map(([k, at]) => [k, at === i ? null : at])) }
    if (next === '__name') out.name = i
    else if (next === '__number') out.number = i
    else if (next) out.parts[next] = i
    setCols(out)
  }
  const header = file?.rows[0] ?? []
  const missing = cols ? (cols.name === null && cols.number === null) || parts.every((p) => cols.parts[p.code] == null) : true

  const body =
    step === 'bring' ? (
      reading ? (
        <BringWaiting fileName={reading} status={w.t('reading')} />
      ) : (
        <>
          <BringSourceList
            sources={[
              { id: 'sheet', icon: FileSpreadsheet, title: w.t('sourceSheet'), description: w.t('sourceSheetHint'), onSelect: () => input.current?.click() },
              { id: 'download', icon: Download, title: w.t('sourceDownload'), description: w.t('sourceDownloadHint'), onSelect: onDownload },
            ]}
            note={w.t('sourceNote')}
          />
          {failed && <ImportNotice tone="warning">{w.t('unreadable')}</ImportNotice>}
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-hidden="true" tabIndex={-1} onChange={(e) => void take(e.target.files?.[0])} />
        </>
      )
    ) : step === 'match' ? (
      <>
        <p className="m-0 mx-1 text-base text-text-primary">{w.t('matchLead', { file: file?.name ?? '' })}</p>
        <MatchColumns
          columns={header.map((h, i) => ({
            sourceColumn: h || w.t('column', { n: w.num(i + 1) }),
            samples: (file?.rows.slice(1, 4) ?? []).map((r) => r[i] ?? '').filter(Boolean).join(', '),
            field: fieldLabel(fieldAt(i)),
            onChange: () => cycle(i),
          }))}
        />
        {missing && <ImportNotice tone="warning">{w.t('matchMissing')}</ImportNotice>}
        <div className="flex gap-3">
          <Button onClick={() => setStep('check')} disabled={missing}>{w.t('next')}</Button>
          <Button variant="ghost" onClick={() => setStep('bring')}>{w.t('another')}</Button>
        </div>
      </>
    ) : step === 'check' ? (
      <>
        <CheckCounts ready={coming.length} total={matched.length} questions={differs.length && !differ ? 1 : 0} rowsToFix={problems.length} alreadyHere={same} />
        {differs.length > 0 && (
          <CheckQuestions
            questions={[
              {
                id: 'differ',
                title: w.t('differ', { count: differs.length, n: w.num(differs.length) }),
                detail: differs.slice(0, 3).map((r) => `${r.name}: ${parts.map((p) => ledgerText(r.id as string, p.code) || '–').join(' + ')} → ${parts.map((p) => r.values[p.code] || '–').join(' + ')}`).join(' · '),
                options: [
                  { id: 'sheet', label: w.t('useSheet') },
                  { id: 'ledger', label: w.t('keepLedger') },
                ],
                answer: differ,
              },
            ]}
            onAnswer={(_, id) => setDiffer(id as 'sheet' | 'ledger')}
          />
        )}
        {fixRows.length > 0 && (
          <RowFixes
            rows={fixRows}
            columns={fixColumns}
            onFix={(rowNumber, columnId, value) => setFixes((f) => ({ ...f, [rowNumber - 1]: { ...(f[rowNumber - 1] ?? {}), [columnId]: value } }))}
            onLeaveOut={(rowNumber) => setLeftOut((s) => new Set([...s, rowNumber]))}
            onLeaveAllOut={() => setLeftOut((s) => new Set([...s, ...problems.map((p) => p.rowNumber)]))}
          />
        )}
        {fixRows.length === 0 && (differs.length === 0 || differ) && <CheckClear title={w.t('clear', { count: coming.length, n: w.num(coming.length) })} detail={w.t('clearBody')} />}
        <div className="flex gap-3">
          <Button onClick={add} disabled={coming.length === 0 || (differs.length > 0 && !differ)}>{w.t('add', { count: coming.length, n: w.num(coming.length) })}</Button>
          <Button variant="ghost" onClick={() => setStep('match')}>{w.t('back')}</Button>
        </div>
      </>
    ) : (
      <AddResult title={w.t('added', { count: added, n: w.num(added) })} body={w.t('addedBody')} actions={[{ label: w.t('openLedger'), onSelect: onClose }]} />
    )

  return (
    <ImportStepFrame steps={steps} current={step}>
      {body}
    </ImportStepFrame>
  )
}
