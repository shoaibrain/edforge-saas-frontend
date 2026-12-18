/**
 * Check marks (/academics/exams/:examId/check, AC-10, `exams/check-marks.html`).
 * Route trace: shell `academicsRoute` (/academics/$) → academics
 * `examCheckRoute` (/exams/$examId/check) → routes/exams/$examId.check.tsx →
 * this page, on every width. Opened from the exam page's Check marks.
 *
 * The exam coordinator's desk: every paper by class, read off the served
 * enrolments and saved marks: in, being marked ("29 of 36"), or not started.
 * A cell opens that class's mark ledger. Remind their markers posts the
 * marks-not-entered nudge where acadApprovalsInbox is on.
 *
 * Not served yet, so not drawn: Sent for checking / Checked / Locked per
 * paper, Approve and Send back, change requests after approval, who marks
 * each part, and the marks-close day.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bell, Check, ChevronRight, Lock } from 'lucide-react'
import type { EnrollmentResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { useAcadFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { localDigits } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useBreakpoint } from '@edforge/ui'
import { AcademicsPage } from '../../components/common/AcademicsPage'
import { useExamsContext, type ExamsContext } from '../../hooks/useExamsContext'
import { useExam } from '../../hooks/useExams'
import { useExamDetail, type ExamDetailData } from '../../hooks/useExamDetail'
import { useAllSchoolSections } from '../../hooks/useSections'
import { checkDesk, type CheckCell, type CheckRow } from '../../lib/exams/check-desk'
import { readAllPages } from '../../lib/exams/paging'
import { useAcademicsI18n } from '../../lib/i18n'
import { getEnrollments, remindMarkers } from '../../services/academics.service'

const CRUMB = 'edforge:crumb'
const crumb = (segment: string, label: string) => window.dispatchEvent(new CustomEvent(CRUMB, { detail: { segment, label } }))

export function ExamCheckPage() {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.check.${key}`, o)
  const { examId } = useParams({ strict: false }) as { examId: string }
  const ctx = useExamsContext()
  const examQuery = useExam(examId, ctx.schoolId, ctx.perms.view)
  const exam = examQuery.data
  const data = useExamDetail(exam, ctx.schoolId, ctx.perms.view && ctx.perms.transition)

  if (!ctx.perms.view || !ctx.perms.transition || readApiError(examQuery.error).status === 403) {
    return (
      <AcademicsPage title={k('deny')} titleHidden kind="pushed">
        <EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('deny')} description={k('denyBody')} />
      </AcademicsPage>
    )
  }
  if (examQuery.isError) return <AcademicsPage title={k('title')} kind="pushed" state="error" errorTitle={k('error')} onRetry={() => void examQuery.refetch()}>{null}</AcademicsPage>
  if (examQuery.isLoading || !exam || data.papersLoading) return <AcademicsPage title={k('title')} kind="pushed" state="loading">{null}</AcademicsPage>
  return <CheckDesk ctx={ctx} exam={exam} data={data} />
}

function CheckDesk({ ctx, exam, data }: { ctx: ExamsContext; exam: ExamResponseDto; data: ExamDetailData }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.check.${key}`, o)
  const navigate = useNavigate()
  const phone = useBreakpoint() === 'phone'
  const num = (v: number) => localDigits(String(v), ctx.lang)
  const remindOn = useAcadFlag('acadApprovalsInbox')
  const [reminded, setReminded] = useState(false)
  const [reminding, setReminding] = useState(false)

  const marking = exam.status === 'in_progress' || exam.status === 'closed' || exam.status === 'published'
  const enrollments = useQuery({
    queryKey: ['exam-check', 'enrollments', ctx.schoolId, exam.academicYearId],
    queryFn: async () => (await readAllPages<EnrollmentResponseDto>((cursor) => getEnrollments(ctx.schoolId, exam.academicYearId, { limit: 200, cursor }))).items,
    enabled: marking && data.canEnrol,
    staleTime: 60 * 1000,
  })
  const { sections } = useAllSchoolSections(ctx.schoolId, marking ? exam.academicYearId : undefined)
  const sectionNames = useMemo(() => new Map(sections.map((s) => [s.sectionId, s.sectionNumber])), [sections])
  const desk = useMemo(
    () =>
      checkDesk({
        papers: data.papers,
        courses: data.courses,
        grades: exam.gradeLevels ?? [],
        gradeOrder: ctx.gradeOrder,
        enrollments: enrollments.data ?? [],
        sectionNames,
        scores: data.scores.data?.byPaper,
      }),
    [data.papers, data.courses, exam.gradeLevels, ctx.gradeOrder, enrollments.data, sectionNames, data.scores.data],
  )

  useEffect(() => {
    crumb(exam.examId, exam.examName)
    crumb('check', k('title'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- k follows the language
  }, [exam.examId, exam.examName])

  const back = () => void navigate({ to: '/exams/$examId', params: { examId: exam.examId } })
  const classOf = (r: Pick<CheckRow, 'grade' | 'section'>) => (r.section ? `${r.grade} ${r.section}` : r.grade)
  const classFull = (r: Pick<CheckRow, 'grade' | 'section'>) => (r.section ? `${ctx.gradeLabel(r.grade)} ${r.section}` : ctx.gradeLabel(r.grade))
  const open = (c: CheckCell) =>
    void navigate({ to: '/exams/$examId/marks', params: { examId: exam.examId }, search: { paper: c.paper.examCourseId, grade: c.grade, ...(c.sectionId ? { section: c.sectionId } : {}) } as never })

  const remind = async () => {
    setReminding(true)
    try {
      await remindMarkers(ctx.schoolId, { reason: 'marks_not_entered', examId: exam.examId, academicYearId: exam.academicYearId, sectionIds: desk.waitingSections.slice(0, 50) })
      setReminded(true)
      toast.success(k('reminded'))
    } catch (error) {
      toast.error(readApiError(error).status === 403 ? k('remindLeaders') : k('remindFailed'))
    } finally {
      setReminding(false)
    }
  }

  const title = k('title')
  const sub = `${exam.examName} · ${t(`examModule.status.${exam.status}`)}`
  const loading = enrollments.isLoading || data.scores.isLoading
  const failed = enrollments.isError || data.scores.isError

  const body = !marking ? (
    <EmptyState title={k('notYet')} description={k('notYetBody')} />
  ) : !data.canEnrol ? (
    <EmptyState title={k('noRoster')} description={k('noRosterBody')} />
  ) : failed ? (
    <ErrorState size="card" title={k('error')} action={<Button variant="secondary" onClick={() => void (enrollments.refetch(), data.scores.refetch())}>{k('retry')}</Button>} />
  ) : loading ? (
    <div aria-busy="true" className="flex flex-col gap-3">
      {Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden="true" className="h-14 animate-pulse rounded-xl bg-background-tertiary" />)}
    </div>
  ) : desk.total === 0 ? (
    <EmptyState title={k('empty')} description={k('emptyBody')} />
  ) : (
    <>
      {remindOn && desk.none > 0 && exam.status === 'in_progress' && (
        <section aria-labelledby="check-needs" className="mb-5">
          <h2 id="check-needs" className="m-0 mb-2 px-1 text-lg font-semibold text-text-primary">{k('needs')}</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-background-secondary px-4 py-3">
            <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-background-tertiary text-text-secondary">
              <Bell className="h-4 w-4" />
            </span>
            <p className="m-0 min-w-0 flex-1 text-base text-text-primary">{k('notStarted', { count: desk.none, n: num(desk.none) })}</p>
            <Button variant="ghost" size="sm" className="text-tint-ink hover:text-tint-ink" disabled={reminded || reminding} onClick={() => void remind()}>
              {reminded ? k('remindedShort') : k('remind', { count: desk.waitingSections.length, n: num(desk.waitingSections.length) })}
            </Button>
          </div>
        </section>
      )}
      <p className="m-0 mb-4 px-1 text-lg leading-6 text-text-primary">
        {desk.in === desk.total
          ? k('allIn', { count: desk.total, n: num(desk.total) })
          : `${k('lead', { count: desk.total, in: num(desk.in), n: num(desk.total) })} ${k('leadRest', { some: num(desk.some), none: num(desk.none) })}`}
      </p>
      {phone ? <PhoneList rows={desk.rows} subjects={desk.subjects} classOf={classOf} classFull={classFull} onOpen={open} num={num} /> : <Grid rows={desk.rows} subjects={desk.subjects} classOf={classOf} classFull={classFull} onOpen={open} num={num} />}
    </>
  )

  return (
    <AcademicsPage title={title} sub={sub} kind="pushed" back={{ label: exam.examName, onPress: back }} wide>
      {body}
    </AcademicsPage>
  )
}

interface ViewProps {
  rows: readonly CheckRow[]
  subjects: readonly string[]
  classOf: (r: CheckRow) => string
  /** The class as a screen reader names it ("Grade 7 A"). */
  classFull: (r: CheckRow) => string
  onOpen: (c: CheckCell) => void
  num: (v: number) => string
}

