/**
 * Development only: the Bring, Match, Check, Add kit in the review's states
 * (/dev/import?state=upload|sheet|waiting|error|matched|default|clear|running|stopped|done|undone|sources),
 * for side-by-side captures with design-review students/import.html and onboarding/setup/bring.html.
 */
import { useState } from 'react'
import { Camera, Download, FileSpreadsheet, Printer, Upload } from 'lucide-react'
import {
  AddOutcome,
  AddProgress,
  AddResult,
  BringDropZone,
  BringSheetPicker,
  BringSourceList,
  BringWaiting,
  CheckClear,
  CheckCounts,
  CheckQuestions,
  ImportCommitNote,
  ImportFileFacts,
  ImportNotice,
  ImportStepFrame,
  MatchColumns,
  NotBroughtIn,
  RowFixes,
  cn,
  useBreakpoint,
} from '@edforge/ui'
import { COLUMNS, FILE, MATCH, OUTCOME, QUESTIONS, ROWS, SHEET_TABS } from './fixture'

const STAGE: Record<string, string | null> = {
  upload: 'bring',
  sheet: 'bring',
  waiting: 'bring',
  error: 'bring',
  sources: 'bring',
  matched: 'match',
  default: 'check',
  clear: 'check',
  running: 'add',
  stopped: 'add',
  done: null,
  undone: null,
}

const noop = () => undefined

