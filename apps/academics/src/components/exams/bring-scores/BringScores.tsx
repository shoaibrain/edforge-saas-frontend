/**
 * Bring scores in (design `academics-classes-marks-bring`), from a spreadsheet: the file is read on this device,
 * each row matched to a student, every doubt asked once, and nothing is written until Add. Reading a photo is off.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AddResult, BringDropZone, CheckClear, CheckQuestions, ErrorState, ImportFileFacts, ImportNotice, ImportSteps, ImportTemplateNote, NoAccess, PageHead, Skeleton, SkeletonRows, TaskCommit, TaskPage, useIsPhone, useMediaQuery, useOnlineStatus, useTaskFrame } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useEnterScores } from '../../../hooks/useEnterScores'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle, publishClassroomCrumb, publishTrail } from '../../../lib/classroom-title'
import { paperTitle, typedOf } from '../../../lib/exams/enter-scores'
import { editFromSaved, type MarkEdit } from '../../../lib/exams/marks'
import { classSheetCsv, headingRow, readRows, matchColumns, sheetOutcome, sheetQuestions, type SheetAnswer, type SheetRow } from '../../../lib/exams/bring-scores'

const TOUCH = '(hover: none) and (pointer: coarse)'

interface Sheet {
  fileName: string
  rows: SheetRow[]
  /** Parts read from a column headed some other way. */
  from: { part: string; column: string }[]
  /** The sheet read, when the file has others. */
  only?: string
  /** Parts the file has a column for that someone else scores. */
  left: string[]
}

