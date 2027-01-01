/**
 * Bring scores in (design `academics-classes-marks-bring`), from a spreadsheet: the file is read on this device,
 * each row matched to a student, every doubt asked once, and nothing is written until Add. Reading a photo is off.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Download, FileSpreadsheet, RefreshCw } from 'lucide-react'
import { AddResult, BringSourceList, CheckClear, CheckQuestion, ErrorState, ImportFileFacts, ImportNotice, ImportSteps, Monogram, NoAccess, PageHead, Skeleton, SkeletonRows, TaskCommit, TaskPage, personInitialsOf, useIsPhone, useMediaQuery, useOnlineStatus, useTaskFrame } from '@edforge/ui'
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
  /** The columns as the file heads them. */
  heads: { name?: string; number?: string; parts: Record<string, string> }
}

const ABSENT_CELL = /^(ab|abs|absent)$/i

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
  const { t, i18n } = useAcademicsI18n()
  const locale = i18n?.language ?? 'en'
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
  useTaskFrame({ title: k('shortTitle'), onCancel: toMarks })
  useDockPlace({ shape: 'task', kind: 'StudentAssessment' })
  useEffect(() => publishClassroomCrumb(sectionId, crumb), [sectionId, crumb])
  const examId = s.exam?.examId
  const scored = s.exam?.examName ?? ''
  const examsLabel = String(t('enterScores.exams'))
  const here = k('crumb')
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
  const [added, setAdded] = useState<Record<string, MarkEdit> | null>(null)
  const picker = useRef<HTMLInputElement>(null)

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
      const headed = (at: number | null) => (at === null ? undefined : String(headings[at]).trim())
      const columns = { name: headed(cols.name), number: headed(cols.number), parts: Object.fromEntries(parts.map((p) => [p.code, headed(cols.parts[p.code]!)!])) }
      setSheet({ fileName: file.name, rows: readRows(read.shown, head, cols, known, read.held), left, from, only: read.only, heads: columns })
    } catch {
      setUnread({ why: 'file' })
    }
  }

  const add = async () => {
    if (!outcome) return
    setAdding('busy')
    const done = await s.addMany(outcome.edits)
    setAdding(done === 'added' ? 'idle' : done)
    if (done === 'added') setAdded(outcome.edits)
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

  const cancel = { label: k('cancel'), onPress: toMarks }
  // The dock is hidden here, so a page with nothing to bring in still carries its way out on touch.
  const leaveOnly = desktop ? undefined : <TaskCommit wayOut={cancel} />
  if (s.denied || (!s.loading && !!s.exam && !s.canEdit))
    return frame(<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), onClick: toMarks }} />, leaveOnly)
  if (s.error || s.missing)
    return frame(
      <ErrorState title={k('errorTitle')} description={k('errorBody')} onRetry={desktop ? s.reload : undefined} size="card" />,
      desktop ? undefined : <TaskCommit wayOut={cancel} commit={{ label: t('common:states.tryAgain'), icon: <RefreshCw aria-hidden="true" className="size-5" />, onPress: s.reload }} />,
    )
  if (s.loading || !s.exam || !paper)
    return frame(
      <div role="status" aria-label={k('loading')}>
        <Skeleton className="mb-3 h-5 w-3/5" />
        <SkeletonRows rows={6} />
      </div>,
      leaveOnly,
    )
  const two = phone ? 'flex flex-col gap-4' : 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-7'
  const secondary = 'text-[rgb(var(--text-secondary))]'
  const cellClass = 'border-[0.5px] border-[rgb(var(--separator))] px-2 py-1.5 whitespace-nowrap'
  const headClass = `${cellClass} bg-[rgb(var(--background-tertiary))] font-semibold ${secondary}`
  const hit = 'data-[hit]:bg-[rgb(var(--state-warning-bg))] data-[hit]:font-semibold data-[hit]:text-[rgb(var(--state-warning-fg))]'
  /** The file as it was read, with the cells still in question marked. */
  const grid = (read: Sheet, marked: ReadonlySet<string>) => (
    <div className={phone ? undefined : 'sticky top-19'}>
      <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
        <div className="flex items-center gap-2 px-3 py-2.5">
          <FileSpreadsheet aria-hidden="true" className={`h-4 w-4 shrink-0 ${secondary}`} />
          <ImportFileFacts fileName={read.fileName} />
        </div>
        <div className={phone ? 'max-h-60 overflow-auto' : 'overflow-x-auto'} tabIndex={0} role="group" aria-label={read.fileName}>
          <table className="w-full border-collapse text-phone-footnote leading-4.5 tabular-nums">
            <thead>
              <tr>
                <td className={headClass}><span className="sr-only">{k('colRow')}</span></td>
                <th scope="col" className={headClass}>{read.heads.name ?? k('colName')}</th>
                {read.heads.number && <th scope="col" className={headClass}>{read.heads.number}</th>}
                {parts.map((p) => (
                  <th key={p.code} scope="col" className={headClass}>{read.heads.parts[p.code] ?? p.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {read.rows.map((r) => (
                <tr key={r.line}>
                  <td className={`${cellClass} w-7 bg-[rgb(var(--background-tertiary))] text-end ${secondary}`}>{r.line}</td>
                  <td role="rowheader" data-hit={marked.has(`${r.line}:name`) || undefined} className={`${cellClass} ${hit} text-start`}>{r.name || r.number}</td>
                  {read.heads.number && <td data-hit={marked.has(`${r.line}:number`) || undefined} className={`${cellClass} ${hit}`}>{r.number}</td>}
                  {parts.map((p) => (
                    <td key={p.code} data-hit={marked.has(`${r.line}:${p.code}`) || undefined} className={`${cellClass} ${hit}`}>{typedOf({ components: r.values, text: r.values[p.code] }, p.code)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
  const face = (id: string) => (
    <Monogram key={id} text={personInitialsOf(nameOf(id))} className={`grid h-7 w-7 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-xs font-semibold ${secondary}`} />
  )
  const valuesOf = (e: MarkEdit) => parts.map((p) => typedOf(e, p.code)).join(' + ')

  if (added !== null && sheet) {
    const ids = Object.keys(added)
    const result = <AddResult title={k('added', { count: ids.length })} body={k('addedBody')} actions={[{ label: k('openScores'), onSelect: toMarks }]} />
    return frame(
      <>
        {!phone && <ImportSteps current="add" />}
        <div className={two}>
          {!phone && grid(sheet, new Set())}
          <div className="flex flex-col gap-4">
            {result}
            {!phone && (
              <section className="flex flex-col gap-2">
                <h2 className="ef-display m-0 px-1 text-lg leading-6.5 font-semibold">{k('nowIn')}</h2>
                <ul className="m-0 list-none rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-1">
                  {ids.slice(0, 9).map((id) => (
                    <li key={id} className="flex min-h-11 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] text-phone-subhead first:border-t-0">
                      {face(id)}
                      <span className="min-w-0 flex-1">{nameOf(id)}</span>
                      <span className="font-semibold tabular-nums">{valuesOf(added[id]!)}</span>
                    </li>
                  ))}
                  {ids.length > 9 && <li className={`flex min-h-11 items-center border-t-[0.5px] border-[rgb(var(--separator))] text-phone-subhead ${secondary}`}>{k('andMore', { count: ids.length - 9 })}</li>}
                </ul>
              </section>
            )}
          </div>
        </div>
      </>,
    )
  }

  const template = () => download(`${title}.csv`, classSheetCsv(known, parts, { name: k('colName'), number: k('colNumber') }))

  if (!sheet)
    return frame(
      <>
        {!phone && <ImportSteps current="bring" />}
        {unread && (
          <ImportNotice tone="warning">
            {unread.why === 'twice'
              ? k('twoColumns', { part: unread.part, columns: unread.columns })
              : k(unread.why === 'columns' ? 'noColumns' : 'unreadable', { parts: parts.map((p) => p.label).join(', ') })}
          </ImportNotice>
        )}
        {!online && <ImportNotice tone="neutral" icon="waiting">{k('offline')}</ImportNotice>}
        <div className={two}>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              if (online) void take([...e.dataTransfer.files])
            }}
          >
            <BringSourceList
              sources={[
                ...(online ? [{ id: 'file', icon: FileSpreadsheet, title: k('dropTitle'), description: k('dropBody'), onSelect: () => picker.current?.click() }] : []),
                { id: 'template', icon: Download, title: k('templateTitle'), description: k('templateBody', { parts: new Intl.ListFormat(locale, { type: 'conjunction' }).format(parts.map((p) => p.label)) }), onSelect: template },
              ]}
              note={k('promise')}
            />
            <input
              ref={picker}
              type="file"
              hidden
              tabIndex={-1}
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                void take([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
          </div>
          {!phone && (
            <figure className="m-0 rotate-[0.4deg] rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 shadow-raised" aria-label={k('blankSheet')}>
              <figcaption className={`mb-2 text-phone-footnote font-semibold ${secondary}`}>{k('sheetOf', { paper: title, count: known.length })}</figcaption>
              <table className="w-full border-collapse text-base leading-5.5">
                <thead>
                  <tr className={`text-xs ${secondary}`}>
                    <th scope="col" className="w-7 py-1 text-start">#</th>
                    <th scope="col" className="py-1 text-start">{k('colName')}</th>
                    {parts.map((p) => (
                      <th key={p.code} scope="col" className="w-20 py-1 text-end">{`${p.label} /${p.full}`}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {known.slice(0, 12).map((r, i) => (
                    <tr key={r.enrollmentId} className="border-t border-[rgb(var(--separator))]">
                      <td className="py-1.25">{i + 1}</td>
                      <td className="py-1.25" colSpan={parts.length + 1}>{r.name}</td>
                    </tr>
                  ))}
                  {known.length > 12 && (
                    <tr className="border-t border-[rgb(var(--separator))]">
                      <td />
                      <td className={`py-1.25 ${secondary}`} colSpan={parts.length + 1}>{k('andMore', { count: known.length - 12 })}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </figure>
          )}
        </div>
      </>,
      leaveOnly,
    )

  const marked = new Set<string>()
  for (const q of questions.filter((x) => !answers[x.id])) {
    if (q.kind === 'differ') {
      for (const c of q.changes!) sheet.rows.filter((r) => r.enrollmentId === c.id).forEach((r) => (c.part ? [c.part] : parts.map((p) => p.code)).forEach((code) => marked.add(`${r.line}:${code}`)))
      continue
    }
    for (const line of q.lines) {
      const row = sheet.rows.find((r) => r.line === line)
      if (q.part) marked.add(`${line}:${q.part}`)
      else if (q.kind === 'absent') parts.filter((p) => ABSENT_CELL.test(row?.values[p.code] ?? '')).forEach((p) => marked.add(`${line}:${p.code}`))
      else {
        marked.add(`${line}:name`)
        if (q.kind === 'mismatch') marked.add(`${line}:number`)
      }
    }
  }
  const rowOf = (id: string) => sheet.rows.find((r) => r.enrollmentId === id)
  const data = questions.map((q) => {
    const part = partName(q.part)
    const who = q.ids.map(nameOf).join(', ')
    const student = q.ids[0] ? nameOf(q.ids[0]) : ''
    let detail = who
    if (q.kind === 'differ') detail = ''
    else if (q.kind === 'stranger') detail = k(q.shared ? 'q.sharedDetail' : 'q.strangerDetail', { line: q.lines[0] })
    else if (q.kind === 'mismatch') detail = k(q.only ? 'q.mismatchOnly' : 'q.mismatchDetail', { line: q.lines[0] })
    else if (q.kind === 'repeated') detail = k('q.repeatedDetail', { lines: q.lines.join(', ') })
    else if (part) detail = q.ids.map((id) => k('cell', { name: nameOf(id), value: rowOf(id)?.values[part.code] })).join(' · ')
    const use = q.kind === 'mismatch' ? k(q.only ? 'q.strangerUse' : 'q.mismatchUse', { student }) : k(`q.${q.kind}Use`, { count: q.ids.length })
    const other = q.kind === 'stranger' || (q.kind === 'mismatch' && q.only) ? null : k(q.kind === 'differ' ? 'q.differSkip' : q.kind === 'mismatch' ? 'q.strangerUse' : 'q.fixSheet')
    const faces = q.ids.length > 1 ? <div className="mt-2.5 flex flex-wrap gap-0.75">{q.ids.map(face)}</div> : null
    const values = q.changes && (
      <ul className="m-0 mt-2.5 list-none p-0 text-sm tabular-nums">
        {q.changes.map((c) => (
          <li key={`${c.id}/${c.part}`} className="flex gap-3 border-t-[0.5px] border-[rgb(var(--separator))] py-1.5">
            <span className="min-w-0 flex-1">{nameOf(c.id)}</span>
            <span>{k('change', { saved: c.saved ?? k('notTaking'), sheet: c.sheet })}</span>
          </li>
        ))}
      </ul>
    )
    return {
      id: q.id,
      lead:
        q.ids.length === 1 ? (
          face(q.ids[0]!)
        ) : (
          <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[rgb(var(--background-tertiary))] ${secondary}`}>
            <FileSpreadsheet className="h-4 w-4" />
          </span>
        ),
      extra: (faces || values) && (
        <>
          {faces}
          {values}
        </>
      ),
      change: { label: k('changeAnswer'), onPress: () => setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([id]) => id !== q.id))) },
      title: k(q.shared ? 'q.shared' : `q.${q.kind}`, {
        count: q.kind === 'differ' ? q.changes!.length : q.ids.length,
        part: part?.label,
        full: part?.full,
        name: q.kind === 'repeated' ? student : q.name || q.number,
        number: q.number || k('noNumber'),
        line: q.lines[0],
        student,
        class: crumb,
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

  const matched = [
    sheet.heads.name && k('matched.name', { column: sheet.heads.name }),
    sheet.heads.number && k('matched.number', { column: sheet.heads.number }),
    ...parts.map((p) => k('matched.part', { column: sheet.heads.parts[p.code], part: p.label })),
  ].filter(Boolean)
  const open = outcome?.left ?? 0

  return frame(
    <>
      {!phone && <ImportSteps current="check" />}
      {sheet.left.length > 0 && <ImportNotice tone="neutral">{k('leftOut', { parts: sheet.left.join(', ') })}</ImportNotice>}
      {sheet.only && <ImportNotice tone="neutral">{k('firstSheet', { sheet: sheet.only })}</ImportNotice>}
      {already > 0 && <ImportNotice tone="neutral">{k('already', { count: already })}</ImportNotice>}
      {blank.length > 0 && <ImportNotice tone="neutral">{k('blank', { count: blank.length, names: blank.map(nameOf).join(', ') })}</ImportNotice>}
      {adding === 'changed' && <ImportNotice tone="warning">{k('changed')}</ImportNotice>}
      <div className={two}>
        {grid(sheet, marked)}
        <div className="flex flex-col gap-3">
          <p role="status" className="m-0 flex flex-wrap items-baseline gap-x-2.5">
            <span className="ef-display text-phone-title1 leading-8 font-semibold">{k('ofRows', { n: count, count: sheet.rows.length })}</span>
            <span className={`text-phone-footnote ${secondary}`}>{open ? k('readyOpen', { count: open }) : k('readyAll')}</span>
          </p>
          <p className={`m-0 text-phone-footnote leading-4.5 ${secondary}`}>{k('matched.lead', { list: matched.join(', ') })}</p>
          {data.length ? data.map((q) => <CheckQuestion key={q.id} {...q} onAnswer={answer} />) : <CheckClear title={k('clearTitle')} detail={k('clearDetail')} />}
        </div>
      </div>
    </>,
    <TaskCommit
      wayOut={cancel}
      commit={{ label: k('add', { count }), shortLabel: k('addShort', { count }), onPress: () => void add(), enabled: count > 0 }}
      outcome={k('goesIn')}
      blocked={!online ? k('offline') : open > 0 ? k(phone ? 'toAnswer' : 'stillToAnswer', { count: open }) : undefined}
      busy={adding === 'busy' ? k('adding') : undefined}
      failed={adding === 'failed' ? k('failed') : undefined}
    />,
  )
}
