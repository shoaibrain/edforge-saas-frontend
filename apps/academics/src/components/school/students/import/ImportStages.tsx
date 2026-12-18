import { useMemo, useState } from 'react'
import {
  BringDropZone,
  BringSheetPicker,
  BringWaiting,
  Button,
  CheckClear,
  CheckCounts,
  CheckQuestions,
  ImportFileFacts,
  ImportNotice,
  MatchColumns,
  Modal,
  NotBroughtIn,
  RowFixes,
  Textarea,
  cn,
  type CheckQuestionData,
  type RowFix,
  type RowFixColumn,
} from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { GENERIC_IMPORT_MAX_ROWS } from '../../../../types/wave1'
import {
  IMPORT_FIELDS,
  LEAVE,
  fieldOfColumn,
  guessMatches,
  missingRequired,
  placements,
  setColumnField,
  type FixColumn,
  type ImportField,
  type Question,
  type SentRow,
} from '../../../../lib/school/import'
import type { SheetTab } from '../../../../lib/school/import-file'
import { REGISTER_COLUMN, type ImportFlow } from './useImportFlow'
import { cellText, k, whyText, type ImportWords } from './words'

function samplesOf(tab: SheetTab, column: number): string {
  const seen: string[] = []
  for (const row of tab.cells) {
    const v = cellText(row[column])
    if (v && !seen.includes(v)) seen.push(v)
    if (seen.length === 3) break
  }
  return seen.length ? `${seen.join(', ')}…` : ''
}

function filledRows(tab: SheetTab): number {
  return tab.cells.filter((r) => r.some((c) => cellText(c) !== '')).length
}

// ---------------------------------------------------------------------------
// Bring

export function BringStage({ flow, w, templateClasses, onTemplate }: { flow: ImportFlow; w: ImportWords; templateClasses: number; onTemplate: () => void }) {
  const { t, n } = w
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const error = flow.bringError

  if (flow.stage === 'tabs' && flow.tabs) {
    const tabs = flow.tabs.tabs.map((tab) => {
      const m = guessMatches(tab.headers, w.fieldLabels)
      const col = m.fullName ?? m.firstName
      const sample = col === null ? '' : samplesOf(tab, col)
      return { id: tab.name, name: tab.name, rowCount: filledRows(tab), sample: sample || t(k('tabs.noNames')) }
    })
    return (
      <>
        <ImportFileFacts fileName={flow.tabs.name} tabCount={tabs.length} />
        <BringSheetPicker question={t(k('tabs.question'))} tabs={tabs} onPick={flow.pickTab} allTabs={{ label: t(k('tabs.all')), onSelect: () => flow.pickTab('*') }} />
      </>
    )
  }
  if (flow.stage === 'waiting' && flow.file) return <BringWaiting fileName={flow.file.name} status={t(k('waiting.status'))} note={t(k('waiting.note'))} />
  if (flow.stage === 'wrong' && flow.file && flow.wrong) {
    return (
      <>
        <ImportFileFacts fileName={flow.file.name} rowCount={filledRows(flow.file.sheet)} />
        <ImportNotice tone="warning" action={{ label: t(k('wrong.carryOn')), onSelect: flow.carryOnWrong }}>
          {t(k('wrong.body'), { columns: w.list(flow.wrong) })}
        </ImportNotice>
        <div>
          <Button variant="secondary" onClick={flow.another}>
            {t(k('wrong.another'))}
          </Button>
        </div>
      </>
    )
  }

  const usePaste = () => {
    flow.bringPasted(pasted, t(k('bring.pastedName')))
    setPasting(false)
    setPasted('')
  }
  return (
    <>
      {error && (
        <ImportNotice tone="warning">
          {error.problem === 'tooMany'
            ? t(k('cant.tooMany'), { file: error.file, rows: n(error.rows ?? 0), max: n(GENERIC_IMPORT_MAX_ROWS) })
            : t(k(`cant.${error.problem}`), { file: error.file })}
        </ImportNotice>
      )}
      {pasting ? (
        <section aria-labelledby="import-paste" className="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
          <h2 id="import-paste" className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">
            {t(k('bring.pasteTitle'))}
          </h2>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t(k('bring.pasteBody'))}</p>
          <Textarea aria-label={t(k('bring.pasteLabel'))} rows={6} value={pasted} onChange={(e) => setPasted(e.target.value)} autoFocus />
          <div className="flex flex-wrap gap-2">
            <Button onClick={usePaste} disabled={!pasted.trim()}>
              {t(k('bring.usePaste'))}
            </Button>
            <Button variant="ghost" onClick={() => setPasting(false)}>
              {t(k('bring.cancel'))}
            </Button>
          </div>
        </section>
      ) : (
        <BringDropZone
          title={t(k('bring.title'))}
          description={t(k(flow.registerOn ? 'bring.bodyRegister' : 'bring.body'))}
          accept=".xlsx,.xls,.csv"
          disabled={flow.reading}
          onFiles={(files) => files[0] && void flow.bringFile(files[0])}
          onPaste={() => setPasting(true)}
        />
      )}
      {flow.reading && flow.readingName && (
        <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {t(k('bring.reading'), { file: flow.readingName })}
        </p>
      )}
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
        {t(k('bring.templateLead'))}
        <button type="button" onClick={onTemplate} className="font-semibold text-[rgb(var(--tint-ink))] underline-offset-2 hover:underline">
          {t(k('bring.template'))}
        </button>
        {templateClasses > 0 ? t(k('bring.templateClasses'), { count: templateClasses, n: n(templateClasses) }) : t(k('bring.templateEnd'))}
      </p>
    </>
  )
}