async function cellsOf(file: File): Promise<{ shown: unknown[][]; held: unknown[][]; only?: string }> {
  const [XLSX, buffer] = await Promise.all([import('xlsx'), file.arrayBuffer()])
  // raw: a CSV cell stays the text typed, so "7,5" or "50%" is asked about rather than read as 75 or 0.5.
  const book = XLSX.read(buffer, { type: 'array', codepage: 65001, raw: true })
  const name = book.SheetNames[0]!
  const first = book.Sheets[name]
  const read = (raw: boolean) => (first ? XLSX.utils.sheet_to_json<unknown[]>(first, { header: 1, raw, defval: '', blankrows: true }) : [])
  return { shown: read(false), held: read(true), only: book.SheetNames.length > 1 ? name : undefined }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function BringScores({ sectionId, exam: askedExam }: { sectionId: string; exam?: string }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`bringScores.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const desktop = !phone && !touch
  const online = useOnlineStatus()
  const s = useEnterScores(sectionId, askedExam, t('enterScores.single'))
  // The sheet is read for the parts this reader scores; another teacher's columns are left out, and said so.
  const { mine: parts, rows: students, paper, saved } = s
  const title = s.section ? paperTitle(s.section) : ''
  const crumb = s.section ? classroomTitle(s.section) : ''
  const toMarks = () => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId }, search: s.exam ? { exam: s.exam.examId } : {} })

  useFramePage()
  useTaskFrame({ title, onCancel: toMarks })
  useDockPlace({ shape: 'task', kind: 'StudentAssessment' })
  useEffect(() => publishClassroomCrumb(sectionId, crumb), [sectionId, crumb])
  const examId = s.exam?.examId
  const scored = s.exam?.examName ?? ''
  const examsLabel = String(t('enterScores.exams'))
  const here = k('title')
  useEffect(() => {
    if (!examId || !title) return
    return publishTrail(`/classrooms/${sectionId}/marks`, [
      { label: examsLabel, path: '/academics/exams' },
      { label: scored, path: `/academics/exams/${examId}` },
      { label: title, path: `/academics/classrooms/${sectionId}/marks?exam=${examId}` },
      { label: here },
    ])
  }, [sectionId, examId, scored, title, examsLabel, here])

  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [unread, setUnread] = useState<{ why: 'columns' | 'file' } | { why: 'twice'; part: string; columns: string } | null>(null)
  const [answers, setAnswers] = useState<Record<string, SheetAnswer>>({})
  const [adding, setAdding] = useState<'idle' | 'busy' | 'failed' | 'changed'>('idle')
  const [added, setAdded] = useState<number | null>(null)

  const known = useMemo(() => students.map((r) => ({ enrollmentId: r.enrollmentId, name: r.name, examNumber: r.examNumber, number: r.studentNumber })), [students])
  const savedEdits = useMemo(() => {
    const out = new Map<string, MarkEdit>()
    if (paper) for (const [id, score] of saved) out.set(id, editFromSaved(score, paper))
    return out
  }, [saved, paper])
  // What is there for a row: a score typed on this device and not sent yet counts too, so it isn't replaced unseen.
  const shown = useMemo(() => {
    const out = new Map(savedEdits)
    for (const id of Object.keys(s.unsaved)) if (s.edits[id]) out.set(id, s.edits[id]!)
    return out
  }, [savedEdits, s.unsaved, s.edits])
  const questions = useMemo(() => (sheet ? sheetQuestions(sheet.rows, parts, shown) : []), [sheet, parts, shown])
  const outcome = sheet ? sheetOutcome(sheet.rows, parts, questions, answers, savedEdits) : null
  const count = outcome ? Object.keys(outcome.edits).length : 0

  const take = async ([file]: File[]) => {
    if (!file) return
    setUnread(null)
    setAnswers({})
    setAdding('idle')
    try {
      const read = await cellsOf(file)
      const heads = { name: k('colName'), number: k('colNumber') }
      const head = headingRow(read.shown, parts, heads)
      if (head < 0) return setUnread({ why: 'columns' })
      const headings = read.shown[head]!
      const cols = matchColumns(headings, parts, heads)
      const twice = cols.twice[0]
      if (twice) return setUnread({ why: 'twice', part: parts.find((p) => p.code === twice.part)!.label, columns: twice.columns.join(', ') })
      const all = matchColumns(headings, s.parts, heads).parts
      const left = s.parts.filter((p) => all[p.code] !== undefined && !parts.some((x) => x.code === p.code)).map((p) => p.label)
      const from = parts.flatMap((p) => {
        const column = String(headings[cols.parts[p.code]!]).trim()
        return column.toLowerCase().startsWith(p.label.toLowerCase()) ? [] : [{ part: p.label, column }]
      })
      setSheet({ fileName: file.name, rows: readRows(read.shown, head, cols, known, read.held), left, from, only: read.only })
    } catch {
      setUnread({ why: 'file' })
    }
  }

  const add = async () => {
    if (!outcome) return
    setAdding('busy')
    const done = await s.addMany(outcome.edits)
    setAdding(done === 'added' ? 'idle' : done)
    if (done === 'added') setAdded(count)
  }

  const nameOf = (id: string) => students.find((r) => r.enrollmentId === id)?.name ?? ''
  const partName = (code?: string) => parts.find((p) => p.code === code)

  const sub = [s.exam?.examName, title].filter(Boolean).join(' · ')
  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage className="px-0">
      <div className="flex flex-col gap-4">
        {desktop ? <PageHead title={k('title')} sub={sub} /> : <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p>}
        {body}
      </div>
      {foot}
    </TaskPage>
  )

  if (s.denied || (!s.loading && !!s.exam && !s.canEdit))
    return frame(<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), onClick: toMarks }} />)
  if (s.error || s.missing) return frame(<ErrorState title={k('errorTitle')} description={k('errorBody')} onRetry={s.reload} size="card" />)
  if (s.loading || !s.exam || !paper)
    return frame(
      <div role="status" aria-label={k('loading')}>
        <Skeleton className="mb-3 h-5 w-3/5" />
        <SkeletonRows rows={6} />
      </div>,
    )
  if (added !== null) return frame(<AddResult title={k('added', { count: added })} body={k('addedBody')} actions={[{ label: k('openScores'), onSelect: toMarks }]} />)

  const template = () => download(`${title}.csv`, classSheetCsv(known, parts, { name: k('colName'), number: k('colNumber') }))

  if (!sheet)
    return frame(
      <>
        <ImportSteps current="bring" />
        {unread && (
          <ImportNotice tone="warning">
            {unread.why === 'twice'
              ? k('twoColumns', { part: unread.part, columns: unread.columns })
              : k(unread.why === 'columns' ? 'noColumns' : 'unreadable', { parts: parts.map((p) => p.label).join(', ') })}
          </ImportNotice>
        )}
        <BringDropZone title={k('dropTitle')} description={k('dropBody')} accept=".xlsx,.xls,.csv" onFiles={(f) => void take(f)} disabled={!online} />
        {!online && <ImportNotice tone="neutral" icon="waiting">{k('offline')}</ImportNotice>}
        <ImportTemplateNote lead={k('templateLead')} link={{ label: k('templateLink'), onSelect: template }} />
        <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{k('promise')}</p>
      </>,
    )

  const flagged = new Set(questions.flatMap((q) => q.lines))
  const rowOf = (id: string) => sheet.rows.find((r) => r.enrollmentId === id)
  const data = questions.map((q) => {
    const part = partName(q.part)
    const who = q.ids.map(nameOf).join(', ')
    const student = q.ids[0] ? nameOf(q.ids[0]) : ''
    let detail = who
    if (q.kind === 'differ') detail = q.changes!.map((c) => k('change', { name: nameOf(c.id), saved: c.saved ?? k('notTaking'), sheet: c.sheet })).join(' · ')
    else if (q.kind === 'stranger') detail = k(q.shared ? 'q.sharedDetail' : 'q.strangerDetail', { line: q.lines[0] })
    else if (q.kind === 'mismatch') detail = k(q.only ? 'q.mismatchOnly' : 'q.mismatchDetail', { line: q.lines[0] })
    else if (q.kind === 'repeated') detail = k('q.repeatedDetail', { lines: q.lines.join(', ') })
    else if (part) detail = q.ids.map((id) => k('cell', { name: nameOf(id), value: rowOf(id)?.values[part.code] })).join(' · ')
    const use = q.kind === 'mismatch' ? k(q.only ? 'q.strangerUse' : 'q.mismatchUse', { student }) : k(`q.${q.kind}Use`)
    const other = q.kind === 'stranger' || (q.kind === 'mismatch' && q.only) ? null : k(q.kind === 'differ' ? 'q.differSkip' : q.kind === 'mismatch' ? 'q.strangerUse' : 'q.fixSheet')
    return {
      id: q.id,
      title: k(q.shared ? 'q.shared' : `q.${q.kind}`, {
        count: q.kind === 'differ' ? q.changes!.length : q.ids.length,
        part: part?.label,
        full: part?.full,
        name: q.kind === 'repeated' ? student : q.name || q.number,
        number: q.number || k('noNumber'),
        line: q.lines[0],
        student,
      }),
      detail,
      options: [{ id: 'use', label: use }, ...(other ? [{ id: 'skip', label: other }] : [])],
      answer: answers[q.id],
    }
  })
  // "I'll fix the sheet" starts over; every other answer stays on this check.
  const answer = (id: string, option: string) => {
    const q = questions.find((x) => x.id === id)
    if (option === 'skip' && q && q.kind !== 'differ' && q.kind !== 'mismatch') return setSheet(null)
    setAnswers((a) => ({ ...a, [id]: option as SheetAnswer }))
  }
  const already = outcome?.same ?? 0
  const blank = outcome?.blank ?? []

  return frame(
    <>
      <ImportSteps current="check" />
      {sheet.left.length > 0 && <ImportNotice tone="neutral">{k('leftOut', { parts: sheet.left.join(', ') })}</ImportNotice>}
      {sheet.only && <ImportNotice tone="neutral">{k('firstSheet', { sheet: sheet.only })}</ImportNotice>}
      {sheet.from.length > 0 && <ImportNotice tone="neutral">{sheet.from.map((f) => k('readFrom', f)).join(' ')}</ImportNotice>}
      {already > 0 && <ImportNotice tone="neutral">{k('already', { count: already })}</ImportNotice>}
      {blank.length > 0 && <ImportNotice tone="neutral">{k('blank', { count: blank.length, names: blank.map(nameOf).join(', ') })}</ImportNotice>}
      {adding === 'changed' && <ImportNotice tone="warning">{k('changed')}</ImportNotice>}
      <div className={desktop ? 'grid grid-cols-2 items-start gap-6' : 'flex flex-col gap-4'}>
        <div className={desktop ? undefined : 'order-2'}>
          <ImportFileFacts fileName={sheet.fileName} rowCount={sheet.rows.length} />
          <div className="mt-2 overflow-x-auto rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
            <table className="w-full border-collapse text-sm tabular-nums">
              <thead>
                <tr>
                  <th scope="col" className="px-3 py-2 text-start font-semibold">{k('colName')}</th>
                  {parts.map((p) => (
                    <th key={p.code} scope="col" className="px-3 py-2 text-end font-semibold">{p.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r) => (
                  <tr key={r.line} data-flagged={flagged.has(r.line) || undefined} className="border-t-[0.5px] border-[rgb(var(--separator))] data-[flagged]:bg-[rgb(var(--state-warning-bg))]">
                    <th scope="row" className="px-3 py-2 text-start font-normal">{r.name || r.number}</th>
                    {parts.map((p) => (
                      <td key={p.code} className="px-3 py-2 text-end">{typedOf({ components: r.values, text: r.values[p.code] }, p.code)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <p role="status" className="m-0 text-base leading-6 font-semibold">{k('ready', { count, total: sheet.rows.length })}</p>
          {data.length ? <CheckQuestions questions={data} onAnswer={answer} layout="all" /> : <CheckClear title={k('clearTitle')} detail={k('clearDetail')} />}
        </div>
      </div>
    </>,
    <TaskCommit
      wayOut={{ label: k('cancel'), onPress: toMarks }}
      commit={{ label: k('add', { count }), shortLabel: k('addShort'), onPress: () => void add(), enabled: count > 0 }}
      outcome={k('outcome', { count: Math.max(0, sheet.rows.length - count - already) })}
      blocked={!online ? k('offline') : outcome && outcome.left > 0 ? k('answerFirst', { count: outcome.left }) : undefined}
      busy={adding === 'busy' ? k('adding') : undefined}
      failed={adding === 'failed' ? k('failed') : undefined}
    />,
  )
}
