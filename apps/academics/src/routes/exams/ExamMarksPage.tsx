/**
 * Enter marks (/academics/exams/:examId/marks, AC-10, `classes/marks.html`).
 * Route trace: shell `academicsRoute` (/academics/$) → academics
 * `examMarksRoute` (/exams/$examId/marks) → routes/exams/$examId.marks.tsx →
 * this page, on every width. `?paper=` names the paper (exam course),
 * `?grade=` its grade and `?section=` one class of it.
 *
 * A task screen: one paper's ledger the way the answer books come out of the
 * bag. A computer gets the ledger with the paper's shape and the marks worth
 * a look beside it; an iPad stacks them above it; a phone enters one answer
 * book at a time. Marks are kept on the device as they are typed and sent a
 * moment later while online.
 *
 * Not served yet, so not drawn: the marking lifecycle and Send for checking,
 * a marker per part, absent / leave / withheld kinds, a mark's history,
 * change requests after lock, retest sittings, symbol numbers (MK-1..MK-17)
 * and reading a photo of the mark slip (MK-13).
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Check, CloudOff, Download, Lock, Loader2 } from 'lucide-react'
import type { ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { formatSchoolTime, localDigits } from '@edforge/date-utils'
import { Button, CursorPager, EmptyState, ErrorState, InlineAlert, useBreakpoint, useMediaQuery, useTaskFrame } from '@edforge/ui'
import { AcademicsPage } from '../../components/common/AcademicsPage'
import { BringMarks } from '../../components/exams/marks/BringMarks'
import { MarkBook } from '../../components/exams/marks/MarkBook'
import { MarkLedger } from '../../components/exams/marks/MarkLedger'
import { MarkMenu } from '../../components/exams/marks/MarkMenu'
import { LooksCard, ShapeCard } from '../../components/exams/marks/MarkRail'
import { MarkSaveNotes } from '../../components/exams/marks/MarkSaveNotes'
import type { LedgerWords } from '../../components/exams/marks/MarkSay'
import { ledgerParts, ledgerRow, withText } from '../../components/exams/marks/ledger-model'
import { markSheetFile } from '../../components/exams/marks/mark-sheet-file'
import { useMarkSheet } from '../../components/exams/marks/useMarkSheet'
import { useExamsContext, type ExamsContext } from '../../hooks/useExamsContext'
import { useExam } from '../../hooks/useExams'
import { useExamDetail, useMyExamCourseIds, type ExamDetailData } from '../../hooks/useExamDetail'
import { useLastTermMarks } from '../../hooks/useLastTermMarks'
import { saveFile } from '../../lib/download'
import { examAbilities, type ExamAbilities } from '../../lib/exams/abilities'
import { lastTermOnPart, leadPart, middleMark } from '../../lib/exams/mark-look'
import { dayHead } from '../../lib/exams/routine'
import { validateExamMarksSearch, type ExamMarksSearch } from '../../lib/exams/search'
import { useAcademicsI18n } from '../../lib/i18n'

const CRUMB = 'edforge:crumb'
const crumb = (segment: string, label: string) => window.dispatchEvent(new CustomEvent(CRUMB, { detail: { segment, label } }))

export function ExamMarksPage() {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.ledger.${key}`, o)
  const { examId } = useParams({ strict: false }) as { examId: string }
  const search = validateExamMarksSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const ctx = useExamsContext()
  const examQuery = useExam(examId, ctx.schoolId, ctx.perms.view)
  const exam = examQuery.data
  const data = useExamDetail(exam, ctx.schoolId, ctx.perms.view)
  const scoped = ctx.perms.enterMarks && !ctx.perms.transition
  const mine = useMyExamCourseIds(exam, ctx.schoolId, scoped)
  const abilities = examAbilities({ can: ctx.perms, status: exam?.status, mine })

  if (!ctx.perms.view || readApiError(examQuery.error).status === 403) {
    return (
      <AcademicsPage title={k('deny')} titleHidden kind="pushed">
        <EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('deny')} description={k('denyBody')} />
      </AcademicsPage>
    )
  }
  if (examQuery.isError) return <AcademicsPage title={k('error')} titleHidden kind="pushed" state="error" errorTitle={k('error')} onRetry={() => void examQuery.refetch()}>{null}</AcademicsPage>
  if (examQuery.isLoading || !exam || data.papersLoading) {
    return <AcademicsPage title="" titleHidden kind="pushed" state="loading">{null}</AcademicsPage>
  }
  const papers = [...data.papers].sort((a, b) => Number(mine ? !mine.has(a.courseId) : 0) - Number(mine ? !mine.has(b.courseId) : 0))
  const paper = papers.find((p) => p.examCourseId === search.paper) ?? (search.paper ? undefined : papers[0])
  if (!paper) {
    return (
      <AcademicsPage title={k('noPaper')} kind="pushed">
        <EmptyState title={k('noPaper')} description={k('noPaperBody')} />
      </AcademicsPage>
    )
  }
  return <MarksScreen key={paper.examCourseId} ctx={ctx} exam={exam} data={data} abilities={abilities} paper={paper} search={search} />
}

interface ScreenProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  paper: ExamCourseResponseDto
  search: ExamMarksSearch
}

function MarksScreen({ ctx, exam, data, abilities, paper, search }: ScreenProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.ledger.${key}`, o)
  const navigate = useNavigate()
  const breakpoint = useBreakpoint()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const phone = breakpoint === 'phone'
  const rail = breakpoint === 'desktop' && !touch
  const course = data.courses.find((c) => c.courseId === paper.courseId)
  const grades = exam.gradeLevels ?? []
  const paperGrades = course?.gradeLevels?.length ? grades.filter((g) => course.gradeLevels.includes(g)) : grades
  const grade = search.grade && paperGrades.includes(search.grade) ? search.grade : paperGrades[0] ?? ''
  const sheet = useMarkSheet({ ctx, exam, data, abilities, paper, grade, section: search.section })
  const last = useLastTermMarks(exam, paper.courseId, grade, !!grade)
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())

  const num = (v: number) => localDigits(String(v), ctx.lang)
  const w: LedgerWords = { t: k, num, time: (iso) => formatSchoolTime(iso, { language: ctx.lang }) }
  const subject = course?.courseName ?? paper.courseName ?? paper.courseCode ?? ''
  const sectionName = search.section ? sheet.sections.find((s) => s.sectionId === search.section)?.sectionNumber : undefined
  const klass = sectionName ? `${grade} ${sectionName}` : ctx.gradeLabel(grade)
  const title = k('title', { subject, class: klass })
  const day = paper.sittingDate ? (() => {
    const h = dayHead(paper.sittingDate, ctx.calendar, ctx.lang)
    return `${h.weekday} ${h.day} ${h.month}`
  })() : null
  const sub = day ? k('sub', { exam: exam.examName, day }) : exam.examName

  useEffect(() => {
    crumb(exam.examId, exam.examName)
    crumb('marks', search.bring ? k('bring') : title)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- k follows the language
  }, [exam.examId, exam.examName, title, search.bring])

  const leave = () => void navigate({ to: '/exams/$examId', params: { examId: exam.examId } })
  const backToLedger = () =>
    void navigate({ to: '/exams/$examId/marks', params: { examId: exam.examId }, search: { paper: search.paper, grade: search.grade, section: search.section } as never })
  const shellBar = useTaskFrame({ title: search.bring ? k('bring') : title, onCancel: search.bring ? backToLedger : leave })

  const parts = useMemo(() => (sheet.mp ? ledgerParts(sheet.mp, t('examModule.ledger.wholeLabel')) : []), [sheet.mp, t])
  const lead = leadPart(paper)
  const rows = useMemo(
    () =>
      sheet.rows.map((e) =>
        ledgerRow(e, sheet.edits[e.enrollmentId], parts, paper.maxMarks, {
          number: sheet.inSection.get(e.studentId)?.studentNumber,
          last: last ? lastTermOnPart(last.byEnrollment.get(e.enrollmentId), last.paper, lead) : null,
          kept: kept.has(e.enrollmentId),
          other: sheet.others.find((o) => o.enrollmentId === e.enrollmentId) ?? null,
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lead follows paper
    [sheet.rows, sheet.edits, sheet.inSection, sheet.others, parts, paper, last, kept],
  )
  const lastMiddle = useMemo(
    () => (last ? middleMark(sheet.rows.flatMap((e) => {
      const v = lastTermOnPart(last.byEnrollment.get(e.enrollmentId), last.paper, lead)
      return v === null ? [] : [v]
    })) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lead follows paper
    [last, sheet.rows, paper],
  )

  const act = {
    onType: (id: string, code: string, text: string) => sheet.setEdit(id, (cur) => withText(cur, code, text)),
    onExempt: (id: string, on: boolean) => sheet.setNotTaking(id, on),
    onFix: (id: string, code: string, value: number) => sheet.setEdit(id, (cur) => withText(cur, code, String(value))),
    onKeep: (id: string) => setKept((s) => new Set([...s, id])),
    onOther: (id: string, keep: 'theirs' | 'mine') => sheet.resolveOther(id, keep),
  }
  const goTo = (id: string) => {
    const row = document.querySelector<HTMLElement>(`[data-row="${id}"]`)
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    row?.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true })
  }

  const inCount = rows.filter((r) => r.entered).length
  const opened = exam.status === 'in_progress'
  const canType = sheet.canType
  const device = phone ? 'phone' : touch ? 'ipad' : 'computer'

  const download = () => {
    const file = markSheetFile(rows, parts, { student: k('sheetStudent'), number: k('sheetNumber') })
    saveFile(new Blob([file], { type: 'text/csv;charset=utf-8' }), `${k('fileName', { subject, class: klass })}.csv`)
    toast.success(k('download'))
  }

  const setBring = (to: 'sheet' | undefined) =>
    void navigate({ to: '/exams/$examId/marks', params: { examId: exam.examId }, search: { paper: search.paper, grade: search.grade, section: search.section, ...(to ? { bring: to } : {}) } as never })
  const bringing = search.bring === 'sheet' && canType && rows.length > 0
  const applySheet = (marks: ReadonlyArray<{ id: string; values: Record<string, string> }>) => {
    for (const m of marks)
      sheet.setEdit(m.id, (cur) => {
        let edit = cur?.notTaking ? undefined : cur
        for (const p of parts) if (m.values[p.code]) edit = withText(edit, p.code, m.values[p.code] as string)
        return edit ?? cur ?? {}
      })
  }

  const savedState = !canType ? null : !sheet.online && sheet.pending > 0 ? (
    <span aria-live="polite" className="inline-flex items-center gap-1 text-sm text-text-secondary">
      <CloudOff aria-hidden="true" className="h-4 w-4" />
      {k('offline', { count: sheet.pending, device: k(`device.${device}`) })}
    </span>
  ) : sheet.saving || sheet.pending > 0 ? (
    <span aria-live="polite" className="inline-flex items-center gap-1 text-sm text-text-secondary">
      <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
      {k('saving')}
    </span>
  ) : sheet.savedAt ? (
    <span aria-live="polite" className="inline-flex items-center gap-1 text-sm text-text-secondary">
      <Check aria-hidden="true" className="h-4 w-4" />
      {k('saved', { time: formatSchoolTime(new Date(sheet.savedAt), { language: ctx.lang }) })}
    </span>
  ) : null

  const strip = (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm text-text-secondary">
        {parts.length === 1 && !paper.components?.length
          ? k('whole', { full: num(parts[0]?.full ?? 0), pass: num(parts[0]?.pass ?? 0) })
          : parts.map((p) => k('part', { label: p.label, full: num(p.full), pass: num(p.pass) })).join(' · ')}
      </span>
      <span className="flex-1" />
      {savedState}
      {canType && rows.length > 0 && (
        <MarkMenu
          label={k('bring')}
          items={[
            { id: 'sheet', label: k('bringSheet'), hint: k('bringSheetHint'), onSelect: () => setBring('sheet') },
            { id: 'download', label: k('download'), hint: k('downloadHint'), onSelect: download },
          ]}
          trigger={({ toggle, props }) => (
            <Button variant="ghost" size="sm" {...props} onClick={toggle} className="text-tint-ink hover:text-tint-ink">
              <Download aria-hidden="true" className="h-4 w-4" />
              {k('bring')}
            </Button>
          )}
        />
      )}
    </div>
  )

  const notes = (
    <div className="mb-4 flex flex-col gap-3 empty:hidden">
      {!opened && (exam.status === 'closed' || exam.status === 'published') && (
        <p className="m-0 inline-flex items-center gap-1.5 text-sm text-text-secondary">
          <Lock aria-hidden="true" className="h-4 w-4" />
          {k('locked', { status: t(`examModule.status.${exam.status}`) })}
        </p>
      )}
      {opened && !sheet.writable && sheet.canRoster && (
        <div role="note" className="rounded-xl bg-background-tertiary px-4 py-3 text-sm leading-5 text-text-primary">{k('notYours', { subject })}</div>
      )}
      {!sheet.canRoster && <InlineAlert variant="info" title={t('examModule.marks.noRosterTitle')}>{t('examModule.marks.noRosterBody')}</InlineAlert>}
      {sheet.saveFailed && (
        <div className="flex flex-col items-start gap-2">
          <MarkSaveNotes saveFailed={sheet.saveFailed} />
          <Button size="sm" variant="secondary" onClick={sheet.retry}>{k('retry')}</Button>
        </div>
      )}
    </div>
  )

  const notOpenYet = exam.status === 'draft' || exam.status === 'scheduled'
  const body = notOpenYet ? (
    <EmptyState title={k('closedTitle')} description={day ? k('closedBody', { subject, class: klass, day }) : k('closedNoDay')} />
  ) : sheet.roster.isError || data.scores.isError ? (
    <ErrorState size="card" title={k('error')} action={<Button variant="secondary" onClick={() => void (sheet.roster.refetch(), data.scores.refetch())}>{k('retry')}</Button>} />
  ) : sheet.roster.isLoading || !data.scores.isComplete ? (
    <div aria-busy="true" className="flex flex-col gap-3">
      {Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden="true" className="h-15 animate-pulse rounded-xl bg-background-secondary" />)}
    </div>
  ) : rows.length === 0 ? (
    <p className="text-sm text-text-secondary">{k('noStudents')}</p>
  ) : phone ? (
    <>
      <MarkBook rows={rows} canType={canType} w={w} {...act} />
      <p className="m-0 px-1 py-3 text-sm text-text-secondary">{k(canType ? 'booksIn' : 'readingIn', { n: num(inCount), all: num(rows.length) })}</p>
    </>
  ) : rail ? (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-7">
      <div>
        <MarkLedger rows={rows} parts={parts} full={paper.maxMarks} canType={canType} w={w} {...act} />
        {canType && <p className="m-0 px-1 py-2.5 text-sm leading-4.5 text-text-tertiary">{k('hint')}</p>}
      </div>
      <aside className="sticky top-19 flex flex-col gap-5">
        <ShapeCard rows={rows} part={parts[0] ?? { code: '', label: '', full: paper.maxMarks, pass: paper.passingMarks }} lastMiddle={lastMiddle} w={w} />
        <LooksCard rows={rows} w={w} onGo={goTo} />
      </aside>
    </div>
  ) : (
    <>
      <ShapeCard rows={rows} part={parts[0] ?? { code: '', label: '', full: paper.maxMarks, pass: paper.passingMarks }} lastMiddle={lastMiddle} w={w} className="mb-4" />
      <LooksCard rows={rows} w={w} onGo={goTo} className="mb-4" />
      <MarkLedger rows={rows} parts={parts} full={paper.maxMarks} canType={canType} w={w} {...act} />
      {canType && <p className="m-0 px-1 py-2.5 text-sm leading-4.5 text-text-tertiary">{k('hint')}</p>}
    </>
  )

  const pager = sheet.cursors.length > 1 || sheet.roster.data?.next ? (
    <CursorPager
      hasPrev={sheet.cursors.length > 1}
      hasNext={!!sheet.roster.data?.next}
      onPrev={() => sheet.setCursors((c) => c.slice(0, -1))}
      onNext={() => sheet.setCursors((c) => [...c, sheet.roster.data?.next])}
      labels={{ previous: k('prev'), next: k('nextPage'), nav: k('pages') }}
    />
  ) : null

  const content = bringing ? (
    <BringMarks
      rows={rows}
      parts={parts}
      className={klass}
      w={{ t: (key, o) => t(`examModule.bring.${key}`, o), num }}
      onDownload={download}
      onApply={applySheet}
      onClose={() => setBring(undefined)}
    />
  ) : (
    <>
      {strip}
      {notes}
      {body}
      {pager}
    </>
  )

  if (shellBar) {
    return (
      <div data-academics-page="" className={phone ? 'flex flex-col px-4 pb-10 pt-2' : 'mx-auto flex w-full max-w-225 flex-col px-6 pb-12 pt-2'}>
        <h1 className="sr-only">{bringing ? k('bring') : title}</h1>
        <p className="m-0 mb-4 text-sm text-text-secondary">{phone ? `${title} · ${sub}` : sub}</p>
        {content}
      </div>
    )
  }
  return (
    <AcademicsPage title={bringing ? k('bring') : title} sub={bringing ? `${title} · ${sub}` : sub} kind="pushed" back={{ label: exam.examName, onPress: leave }} wide>
      {content}
    </AcademicsPage>
  )
}
