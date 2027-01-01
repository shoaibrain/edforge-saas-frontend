/**
 * Enter scores (design `academics-classes-marks`, Ledger kit): one paper for
 * one class. Desktop: the grid with the side column (the first part's scores
 * so far, worth a look, who enters what). iPad: the grid under the cards in a
 * 900px column. Phone: one
 * answer book at a time, or the class list.
 *
 * Enter and the arrows move through a part, Tab moves across, ⋯ (or the
 * context menu) sets Exempt. THE RULE: an impossible score stops on its box
 * on every way of moving on and never counts as in.
 *
 * With `acadScoreSheets` on: the paper's stages, sending to the checker, and
 * only the parts the server lets this person type in.
 *
 * Not built yet, with what each waits on:
 * - Absent, On leave and Withheld reasons, and "ab": the server records only a
 *   missing score (read as absent) and exempt, not why.
 * - The letter, grade point and "under passing" beside a total: the score read
 *   carries no grade, and the page never works one out.
 * - The score's history and "Ask to change a score": their sheets.
 * - Who enters each part, by name, and the principal's reading banner: #2426.
 * - "7 or 70?" and last term's middle score on the "so far" chart: last term's score for each student (MK asks).
 * - When scores close: no closing time on the exam yet (#2380).
 * - Bring scores in: its own story.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, CircleCheck, Lock, RefreshCw, Undo2, WifiOff } from 'lucide-react'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import {
  AnswerBook,
  AnswerBookField,
  AnswerBookReadOnly,
  BookList,
  Button,
  ChoiceMenu,
  EmptyListShape,
  EmptyState,
  ErrorState,
  ExamNumberField,
  LedgerCard,
  LedgerFresh,
  LedgerGrid,
  LedgerHint,
  LedgerLayout,
  LedgerLook,
  LedgerMoreCell,
  LedgerPartCell,
  LedgerResult,
  LedgerRow,
  LedgerSay,
  LedgerShape,
  LedgerStrip,
  LedgerStudent,
  LedgerTotalCell,
  LedgerWhoLine,
  LedgerBanner,
  Modal,
  NoAccess,
  OfflineBanner,
  PageHead,
  PaperStages,
  ReasonChip,
  SayButton,
  ScoreInput,
  ScoreValue,
  Segmented,
  Skeleton,
  SkeletonRows,
  TaskCommit,
  TaskPage,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
  type ChoiceMenuItem,
} from '@edforge/ui'
import { useEnterScores } from '../../../hooks/useEnterScores'
import { STAGES } from '../../../lib/exams/sheets'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle, publishClassroomCrumb, publishTrail } from '../../../lib/classroom-title'
import { badParts, isIn, nextBook, paperTitle, partFilled, rowTotal, scoreProblem, sheetCounts, typedOf, type ScorePart } from '../../../lib/exams/enter-scores'
import { blankEdit, editFromSaved } from '../../../lib/exams/marks'

const TOUCH = '(hover: none) and (pointer: coarse)'

export function EnterScores({ sectionId, exam: askedExam }: { sectionId: string; exam?: string }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`enterScores.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const dev: 'phone' | 'ipad' | 'desktop' = phone ? 'phone' : touch ? 'ipad' : 'desktop'
  const timeZone = useSchoolSettings()?.timezone
  const online = useOnlineStatus()
  const s = useEnterScores(sectionId, askedExam, k('single'))
  const { parts, rows, order, edits, conflicts, canEdit } = s
  const title = s.section ? paperTitle(s.section) : ''
  const crumb = s.section ? classroomTitle(s.section) : ''

  useFramePage()
  useTaskFrame({ title, onCancel: () => void navigate({ to: '/classrooms/$sectionId', params: { sectionId } }) })
  useDockPlace({ shape: 'task', kind: 'StudentAssessment' })
  useEffect(() => publishClassroomCrumb(sectionId, crumb), [sectionId, crumb])
  const examId = s.exam?.examId
  const scored = s.exam?.examName ?? ''
  const examsLabel = k('exams')
  useEffect(() => {
    if (!examId || !title) return
    return publishTrail(`/classrooms/${sectionId}/marks`, [
      { label: examsLabel, path: '/academics/exams' },
      { label: scored, path: `/academics/exams/${examId}` },
      { label: title },
    ])
  }, [sectionId, examId, scored, title, examsLabel])

  // No paper of this class is being scored: back to the class.
  useEffect(() => {
    if (s.missing) void navigate({ to: '/classrooms/$sectionId', params: { sectionId }, replace: true })
  }, [s.missing, navigate, sectionId])

  const [ask, setAsk] = useState(false)
  const [menu, setMenu] = useState<{ row: string; anchor: HTMLElement } | null>(null)
  const [view, setView] = useState('books')
  const [cur, setCur] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const focusNext = useRef<string | null>(null)

  const nameOf = (id: string) => rows.find((r) => r.enrollmentId === id)?.name ?? ''
  const rowOf = (id: string) => rows.find((r) => r.enrollmentId === id)
  const where = k(`where.${dev === 'desktop' ? 'computer' : dev}`)

  useEffect(() => {
    if (!focusNext.current) return
    const el = document.querySelector<HTMLInputElement>(focusNext.current)
    focusNext.current = null
    if (el) {
      el.focus({ preventScroll: true })
      el.select()
    }
  })

  /** Reads what was typed into a box; true when it can't stand, so the caller stays on the box. */
  const commit = (el: HTMLInputElement): boolean => {
    const id = el.dataset.i!
    const code = el.dataset.p!
    const part = parts.find((p) => p.code === code)
    if (!part) return false
    const raw = el.value.trim()
    const bad = scoreProblem(raw, part) !== null
    if (bad) focusNext.current = `[data-i="${id}"][data-p="${code}"]`
    if (typedOf(edits[id], code).trim() === raw) return bad
    s.setScore(id, code, raw)
    setFresh(bad ? null : id)
    return bad
  }

  const move = (el: HTMLInputElement, dir: number) => {
    const cells = Array.from(document.querySelectorAll<HTMLInputElement>(`input[data-ledger-cell][data-p="${el.dataset.p}"]`))
    const n = cells[cells.indexOf(el) + dir]
    if (!n) return
    n.focus()
    n.select()
    const r = n.getBoundingClientRect()
    if (r.bottom > window.innerHeight - 120 || r.top < 90) n.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
  }

  const book = cur && order.includes(cur) ? cur : (order.find((id) => !isIn(edits[id], parts)) ?? order[0] ?? null)
  const next = () => {
    if (!book || badParts(edits[book], parts).length) return
    setCur(nextBook(order, book, edits, parts))
    setFresh(null)
    focusNext.current = 'input[data-book]'
  }

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (commit(el)) {
        el.select()
        return
      }
      if (el.dataset.book !== undefined) {
        next()
        return
      }
      move(el, e.key === 'ArrowUp' || e.shiftKey ? -1 : 1)
    } else if (e.key === 'Tab') {
      if (commit(el)) e.preventDefault()
    } else if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
      e.preventDefault()
      setMenu({ row: el.dataset.i!, anchor: el })
    }
  }

  const cellProps = (id: string, p: ScorePart, inBook?: boolean) => ({
    'data-i': id,
    'data-p': p.code,
    'data-ledger-cell': inBook ? undefined : '',
    'data-book': inBook ? '' : undefined,
    defaultValue: typedOf(edits[id], p.code),
    key: `${id}-${p.code}-${s.rev[id] ?? 0}-${edits[id]?.notTaking ? 'x' : ''}`,
    onKeyDown: onCellKey,
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      if (document.body.contains(e.currentTarget)) commit(e.currentTarget)
    },
    onContextMenu: (e: React.MouseEvent<HTMLInputElement>) => {
      e.preventDefault()
      setMenu({ row: id, anchor: e.currentTarget })
    },
  })

  const failed = new Set(s.save.failed)
  const say = (id: string): ReactNode => {
    const c = conflicts[id]
    if (c) {
      const p = parts.find((x) => typedOf(c.theirs, x.code) !== typedOf(c.mine, x.code)) ?? parts[0]!
      const theirs = c.theirs.notTaking ? k('exempt') : typedOf(c.theirs, p.code) || '–'
      const mine = c.mine.notTaking ? k('exempt') : typedOf(c.mine, p.code) || '–'
      return (
        <LedgerSay tone="warn">
          {k('conflict', { theirs, part: p.label, time: formatSchoolTime(c.at, { timeZone }), mine })}{' '}
          <SayButton kind="gray" onPress={() => s.resolve(id, 'theirs')}>
            {k('keepTheirs', { value: theirs })}
          </SayButton>
          <SayButton kind="plain" onPress={() => s.resolve(id, 'mine')}>
            {k('useMine', { value: mine })}
          </SayButton>
        </LedgerSay>
      )
    }
    if (edits[id]?.notTaking) return <LedgerSay tone="neutral">{k('exemptLine')}</LedgerSay>
    const bad = fresh === id ? [] : badParts(edits[id], parts)
    if (bad.length)
      return (
        <>
          {bad.map((p) => (
            <LedgerSay key={p.code} tone="danger">
              {scoreProblem(typedOf(edits[id], p.code), p) === 'over' ? k('over', { part: p.label, full: p.full }) : k('half')}
            </LedgerSay>
          ))}
        </>
      )
    // A part still missing isn't worth a word while the row is being typed.
    const left = s.unsaved[id]
    if (left === 'unsent' && online) return <LedgerSay tone="danger">{k('notSaved')}</LedgerSay>
    if (left === 'partial' && fresh !== id) return <LedgerSay tone="neutral">{k('partial')}</LedgerSay>
    return null
  }

  const result = (id: string): ReactNode => {
    if (edits[id]?.notTaking) return null
    const total = rowTotal(edits[id], parts)
    return total === null ? <LedgerResult /> : <LedgerResult value={String(total)} />
  }

  const openMenu = (id: string) => (anchor: HTMLElement) => setMenu({ row: id, anchor })
  const tone = (id: string, p: ScorePart) => (fresh !== id && scoreProblem(typedOf(edits[id], p.code), p) ? ('bad' as const) : undefined)

  const cell = (id: string, p: ScorePart): ReactNode => {
    if (edits[id]?.notTaking)
      return p === parts[0] ? <ReasonChip label={k('exempt')} ariaLabel={k('exemptChip', { name: nameOf(id) })} onPress={canEdit ? openMenu(id) : () => undefined} /> : null
    if (!s.canType(p.code)) return <ScoreValue value={typedOf(edits[id], p.code)} />
    return <ScoreInput {...cellProps(id, p)} tone={tone(id, p)} aria-label={k('partFor', { part: p.label, name: nameOf(id), full: p.full })} />
  }

  const counts = sheetCounts(order, edits, parts)
  const kept = s.keptCount()
  const freshLine = (): ReactNode => {
    if (!online)
      return kept ? (
        <LedgerFresh live icon={<WifiOff aria-hidden="true" />}>
          {k('offlineLine', { count: kept, where })}
        </LedgerFresh>
      ) : null
    if (s.save.state === 'failed')
      return (
        <LedgerSay tone="danger">
          {k('saveFail', { count: failed.size, where })}{' '}
          <SayButton kind="gray" onPress={s.retry}>
            {k('retry')}
          </SayButton>
        </LedgerSay>
      )
    if (s.save.state === 'saving') return <LedgerFresh live>{k('saving')}</LedgerFresh>
    // Never "Saved" over a row the server doesn't hold: a part still blank, an impossible score or an unanswered clash.
    if (Object.keys(s.unsaved).some((id) => id !== fresh) || order.some((id) => !!conflicts[id] || badParts(edits[id], parts).length > 0)) return null
    if (s.save.state === 'saved') return <LedgerFresh live icon={<Check aria-hidden="true" />}>{k('savedNow')}</LedgerFresh>
    const last = [...s.saved.values()].reduce<string | undefined>((a, x) => (x.updatedAt && (!a || x.updatedAt > a) ? x.updatedAt : a), undefined)
    return last ? <LedgerFresh live icon={<Check aria-hidden="true" />}>{k('saved', { time: formatSchoolTime(last, { timeZone }) })}</LedgerFresh> : null
  }

  const sheets = s.sheets
  const stage = sheets ? STAGES.indexOf(sheets.stage) : 0
  const day = (at: string | undefined) => (at ? formatSchoolDate(at, 'monthDay', { timeZone }) : '')
  const bring = () => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId }, search: { ...(s.exam ? { exam: s.exam.examId } : {}), view: 'bring' as const } })
  const strip = (
    <>
      {sheets && dev !== 'phone' ? <PaperStages label={k('stage')} current={stage} steps={STAGES.map((x) => k(`stages.${x}`))} /> : null}
      <LedgerStrip
        facts={parts.map((p) => k('facts', { part: p.label, full: p.full, pass: p.pass })).join(' · ')}
        fresh={freshLine()}
        bring={canEdit ? { label: k('bring'), onPress: bring, menu: false } : undefined}
      />
      {sheets?.returned ? (
        <LedgerBanner icon={<Undo2 aria-hidden="true" />}>{k('returned', { note: sheets.returned.returnNote })}</LedgerBanner>
      ) : null}
      {sheets?.stage === 'submitted' ? (
        <LedgerBanner icon={<CircleCheck aria-hidden="true" />}>{k('sentNote', { date: day(sheets.sentAt) })}</LedgerBanner>
      ) : null}
      {sheets && (sheets.stage === 'checked' || sheets.stage === 'locked') ? (
        <LedgerBanner icon={<Lock aria-hidden="true" />}>{k(sheets.stage === 'locked' ? 'lockedNote' : 'checkedNote')}</LedgerBanner>
      ) : null}
    </>
  )

  const goTo = (id: string) => {
    const r = document.querySelector<HTMLElement>(`tr[data-row="${id}"]`)
    if (r) {
      r.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      r.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true })
    } else setCur(id)
  }

  const looks = (): ReactNode => {
    const out: [string, string][] = []
    for (const id of order) {
      const c = conflicts[id]
      if (c) {
        const p = parts.find((x) => typedOf(c.theirs, x.code) !== typedOf(c.mine, x.code)) ?? parts[0]!
        out.push([id, k('lookConflict', { part: p.label })])
        continue
      }
      const bad = badParts(edits[id], parts)
      if (bad.length) out.push([id, scoreProblem(typedOf(edits[id], bad[0]!.code), bad[0]!) === 'over' ? k('lookOver') : k('half')])
      else if (s.unsaved[id] === 'partial' && fresh !== id) out.push([id, k('partial')])
      else if (s.unsaved[id] === 'unsent' && online) out.push([id, k('notSaved')])
    }
    if (!out.length) return null
    return (
      <LedgerCard title={k('looks')}>
        {out.map(([id, line]) => (
          <LedgerLook key={id} name={nameOf(id)} line={line} onPress={() => goTo(id)} />
        ))}
      </LedgerCard>
    )
  }

  const who = (
    <LedgerCard title={k('who')}>
      {parts.map((p) => (
        <LedgerWhoLine key={p.code} part={p.label} count={k('whoCount', { n: partFilled(order, edits, p.code), all: order.length })} />
      ))}
      {s.isAdmin && canEdit ? <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{k('adminNote')}</p> : null}
    </LedgerCard>
  )

  // The first part's scores as they stand on this page: a look for slips, not a result.
  const shape = (): ReactNode => {
    const p = parts[0]
    if (!p) return null
    const dots = order.flatMap((id) => {
      const typed = typedOf(edits[id], p.code).trim()
      if (edits[id]?.notTaking || !typed || scoreProblem(typed, p)) return []
      const value = Number(typed)
      return [{ key: id, value, low: value < p.pass, fresh: id === fresh, title: `${nameOf(id)} ${typed}` }]
    })
    const sorted = dots.map((d) => d.value).sort((a, b) => a - b)
    const middle = sorted[Math.floor(sorted.length / 2)]
    const under = dots.filter((d) => d.low).length
    const caption = middle === undefined ? k('shape.empty') : `${k('shape.middle', { value: middle })} ${under ? k('shape.under', { count: under }) : k('shape.none')}`
    return (
      <LedgerCard title={k('shape.title', { part: p.label })}>
        <LedgerShape
          dots={dots}
          outOf={p.full}
          pass={p.pass}
          passLabel={k('shape.pass', { value: p.pass })}
          label={middle === undefined ? caption : k('shape.label', { count: dots.length, part: p.label, middle, under })}
          caption={caption}
        />
      </LedgerCard>
    )
  }

  const line = (id: string) => {
    const n = rowOf(id)?.studentNumber
    const exam = rowOf(id)?.examNumber
    // Some schools' numbers already begin "ID".
    return [exam ? k('examNumber', { number: exam }) : '', n ? (/^id\b/i.test(n) ? n : k('line', { id: n })) : ''].filter(Boolean).join(' · ')
  }

  const grid = (
    <>
      <LedgerGrid
        studentLabel={k('student')}
        parts={parts.map((p) => ({ id: p.code, label: p.label, outOf: p.full }))}
        total={{ label: k('total'), outOf: parts.reduce((a, p) => a + p.full, 0) }}
        moreLabel={canEdit ? k('more') : undefined}
      >
        {order.map((id) => (
          <LedgerRow key={id} rowId={id} current={id === book && dev === 'desktop' && canEdit}>
            <LedgerStudent name={nameOf(id)} line={line(id)} say={say(id)} />
            {parts.map((p) => (
              <LedgerPartCell key={p.code}>{cell(id, p)}</LedgerPartCell>
            ))}
            <LedgerTotalCell>{result(id)}</LedgerTotalCell>
            {canEdit ? <LedgerMoreCell label={k('moreFor', { name: nameOf(id) })} onPress={openMenu(id)} /> : null}
          </LedgerRow>
        ))}
      </LedgerGrid>
      <LedgerHint>{canEdit ? k('hint') : ''}</LedgerHint>
    </>
  )

  const value = (id: string) => (edits[id]?.notTaking ? k('exempt') : parts.map((p) => typedOf(edits[id], p.code) || '–').join(' + '))
  const bookRow = (id: string) => ({ id, name: nameOf(id), line: line(id), value: value(id) })

  const phoneBody = (): ReactNode => {
    const seg = (
      <Segmented
        pressed
        className="mb-3.5"
        aria-label={k('show')}
        value={view}
        onChange={setView}
        options={[
          { value: 'books', label: k('books') },
          { value: 'list', label: k('list') },
        ]}
      />
    )
    const open = (id: string) => {
      setCur(id)
      setView('books')
    }
    if (view === 'list' || !book)
      return (
        <>
          {seg}
          <BookList rows={order.map(bookRow)} onOpen={open} />
        </>
      )
    const recent = order.filter((x) => isIn(edits[x], parts) && x !== book).slice(-3).reverse()
    return (
      <>
        {seg}
        {order.some((id) => rowOf(id)?.examNumber) ? (
          <ExamNumberField
            label={k('findByNumber')}
            placeholder={k('findPlaceholder')}
            onInput={(value) => {
              const hit = order.find((id) => rowOf(id)?.examNumber === value.trim())
              if (hit) open(hit)
            }}
          />
        ) : null}
        <AnswerBook
          name={nameOf(book)}
          line={line(book)}
          say={say(book)}
          result={result(book)}
          reason={canEdit && !edits[book]?.notTaking ? { label: k('menu.open'), onPress: openMenu(book) } : undefined}
          next={{ label: k('next'), onPress: next }}
        >
          {edits[book]?.notTaking ? (
            <div className="my-3.5">
              <ReasonChip label={k('exempt')} ariaLabel={k('exemptChip', { name: nameOf(book) })} onPress={canEdit ? openMenu(book) : () => undefined} />
            </div>
          ) : (
            parts.map((p) =>
              s.canType(p.code) ? (
                <AnswerBookField key={p.code} label={k('facts', { part: p.label, full: p.full, pass: p.pass }).split(',')[0]!}>
                  <ScoreInput big {...cellProps(book, p, true)} tone={tone(book, p)} aria-label={k('partForShort', { part: p.label, name: nameOf(book) })} />
                </AnswerBookField>
              ) : (
                <AnswerBookReadOnly key={p.code} label={`${p.label} /${p.full}`} value={typedOf(edits[book], p.code) || '–'} />
              ),
            )
          )}
        </AnswerBook>
        <h2 className="mx-1 mt-5 mb-1 font-display text-lg leading-6.5 font-semibold [font-variation-settings:'wdth'_88]">{k('justIn')}</h2>
        <BookList rows={recent.map(bookRow)} onOpen={open} />
        <p className="m-0 px-1 py-3 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{k('booksIn', { n: counts.in, all: counts.all })}</p>
      </>
    )
  }

  const reasonItems: ChoiceMenuItem[] = [
    { id: '', label: k('menu.score'), line: k('menu.scoreLine') },
    { id: 'exempt', label: k('menu.exempt'), line: k('menu.exemptLine') },
  ]
  const closeMenu = useCallback(() => setMenu(null), [])
  const menuEl = menu ? (
    <ChoiceMenu
      anchor={menu.anchor}
      label={nameOf(menu.row)}
      items={reasonItems}
      checked={edits[menu.row]?.notTaking ? 'exempt' : ''}
      onClose={closeMenu}
      onChoose={(id) => {
        const row = menu.row
        setMenu(null)
        const was = s.saved.get(row)
        const paper = s.paper ? { examCourseId: s.paper.examCourseId, maxMarks: s.paper.maxMarks, passingMarks: s.paper.passingMarks, components: s.paper.components } : null
        if (!paper) return
        if (id === 'exempt') s.setRow(row, { ...blankEdit(paper), notTaking: true })
        else if (edits[row]?.notTaking) s.setRow(row, was && !was.notTaking ? editFromSaved(was, paper) : blankEdit(paper))
      }}
    />
  ) : null

  const examName = s.exam?.examName ?? ''
  const head =
    dev === 'desktop' ? (
      <PageHead title={title} sub={examName} />
    ) : (
      <p className="m-0 mb-4 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{(dev === 'phone' ? `${title} · ` : '') + examName}</p>
    )

  const frame = (body: ReactNode, foot?: ReactNode) => (
    // The frame already sets the phone's and the desktop's side margins.
    <TaskPage className={dev === 'ipad' ? 'pt-2' : 'px-0'}>
      <div className={dev === 'ipad' ? 'mx-auto max-w-225' : undefined}>
        {head}
        {body}
      </div>
      {foot}
      {menuEl}
    </TaskPage>
  )

  const cancel = { label: k('cancel'), onPress: () => void navigate({ to: '/classrooms/$sectionId', params: { sectionId } }) }
  // The dock is hidden here, so a page with nothing to score still carries its way out on touch.
  const leaveOnly = dev === 'desktop' ? undefined : <TaskCommit wayOut={cancel} />

  if (s.denied)
    return frame(<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />, leaveOnly)
  if (s.error)
    return frame(
      <ErrorState title={k('errorTitle')} description={k('errorBody')} onRetry={dev === 'desktop' ? s.reload : undefined} size="card" />,
      dev === 'desktop' ? undefined : <TaskCommit wayOut={cancel} commit={{ label: t('common:states.tryAgain'), icon: <RefreshCw aria-hidden="true" className="size-5" />, onPress: s.reload }} />,
    )
  if (s.loading || s.missing || !s.exam)
    return frame(
      <div role="status" aria-label={k('loading')}>
        <Skeleton className="mb-2.5 h-2.5 w-3/5 rounded-full" />
        <div className="h-5" />
        <SkeletonRows rows={9} className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]" />
      </div>,
      leaveOnly,
    )

  // Send: every score of the parts being sent is in, and nothing is waiting on an answer. A student
  // with no score reads as absent on the server, so sending with blanks asks first.
  const sendable = sheets?.toSend ?? []
  const codes = sendable.map((x) => x.part)
  const sendParts = parts.filter((p) => codes.includes(p.code))
  const left = sendParts.length ? order.filter((id) => !edits[id]?.notTaking && sendParts.some((p) => typedOf(edits[id], p.code).trim() === '')).length : 0
  const stuck = order.some((id) => !!conflicts[id] || badParts(edits[id], parts).length > 0) || s.save.state === 'saving' || s.save.state === 'failed' || kept > 0
  const sendCommit =
    sheets && sendable.length && left < order.length
      ? {
          label: k('send', { count: order.length - left }),
          shortLabel: k('sendShort'),
          enabled: online && !stuck,
          onPress: () => (left ? setAsk(true) : void sheets.send(false)),
        }
      : sheets?.stage === 'submitted'
        ? { label: k('sent'), enabled: false, onPress: () => undefined }
        : undefined
  const sendProps = {
    commit: sendCommit,
    blocked: sendCommit && sheets?.sending !== 'failed' && stuck ? k('answerFirst') : undefined,
    busy: sheets?.sending === 'busy' ? k('sending') : undefined,
    failed: sheets?.sending === 'failed' ? k('sendFail') : undefined,
  }
  const confirm = (
    <Modal open={ask} onClose={() => setAsk(false)} title={k('missingTitle', { count: left })} description={k('missingBody')} presentation={dev === 'phone' ? 'sheet' : 'dialog'} size="sm" question showCloseButton={false}>
      <div className="mt-1 flex justify-end gap-2">
        <Button variant="gray" onClick={() => setAsk(false)}>
          {k('keepEntering')}
        </Button>
        <Button
          variant="filled"
          onClick={() => {
            setAsk(false)
            void sheets?.send(true)
          }}
        >
          {k('sendAnyway')}
        </Button>
      </div>
    </Modal>
  )

  const nothing = s.saved.size === 0 && order.every((id) => !edits[id]?.notTaking && parts.every((p) => !typedOf(edits[id], p.code)))
  const booksLine = dev === 'phone' && view === 'books'
  const outcome = canEdit ? (left && !booksLine ? k('left', { count: left }) : k('booksIn', { n: counts.in, all: counts.all })) : k('reading', { n: counts.in, all: counts.all })
  const foot =
    dev === 'desktop' ? (
      sendCommit ? <TaskCommit wayOut={cancel} outcome={outcome} {...sendProps} /> : null
    ) : nothing ? (
      <TaskCommit wayOut={cancel} />
    ) : (
      <TaskCommit wayOut={cancel} outcome={outcome} footnote {...sendProps} />
    )
  const touchFoot = (
    <>
      {foot}
      {confirm}
    </>
  )
  const offline = online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />

  if (nothing && !canEdit)
    return frame(
      <>
        {strip}
        <EmptyListShape columns={[k('student'), ...parts.map((p) => `${p.label} /${p.full}`), k('total')]} leads={order.slice(0, 4).map(nameOf)}>
          <EmptyState size="inline" title={k('emptyTitle')} />
        </EmptyListShape>
      </>,
      touchFoot,
    )

  if (dev === 'phone') return frame(<>{offline}{strip}{phoneBody()}</>, touchFoot)
  const look = looks()
  if (dev === 'ipad')
    return frame(
      <>
        {offline}
        {strip}
        <div className="mb-4">{shape()}</div>
        {look ? <div className="mb-4">{look}</div> : null}
        {grid}
      </>,
      touchFoot,
    )
  return frame(
    <>
      {offline}
      {strip}
      <LedgerLayout
        grid={grid}
        rail={
          <>
            <div>{shape()}</div>
            {look ? <div>{look}</div> : null}
            {who}
          </>
        }
      />
    </>,
    touchFoot,
  )
}