// ---------------------------------------------------------------------------
// Match

export function MatchStage({ flow, w }: { flow: ImportFlow; w: ImportWords }) {
  const { t } = w
  const [picking, setPicking] = useState<number | null>(null)
  if (!flow.file || !flow.matches) return null
  const { sheet } = flow.file
  const matches = flow.matches
  const missing = missingRequired(matches)
  const missingNames = missing.map((f) => (f === 'name' ? t(k('match.name')) : w.fieldLabels[f]))
  const columns = sheet.headers.map((header, i) => {
    const field = fieldOfColumn(matches, i)
    return { sourceColumn: header || `${i + 1}`, samples: samplesOf(sheet, i), field: field ? w.fieldLabels[field] : null, onChange: () => setPicking(i) }
  })
  const pick = (field: ImportField | null) => {
    if (picking !== null) flow.changeMatches(setColumnField(matches, picking, field))
    setPicking(null)
  }
  const current = picking === null ? null : fieldOfColumn(matches, picking)
  return (
    <>
      <ImportFileFacts fileName={flow.file.name} rowCount={filledRows(sheet)} tabCount={flow.file.tabCount} />
      {flow.saved ? (
        <ImportNotice tone="neutral">{t(k('match.saved'), { date: formatSchoolDate(flow.saved.updatedAt, 'monthDay', { language: w.language }) })}</ImportNotice>
      ) : (
        <ImportNotice tone="neutral">{t(k('match.guessed'))}</ImportNotice>
      )}
      {missing.length > 0 && <ImportNotice tone="warning">{t(k('match.missing'), { fields: w.list(missingNames) })}</ImportNotice>}
      <MatchColumns columns={columns} />
      {picking !== null && (
        <Modal
          presentation="auto"
          open
          onClose={() => setPicking(null)}
          title={t(k('match.pick'), { column: columns[picking].sourceColumn })}
          description={columns[picking].samples ? t(k('match.pickBody'), { samples: columns[picking].samples }) : undefined}
          size="sm"
        >
          <ul role="list" className="m-0 flex list-none flex-col p-0">
            {[...IMPORT_FIELDS, null].map((field) => (
              <li key={field ?? 'none'}>
                <button
                  type="button"
                  aria-pressed={current === field}
                  onClick={() => pick(field)}
                  className={cn(
                    'flex min-h-11 w-full items-center rounded-[var(--radius-md)] px-3 text-start text-base text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-secondary))]',
                    current === field && 'font-semibold text-[rgb(var(--tint-ink))]',
                  )}
                >
                  {field ? w.fieldLabels[field] : t(k('match.notUsed'))}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------
// Check

function questionData(q: Question, w: ImportWords): CheckQuestionData {
  const { t, n } = w
  const leave = { id: LEAVE, label: t(k('q.leave'), { count: q.rows.length }) }
  switch (q.kind) {
    case 'class': {
      const inGrade = q.grade ? w.classes.filter((c) => c.grade === q.grade) : []
      const options = (inGrade.length ? inGrade : w.classes).map((c) => ({ id: c.sectionId, label: w.classLabel(c.grade, c.letter) }))
      return {
        id: q.id,
        title: t(k('q.classTitle'), { count: q.rows.length, n: n(q.rows.length), value: q.raw }),
        detail: q.grade && inGrade.length ? t(k('q.classInGrade'), { value: q.raw, grade: w.gradeLabel(q.grade), classes: w.list(options.map((o) => o.label)) }) : t(k('q.classNone'), { value: q.raw }),
        options: [...options, leave],
      }
    }
    case 'gender':
      return {
        id: q.id,
        title: t(k('q.genderTitle'), { count: q.rows.length, n: n(q.rows.length), value: q.raw }),
        options: [
          { id: 'female', label: t(k('q.girl')) },
          { id: 'male', label: t(k('q.boy')) },
          { id: 'other', label: t(k('q.other')) },
          leave,
        ],
      }
    case 'dates': {
      const example = q.example
      const parts = [
        example ? t(k('q.datesDetail'), { example: example.raw, ad: w.adDate(example.iso) }) : '',
        q.invalid ? t(k('q.datesInvalid'), { count: q.invalid, n: n(q.invalid) }) : '',
      ].filter(Boolean)
      return {
        id: q.id,
        title: t(k('q.datesTitle'), { count: q.rows.length, n: n(q.rows.length), example: example?.raw ?? '' }),
        detail: parts.join(' ') || undefined,
        options: [
          { id: 'bs', label: t(k('q.yesBs')) },
          { id: 'ad', label: t(k('q.noAd')) },
        ],
      }
    }
    case 'dup': {
      const [a, b] = q.rows
      const detail =
        t(k('q.dupRows'), { a: n(a), b: n(b) }) +
        (q.sameClass ? t(k('q.dupBoth'), { grade: w.gradeLabel(q.sameClass) }) : '') +
        t(k(q.samePhone ? 'q.dupPhoneSame' : 'q.dupPhoneDiffers')) +
        (q.bothKept ? '' : t(k('q.dupHeld')))
      return {
        id: q.id,
        title: t(k('q.dupTitle'), { name: q.name }),
        detail,
        options: [
          { id: 'first', label: t(k('q.keep'), { n: n(a) }) },
          { id: 'second', label: t(k('q.keep'), { n: n(b) }) },
          ...(q.bothKept ? [{ id: 'two', label: t(k('q.two')) }] : []),
        ],
      }
    }
  }
}

const FIX_COLUMNS: FixColumn[] = ['name', 'gradeLevel', 'dateOfBirth', 'guardianPhone']

function fixColumns(w: ImportWords, withGender: boolean): RowFixColumn[] {
  const cols = withGender ? [...FIX_COLUMNS.slice(0, 3), 'gender' as const, FIX_COLUMNS[3]] : FIX_COLUMNS
  return cols.map((id) => ({ id, label: w.t(k(`col.${id}`)) }))
}

function cellsOf(s: SentRow): Record<FixColumn, string> {
  return { name: s.name, gradeLevel: s.classRaw, dateOfBirth: s.dateRaw, gender: s.genderRaw, guardianPhone: s.guardianPhone }
}

export function CheckStage({ flow, w }: { flow: ImportFlow; w: ImportWords }) {
  const { t, n } = w
  const [selected, setSelected] = useState<number | null>(null)
  const notBrought = useMemo(() => {
    if (!flow.file || !flow.matches) return []
    const used = new Set(Object.values(flow.matches).filter((v): v is number => v !== null))
    return flow.file.sheet.headers.filter((h, i) => h && !used.has(i))
  }, [flow.file, flow.matches])
  if (!flow.file) return null
  if (flow.register) return <RegisterCheck flow={flow} w={w} />

  const dry = flow.dry
  const bySent = new Map(flow.sent.map((s) => [s.row, s]))
  const fixRows: RowFix[] = flow.fixes.flatMap((f) => {
    const s = bySent.get(f.row)
    return s ? [{ rowNumber: f.row, cells: cellsOf(s), problem: { columnId: f.problem.column, message: whyText(w, f.problem) } }] : []
  })
  const questions = flow.asked.map((q) => ({ ...questionData(q, w), answer: flow.answers[q.id] }))
  const counts = flow.counts
  const clear = dry && counts && flow.openQuestions === 0 && fixRows.length === 0
  const placed = dry ? new Set(placements(dry.sent, dry.result.rows, w.classes).map((p) => `${p.grade}|${p.letter}`)).size : 0

  return (
    <>
      <ImportFileFacts fileName={flow.file.name} rowCount={flow.rows.length} tabCount={flow.file.tabCount} />
      {flow.mappingFailed && <ImportNotice tone="neutral">{t(k('match.saveFailed'), { message: flow.mappingFailed })}</ImportNotice>}
      {flow.checkError && (
        <ImportNotice tone="warning" action={{ label: t(k('check.again')), onSelect: flow.retryCheck }}>
          {t(k('check.failed'), { message: flow.checkError })}
        </ImportNotice>
      )}
      {!dry && !flow.checkError && (
        <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {t(k('check.checking'), { n: n(flow.rows.length) })}
        </p>
      )}
      {clear && counts ? (
        <CheckClear
          title={t(k('check.clearTitle'), { count: counts.ready, n: n(counts.ready) })}
          detail={placed ? t(k('check.clearBody'), { count: placed, n: n(placed) }) : t(k('check.clearBodyNoClass'))}
        />
      ) : (
        dry &&
        counts && (
          <>
            <CheckCounts ready={counts.ready} total={counts.total} questions={flow.openQuestions} rowsToFix={fixRows.length} alreadyHere={counts.alreadyHere} />
            {questions.length > 0 && <CheckQuestions questions={questions} onAnswer={flow.answer} />}
            {fixRows.length > 0 && (
              <RowFixes
                rows={fixRows}
                columns={fixColumns(w, fixRows.some((r) => r.problem.columnId === 'gender'))}
                selectedRow={selected}
                onSelectRow={setSelected}
                onFix={flow.fix}
                onLeaveOut={flow.leaveOut}
                onLeaveAllOut={flow.leaveAllOut}
              />
            )}
          </>
        )
      )}
      {notBrought.length > 0 && <NotBroughtIn columns={notBrought} />}
      {flow.startError && <ImportNotice tone="warning">{t(k('add.startFailed'), { message: flow.startError })}</ImportNotice>}
    </>
  )
}

const REGISTER_FIELD: Record<string, FixColumn> = Object.fromEntries(Object.entries(REGISTER_COLUMN).map(([col, field]) => [field, col as FixColumn]))

function RegisterCheck({ flow, w }: { flow: ImportFlow; w: ImportWords }) {
  const { t } = w
  const [selected, setSelected] = useState<number | null>(null)
  const preview = flow.register?.preview
  const rows = flow.registerRows
  const fixRows: RowFix[] = preview
    ? rows.flatMap((r, i) => {
        const finding = preview.findings.find((f) => f.row === i + 1 && f.level === 'error')
        if (!finding) return []
        const d = r.data
        return [
          {
            rowNumber: r.row,
            cells: { name: cellText(d.FullName), gradeLevel: cellText(d.CurrentClass), dateOfBirth: cellText(d.DOB), guardianPhone: cellText(d['Guardian Contact Number']) },
            problem: { columnId: REGISTER_FIELD[finding.field] ?? 'name', message: finding.message },
          },
        ]
      })
    : []
  return (
    <>
      {flow.file && <ImportFileFacts fileName={flow.file.name} rowCount={rows.length} />}
      <ImportNotice tone="neutral">{t(k('check.registerNote'))}</ImportNotice>
      {flow.register?.error && (
        <ImportNotice tone="warning" action={{ label: t(k('check.again')), onSelect: flow.retryCheck }}>
          {t(k('check.failed'), { message: flow.register.error })}
        </ImportNotice>
      )}
      {!preview && !flow.register?.error && (
        <p role="status" className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          {t(k('check.checking'), { n: w.n(rows.length) })}
        </p>
      )}
      {preview && (
        <>
          <CheckCounts ready={preview.succeeded} total={rows.length} questions={0} rowsToFix={fixRows.length} alreadyHere={preview.skipped} />
          {fixRows.length > 0 && (
            <RowFixes rows={fixRows} columns={fixColumns(w, false)} selectedRow={selected} onSelectRow={setSelected} onFix={flow.fix} onLeaveOut={flow.leaveOut} onLeaveAllOut={() => fixRows.forEach((r) => flow.leaveOut(r.rowNumber))} />
          )}
        </>
      )}
      {flow.startError && <ImportNotice tone="warning">{t(k('add.startFailed'), { message: flow.startError })}</ImportNotice>}
    </>
  )
}
