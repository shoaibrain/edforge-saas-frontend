/**
 * Bring scores in (design `academics-classes-marks-bring`), from a spreadsheet: the file is read on this device,
 * each row matched to a student, every doubt asked once, and nothing is written until Add. Reading a photo is off.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CircleAlert, CircleCheck, Download, RefreshCw, Sheet as SheetIcon } from 'lucide-react'
import { Button, CheckClear, ErrorState, ImportNotice, ImportSteps, NoAccess, OfflineBanner, PageHead, Skeleton, SkeletonRows, TaskCommit, TaskPage, useIsPhone, useMediaQuery, useOnlineStatus, useTaskFrame } from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useEnterScores } from '../../../hooks/useEnterScores'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle, publishClassroomCrumb, publishNoTrail, publishTrail } from '../../../lib/classroom-title'
import { paperTitle, typedOf } from '../../../lib/exams/enter-scores'
import { editFromSaved, type MarkEdit } from '../../../lib/exams/marks'
import { Face, NowOnPaper, Question, SheetGrid, Way, quiet } from './parts'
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
  // A refusal is told before a failed read, and only a finished read can say the paper isn't theirs.
  const refusedHere = s.denied || (!s.error && !s.missing && !s.loading && !!s.exam && !s.canEdit)
  useEffect(() => (refusedHere ? publishNoTrail('marks') : undefined), [refusedHere])
  const examId = s.exam?.examId
  const scored = s.exam?.examName ?? ''
  const examsLabel = String(t('enterScores.exams'))
  const here = k('crumb')
  useEffect(() => {
    if (!examId || !title || refusedHere) return
    return publishTrail(`/classrooms/${sectionId}/marks`, [
      { label: examsLabel, path: '/academics/exams' },
      { label: scored, path: `/academics/exams/${examId}` },
      { label: title, path: `/academics/classrooms/${sectionId}/marks?exam=${examId}` },
      { label: here },
    ])
  }, [sectionId, examId, scored, title, examsLabel, here, refusedHere])

  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [unread, setUnread] = useState<{ why: 'columns' | 'file' } | { why: 'twice'; part: string; columns: string } | null>(null)
  const [answers, setAnswers] = useState<Record<string, SheetAnswer>>({})
  const [adding, setAdding] = useState<'idle' | 'busy' | 'failed' | 'partial' | 'changed'>('idle')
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
  const offline = online ? null : <OfflineBanner offline message={k('offline')} className="offline-line [&>svg]:h-4.5 [&>svg]:w-4.5" />
  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage className="px-0">
      {desktop ? <PageHead title={k('title')} sub={sub} /> : <p className="m-0 mb-4 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p>}
      {body}
      {foot}
    </TaskPage>
  )

  const cancel = { label: k('cancel'), onPress: toMarks }
  // The dock is hidden here, so a page with nothing to bring in still carries its way out on touch.
  const leaveOnly = desktop ? undefined : <TaskCommit wayOut={cancel} />
  const refused = frame(<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />, leaveOnly)
  if (s.denied) return refused
  if (s.error || s.missing)
    return frame(
      <ErrorState title={k('errorTitle')} description={k('errorBody')} onRetry={desktop ? s.reload : undefined} size="card" />,
      desktop ? undefined : <TaskCommit wayOut={cancel} commit={{ label: t('common:states.tryAgain'), icon: <RefreshCw aria-hidden="true" className="size-5" />, onPress: s.reload }} />,
    )
  if (!s.loading && !!s.exam && !s.canEdit) return refused
  if (s.loading || !s.exam || !paper)
    return frame(
      <>
        {offline}
        <div role="status" aria-label={k('loading')}>
          <Skeleton className="mb-4.5 h-3 w-2/5" />
          <SkeletonRows rows={5} />
        </div>
      </>,
      leaveOnly,
    )
  const two = phone ? 'block' : desktop ? 'grid grid-cols-2 items-start gap-7' : 'grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start gap-5'
  const steps = (at: string) => (phone ? null : <ImportSteps current={at} className="mb-4.5 [&_[data-state=done]>.rounded-full]:border [&_[data-state=done]>.rounded-full]:border-solid [&_[data-state=done]>.rounded-full]:border-[rgb(var(--text-secondary))]" />)
  // The sheet's own headings, short where two letters tell the parts apart, as the reader takes them.
  const short = (p: { label: string }) => {
    const two = p.label.slice(0, 2).toUpperCase()
    return parts.length > 1 && parts.filter((x) => x.label.slice(0, 2).toUpperCase() === two).length === 1 ? two : p.label
  }
  /** The file as it was read, with the cells still in question marked. */
  const grid = (read: Sheet, marked: ReadonlySet<string>) => (
    <SheetGrid
      phone={phone}
      title={read.fileName}
      rowLabel={k('colRow')}
      columns={[read.heads.name ?? k('colName'), ...(read.heads.number ? [read.heads.number] : []), ...parts.map((p) => read.heads.parts[p.code] ?? p.label)]}
      rows={read.rows.map((r) => ({
        line: r.line,
        cells: [
          { key: 'name', text: r.name || r.number, hit: marked.has(`${r.line}:name`) },
          ...(read.heads.number ? [{ key: 'number', text: r.number, hit: marked.has(`${r.line}:number`) }] : []),
          ...parts.map((p) => ({ key: p.code, text: typedOf({ components: r.values, text: r.values[p.code] }, p.code), hit: marked.has(`${r.line}:${p.code}`) })),
        ],
      }))}
    />
  )
  const valuesOf = (e: MarkEdit) => (e.notTaking ? k('notTaking') : parts.map((p) => typedOf(e, p.code)).filter(Boolean).join(' + '))

  if (added !== null && sheet) {
    const ids = Object.keys(added)
    const landed = sheet.rows.flatMap((r) => {
      const id = r.enrollmentId
      if (!id) return []
      const there = added[id] ?? savedEdits.get(id)
      const value = there ? valuesOf(there) : ''
      return [{ id: `${r.line}`, name: nameOf(id), value: value || k('leftRow'), left: !value }]
    })
    return frame(
      <>
        {steps('add')}
        <div className={two}>
          {grid(sheet, new Set())}
          <div className="flex flex-col gap-5">
            <div className={`flex flex-col items-center px-4 pt-6 text-center ${desktop ? 'pb-12' : 'pb-14'}`}>
              <span role="status" className="sr-only">{k('added', { count: ids.length })}</span>
              {/* The kit's state circle. EmptyState would draw the count as a heading, which this result is not. */}
              <span aria-hidden="true" className="ef-state-circle mb-4">
                <CircleCheck />
              </span>
              <p className="ef-display m-0 text-lg leading-6.5 font-semibold tracking-normal text-[rgb(var(--text-primary))]">{k('added', { count: ids.length })}</p>
              <p className={`mb-0 mt-2 text-sm leading-5 ${quiet}`}>{k('addedBody')}</p>
              {desktop ? <Button variant="filled" className="mt-4" onClick={toMarks}>{k('openScores')}</Button> : null}
            </div>
            {phone ? null : <NowOnPaper title={k('nowIn')} rows={landed.slice(0, 9)} more={landed.length > 9 ? k('andMoreRows', { count: landed.length - 9 }) : undefined} />}
          </div>
        </div>
      </>,
      desktop ? undefined : <TaskCommit wayOut={cancel} commit={{ label: k('openScores'), onPress: toMarks }} />,
    )
  }

  const template = () => download(`${title}.csv`, classSheetCsv(known, parts, { name: k('colName'), number: k('colNumber') }))

  if (!sheet)
    return frame(
      <>
        {offline}
        {steps('bring')}
        {unread && (
          <ImportNotice tone="warning" className="mb-4">
            {unread.why === 'twice'
              ? k('twoColumns', { part: unread.part, columns: unread.columns })
              : k(unread.why === 'columns' ? 'noColumns' : 'unreadable', { parts: parts.map((p) => p.label).join(', ') })}
          </ImportNotice>
        )}
        <div className={two}>
          <div
            className="max-w-160"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              if (online) void take([...e.dataTransfer.files])
            }}
          >
            {online ? <Way icon={SheetIcon} title={k('dropTitle')} body={k('dropBody')} onSelect={() => picker.current?.click()} /> : null}
            <Way icon={Download} title={k('templateTitle')} body={k('templateBody', { parts: new Intl.ListFormat(locale, { type: 'conjunction' }).format(parts.map((p) => p.label)) })} onSelect={template} />
            <p className={`m-0 text-phone-footnote leading-4.5 ${quiet}`}>{k('promise')}</p>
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
            <SheetGrid
              phone={false}
              title={k('classSheet')}
              rowLabel={k('colRow')}
              columns={[k('colName'), k('colNumber'), ...parts.map(short)]}
              rows={known.slice(0, 10).map((r, i) => ({
                line: i + 2,
                cells: [{ key: 'name', text: r.name }, { key: 'number', text: r.examNumber || r.number || '' }, ...parts.map((p) => ({ key: p.code, text: '' }))],
              }))}
              more={known.length > 10 ? k('andMoreStudents', { count: known.length - 10 }) : undefined}
            />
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
    const faces = q.ids.length > 1 ? <div className="mt-2.5 flex flex-wrap gap-0.75">{q.ids.map((id) => <Face key={id} name={nameOf(id)} />)}</div> : null
    const values = q.changes && (
      <ul className="m-0 mt-2.5 list-none p-0 text-sm leading-5 tabular-nums">
        {q.changes.map((c) => (
          <li key={`${c.id}/${c.part}`} className="flex gap-3 border-t-[0.5px] border-solid border-[rgb(var(--separator))] py-1.5">
            <span className="min-w-0 flex-1">{nameOf(c.id)}</span>
            <span className="whitespace-nowrap">
              {k('savedWas', { saved: c.saved ?? k('notTaking') })} · {k('sheetSays')} <b className="font-bold">{c.sheet}</b>
            </span>
          </li>
        ))}
      </ul>
    )
    return {
      id: q.id,
      student: q.ids.length === 1 ? nameOf(q.ids[0]!) : undefined,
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

  const addLabel = k('add', { count })
  const addFailed = adding === 'failed' || adding === 'partial'
  const why = adding === 'failed' ? (
    <>
      <b className="font-bold">{k('failedLead')}</b> {k('failedNothing')}
    </>
  ) : adding === 'partial' ? (
    k('failed')
  ) : undefined
  const ready = count > 0 && open === 0 && online

  return frame(
    <>
      {offline}
      {steps('check')}
      {sheet.left.length > 0 && <ImportNotice tone="neutral" className="mb-4">{k('leftOut', { parts: sheet.left.join(', ') })}</ImportNotice>}
      {sheet.only && <ImportNotice tone="neutral" className="mb-4">{k('firstSheet', { sheet: sheet.only })}</ImportNotice>}
      {already > 0 && <ImportNotice tone="neutral" className="mb-4">{k('already', { count: already })}</ImportNotice>}
      {blank.length > 0 && <ImportNotice tone="neutral" className="mb-4">{k('blank', { count: blank.length, names: blank.map(nameOf).join(', ') })}</ImportNotice>}
      {adding === 'changed' && <ImportNotice tone="warning" className="mb-4">{k('changed')}</ImportNotice>}
      <div className={two}>
        {grid(sheet, marked)}
        <div>
          <span role="status" className="sr-only">{k('ofRows', { n: count, count: sheet.rows.length })}</span>
          <p className="m-0 mb-3.5 flex flex-wrap items-baseline gap-x-2.5">
            <span className="ef-display text-phone-title1 leading-8 font-[650] text-[rgb(var(--text-primary))]">{k('ofRows', { n: count, count: sheet.rows.length })}</span>
            <span className={`text-phone-footnote leading-4.5 ${quiet}`}>{open ? k('readyOpen', { count: open }) : k('readyAll')}</span>
          </p>
          <p className={`-mt-1.5 mb-3.5 text-phone-footnote leading-4.5 ${quiet}`}>{k('matched.lead', { list: matched.join(', ') })}</p>
          {data.length ? data.map((q) => <Question key={q.id} {...q} onAnswer={answer} />) : <CheckClear title={k('clearTitle')} detail={k('clearDetail')} />}
          {/* A save that failed in the hand is said on the foot bar alone. */}
          {addFailed && !desktop ? null : (
            <div className="mt-4 flex items-center gap-3">
              {addFailed ? (
                <p role="alert" className="m-0 flex flex-1 items-center gap-2 text-sm leading-[1.55] text-[rgb(var(--state-danger-fg))]">
                  <CircleAlert aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
                  <span>{why}</span>
                </p>
              ) : (
                <span className={`flex-1 text-phone-footnote leading-4.5 ${quiet}`}>{open ? k('stillToAnswer', { count: open }) : k('goesIn')}</span>
              )}
              {desktop ? (
                <Button variant="filled" className="h-11 text-phone-subhead" disabled={adding === 'busy' || (!addFailed && !ready)} onClick={() => void add()}>
                  {adding === 'busy' ? k('adding') : addFailed ? t('common:states.tryAgain') : addLabel}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </>,
    desktop ? undefined : (
      <TaskCommit
        footnote={!why}
        wayOut={cancel}
        commit={{ label: k('addShort', { count }), onPress: () => void add(), enabled: ready }}
        outcome={k('allAnswered')}
        blocked={open > 0 ? k('toAnswer', { count: open }) : undefined}
        busy={adding === 'busy' ? k('adding') : undefined}
        failed={why}
      />
    ),
  )
}