function CellBody({ c, num }: { c: CheckCell; num: (v: number) => string }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.check.${key}`, o)
  if (c.state === 'in')
    return (
      <>
        <Check aria-hidden="true" className="h-4.5 w-4.5 text-text-secondary" />
        <span className="sr-only">{k('cellIn', { n: num(c.expected) })}</span>
      </>
    )
  if (c.state === 'some') return <span className="text-sm tabular-nums text-text-primary">{k('cellSome', { entered: num(c.entered), n: num(c.expected) })}</span>
  return <span className="text-sm font-semibold text-state-warning-fg">{k('cellNone')}</span>
}

function Grid({ rows, subjects, classOf, classFull, onOpen, num }: ViewProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.check.${key}`, o)
  return (
    <Table aria-label={k('gridLabel')} className="w-full border-separate border-spacing-0 rounded-2xl bg-background-secondary">
      <TableHeader>
        <TableRow className="border-b-0 hover:bg-transparent">
          <TableHead scope="col" className="h-10 border-b border-separator px-3 text-sm font-semibold text-text-secondary">{k('class')}</TableHead>
          {subjects.map((s) => (
            <TableHead key={s} scope="col" className="h-10 border-b border-separator px-3 text-sm font-semibold text-text-secondary">{s}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.key} className="border-b-0 hover:bg-transparent [&:last-child>td]:border-b-0">
            <TableCell className="border-b border-separator px-3 py-2 text-lg font-semibold text-text-primary">
              <span aria-hidden="true">{classOf(r)}</span>
              <span className="sr-only">{classFull(r)}</span>
            </TableCell>
            {r.cells.map((c, i) => (
              <TableCell key={subjects[i]} className="border-b border-separator px-1.5 py-1">
                {c ? (
                  <button
                    type="button"
                    onClick={() => onOpen(c)}
                    aria-label={`${subjects[i]}, ${classFull(r)}: ${c.state === 'in' ? k('cellIn', { n: num(c.expected) }) : c.state === 'some' ? k('cellSome', { entered: num(c.entered), n: num(c.expected) }) : k('cellNone')}`}
                    className="flex min-h-11 w-full items-center rounded-lg px-1.5 text-left hover:bg-background-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tint"
                  >
                    <CellBody c={c} num={num} />
                  </button>
                ) : (
                  <span aria-hidden="true" className="px-1.5 text-text-tertiary">–</span>
                )}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function PhoneList({ rows, subjects, classOf, classFull, onOpen, num }: ViewProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.check.${key}`, o)
  return (
    <ul className="m-0 list-none rounded-2xl bg-background-secondary p-0">
      {rows.map((r) => {
        const cells = r.cells.filter((c): c is CheckCell => c !== null)
        const done = cells.filter((c) => c.state === 'in').length
        const next = cells.find((c) => c.state !== 'in')
        const nextName = next ? subjects[r.cells.indexOf(next)] : null
        return (
          <li key={r.key} className="border-b border-separator last:border-b-0">
            <button type="button" onClick={() => next && onOpen(next)} disabled={!next} className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left disabled:cursor-default">
              <b className="w-12 shrink-0 text-lg font-semibold text-text-primary">
                <span aria-hidden="true">{classOf(r)}</span>
                <span className="sr-only">{classFull(r)}</span>
              </b>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-text-primary">{k('rowIn', { done: num(done), n: num(cells.length) })}</span>
                <span className="block text-sm text-text-secondary">
                  {next ? `${nextName} · ${next.state === 'some' ? k('cellSome', { entered: num(next.entered), n: num(next.expected) }) : k('cellNone')}` : k('rowAll')}
                </span>
              </span>
              {next && <ChevronRight aria-hidden="true" className="h-4 w-4 text-text-tertiary" />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
