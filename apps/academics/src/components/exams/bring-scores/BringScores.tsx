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
  /** Parts the file has a column for that someone else scores. */
  left: string[]
}

async function cellsOf(file: File): Promise<unknown[][]> {
  const [XLSX, buffer] = await Promise.all([import('xlsx'), file.arrayBuffer()])
  const book = XLSX.read(buffer, { type: 'array' })
  const first = book.Sheets[book.SheetNames[0]!]
  return first ? XLSX.utils.sheet_to_json<unknown[]>(first, { header: 1, raw: false, defval: '' }) : []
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
  const [unread, setUnread] = useState<'columns' | 'file' | null>(null)
  const [answers, setAnswers] = useState<Record<string, SheetAnswer>>({})
  const [adding, setAdding] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [added, setAdded] = useState<number | null>(null)

  const known = useMemo(() => students.map((r) => ({ enrollmentId: r.enrollmentId, name: r.name, number: r.studentNumber })), [students])
  const savedEdits = useMemo(() => {
    const out = new Map<string, MarkEdit>()
    if (paper) for (const [id, score] of saved) out.set(id, editFromSaved(score, paper))
    return out
  }, [saved, paper])
  const questions = useMemo(() => (sheet ? sheetQuestions(sheet.rows, parts, savedEdits) : []), [sheet, parts, savedEdits])
  const outcome = sheet ? sheetOutcome(sheet.rows, parts, questions, answers) : null
  const count = outcome ? Object.keys(outcome.edits).length : 0

  const take = async ([file]: File[]) => {
    if (!file) return
    setUnread(null)
    setAnswers({})
    try {
      const cells = await cellsOf(file)
      const head = headingRow(cells, parts)
      if (head < 0) return setUnread('columns')
      const found = matchColumns(cells[head]!, s.parts).parts
      const left = s.parts.filter((p) => found[p.code] !== undefined && !parts.some((x) => x.code === p.code)).map((p) => p.label)
      setSheet({ fileName: file.name, rows: readRows(cells, head, matchColumns(cells[head]!, parts), known), left })
    } catch {
      setUnread('file')
    }
  }

  const add = async () => {
    if (!outcome) return
    setAdding('busy')
    const ok = await s.addMany(outcome.edits)
    setAdding(ok ? 'idle' : 'failed')
    if (ok) setAdded(count)
  }

  const nameOf = (id: string) => students.find((r) => r.enrollmentId === id)?.name ?? ''
  const partName = (code?: string) => parts.find((p) => p.code === code)

  const sub = [s.exam?.examName, title].filter(Boolean).join(' · ')
  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage>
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
        {unread && <ImportNotice tone="warning">{k(unread === 'columns' ? 'noColumns' : 'unreadable', { parts: parts.map((p) => p.label).join(', ') })}</ImportNotice>}
        <BringDropZone title={k('dropTitle')} description={k('dropBody')} accept=".xlsx,.xls,.csv" onFiles={(f) => void take(f)} disabled={!online} />
        {!online && <ImportNotice tone="neutral" icon="waiting">{k('offline')}</ImportNotice>}
        <ImportTemplateNote lead={k('templateLead')} link={{ label: k('templateLink'), onSelect: template }} />
        <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{k('promise')}</p>
      </>,
    )

  const flagged = new Set(questions.flatMap((q) => q.lines))
  const data = questions.map((q) => {
    const names = q.ids.map(nameOf).join(', ')
    const part = partName(q.part)
    const detail =
      q.kind === 'differ'
        ? q.changes!.map((c) => k('change', { name: nameOf(c.id), saved: c.saved, sheet: c.sheet })).join(' · ')
        : q.kind === 'stranger'
          ? k('q.strangerDetail')
          : names
    return {
      id: q.id,
      title: k(`q.${q.kind}`, { count: q.kind === 'differ' ? q.changes!.length : q.ids.length, part: part?.label, full: part?.full, name: q.name }),
      detail,
      options: [
        { id: 'use', label: k(`q.${q.kind}Use`) },
        ...(q.kind === 'stranger' ? [] : [{ id: 'skip', label: k(q.kind === 'differ' ? 'q.differSkip' : 'q.fixSheet') }]),
      ],
      answer: answers[q.id],
    }
  })
  // "I'll fix the sheet" starts over; every other answer stays on this check.
  const answer = (id: string, option: string) => {
    const q = questions.find((x) => x.id === id)
    if (option === 'skip' && q && q.kind !== 'differ') return setSheet(null)
    setAnswers((a) => ({ ...a, [id]: option as SheetAnswer }))
  }

  return frame(
    <>
      <ImportSteps current="check" />
      {sheet.left.length > 0 && <ImportNotice tone="neutral">{k('leftOut', { parts: sheet.left.join(', ') })}</ImportNotice>}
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
      outcome={k('outcome', { count: sheet.rows.length - count })}
      blocked={!online ? k('offline') : outcome && outcome.left > 0 ? k('answerFirst', { count: outcome.left }) : undefined}
      busy={adding === 'busy' ? k('adding') : undefined}
      failed={adding === 'failed' ? k('failed') : undefined}
    />,
  )
}