export default function ImportKitDevPage() {
  const state = new URLSearchParams(window.location.search).get('state') ?? 'default'
  const current = state in STAGE ? STAGE[state] : 'check'
  const breakpoint = useBreakpoint()
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [rows, setRows] = useState(ROWS)
  const [selected, setSelected] = useState<number | null>(null)
  const questions = QUESTIONS.map((q) => ({ ...q, answer: answers[q.id] }))
  const canAdd = current === 'match' || current === 'check'
  const addLabel = current === 'match' ? 'Check the rows' : `Add ${FILE.ready} students`

  const body = () => {
    switch (state) {
      case 'upload':
      case 'error':
        return (
          <>
            {state === 'error' && (
              <ImportNotice tone="warning">
                students-2083.xls couldn&apos;t be read: it is password protected. Save it as .xlsx or CSV without a password and bring it again.
              </ImportNotice>
            )}
            <BringDropZone
              title="Bring your list"
              description="An Excel or CSV file, cells pasted from Google Sheets, or your IEMIS export. One student per row; names can be in English and Nepali."
              accept=".xlsx,.xls,.csv"
              onFiles={noop}
              onPaste={noop}
            />
          </>
        )
      case 'sheet':
        return (
          <>
            <ImportFileFacts fileName={FILE.name} tabCount={3} />
            <BringSheetPicker question="Which tab has the students?" tabs={SHEET_TABS} onPick={noop} allTabs={{ label: 'All tabs, one class group each', onSelect: noop }} />
          </>
        )
      case 'waiting':
        return <BringWaiting fileName={FILE.name} status="Saved on this phone · sends when online" note="You can leave this page. The import carries on by itself." />
      case 'sources':
        return (
          <BringSourceList
            sources={[
              { id: 'photo', icon: Camera, title: 'Take a photo of the mark slip', description: 'The slip you filled while marking. Several pages is fine.', onSelect: noop },
              { id: 'sheet', icon: FileSpreadsheet, title: 'Choose a spreadsheet', description: 'Excel, CSV, a Google Sheet link, or a file shared on WhatsApp or Viber', onSelect: noop },
              { id: 'template', icon: Download, title: "Download this class's sheet first", description: 'Names, symbol numbers and a column for Theory and Practical. Fill it on any computer, offline.', onSelect: noop },
              { id: 'print', icon: Printer, title: 'Print a blank mark slip', description: 'Same rows in the same order, so the photo reads cleanly.', onSelect: noop },
            ]}
            note="Whichever way, nothing lands in the ledger until you've checked it, and every mark remembers where it came from."
          />
        )
      case 'matched':
        return (
          <>
            <ImportFileFacts fileName={FILE.name} rowCount={FILE.rows} />
            <ImportNotice tone="neutral">Same columns as your import of 2 Poush. Nothing to do here.</ImportNotice>
            <MatchColumns columns={MATCH.map((m) => ({ ...m, onChange: noop }))} />
          </>
        )
      case 'clear':
        return (
          <>
            <ImportFileFacts fileName={FILE.name} rowCount={FILE.rows} />
            <CheckClear title={`All ${FILE.rows} are ready`} detail="No questions. Into 18 classes, in the order of the sheet." />
          </>
        )
      case 'running':
      case 'stopped':
        return (
          <AddProgress
            title={state === 'stopped' ? `Adding stopped at 212 of ${FILE.ready}. Nothing was added twice.` : `Adding ${FILE.ready} students`}
            done={212}
            total={FILE.ready}
            stopped={state === 'stopped'}
            resume={{ label: 'Carry on from row 213', onSelect: noop }}
            note={
              state === 'stopped'
                ? 'The connection dropped. Carrying on starts from row 213.'
                : `212 of ${FILE.ready} done · about 1 minute left. You can leave this page; Today says when it's done.`
            }
          />
        )
      case 'done':
        return (
          <AddResult
            title={`${FILE.ready} students added`}
            body="5 were already here and were skipped. 9 rows were left out; download them with a Why column, fix them, and bring them back. Undo until Thu 9 Poush."
            actions={[
              { label: 'See the students', onSelect: noop },
              { label: 'Download rows left out', onSelect: noop },
            ]}
            undo={{ onSelect: noop }}
          />
        )
      case 'undone':
        return (
          <AddResult
            kind="undone"
            title="Removed 386 students"
            body="12 were kept because they already have attendance: Aayusha Rai, Bibek Thapa and 10 more in Grades 1 and 2."
            actions={[
              { label: 'See the 12', onSelect: noop },
              { label: 'Import again from the same file', onSelect: noop },
            ]}
          />
        )
      default:
        return (
          <>
            <ImportFileFacts fileName={FILE.name} rowCount={FILE.rows} />
            <CheckCounts ready={FILE.ready} total={FILE.rows} questions={QUESTIONS.length} rowsToFix={rows.length} alreadyHere={FILE.alreadyHere} />
            <CheckQuestions questions={questions} onAnswer={(q, o) => setAnswers((a) => ({ ...a, [q]: o }))} />
            <RowFixes
              rows={rows}
              columns={COLUMNS}
              selectedRow={selected}
              onSelectRow={setSelected}
              onFix={noop}
              onLeaveOut={(n) => setRows((r) => r.filter((x) => x.rowNumber !== n))}
              onLeaveAllOut={() => setRows([])}
            />
            <NotBroughtIn columns={['Blood group', 'Bus no.']} />
          </>
        )
    }
  }

  const outcome = (state === 'done' || state === 'undone') && breakpoint !== 'phone'
  return (
    <div className="mx-auto w-full max-w-300 px-4 pt-4 pb-28 md:px-8 md:pt-6">
      <div className="mb-3 flex items-start gap-4">
        <h1 className="ef-display m-0 flex-1 text-3xl leading-9 font-bold tracking-[-0.02em]">Import students</h1>
        {canAdd && breakpoint === 'desktop' && (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-2 rounded-[12px] bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))]"
          >
            {current === 'check' && <Upload aria-hidden="true" className="h-4 w-4" />}
            {addLabel}
          </button>
        )}
      </div>
      <ImportStepFrame
        current={current}
        aside={
          outcome ? (
            <AddOutcome
              title={state === 'undone' ? 'Where they were' : 'Where they went'}
              groups={state === 'undone' ? OUTCOME.map((g) => ({ ...g, sections: g.sections.map((s) => ({ ...s, count: undefined, note: 'Removed' })) })) : OUTCOME}
            />
          ) : undefined
        }
        footer={canAdd ? <ImportCommitNote leftOut={current === 'check' ? rows.length : 0} undoDays={current === 'check' ? 7 : undefined} /> : undefined}
      >
        {body()}
      </ImportStepFrame>
      {canAdd && breakpoint !== 'desktop' && (
        <div className={cn('fixed inset-x-0 bottom-0 flex items-center gap-3 px-4 py-3', 'bg-[var(--glass-bg)] backdrop-blur-md')}>
          <span className="min-w-0 flex-1">
            <ImportCommitNote leftOut={current === 'check' ? rows.length : 0} undoDays={current === 'check' ? 7 : undefined} />
          </span>
          <button type="button" className="min-h-11 rounded-[12px] bg-[rgb(var(--tint))] px-4 text-base font-semibold text-[rgb(var(--on-tint))]">
            {addLabel}
          </button>
        </div>
      )}
    </div>
  )
}
