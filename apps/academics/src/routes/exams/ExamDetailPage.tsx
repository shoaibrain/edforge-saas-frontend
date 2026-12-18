/**
 * The exam (/academics/exams/:examId, AC-12, `exams/exam.html`). Route trace:
 * shell `academicsRoute` (/academics/$) → academics `examDetailRoute`
 * (/exams/$examId) → routes/exams/$examId.tsx → this page, on every width.
 *
 * The lifecycle card, then the routine: the papers by day, as columns on a
 * wide screen and a day strip on a phone. Marks are entered on the mark
 * ledger (AC-10, /exams/$examId/marks), where an older `?tab=marks` link is
 * sent on. The results are their own page (AC-13).
 */
import { useEffect, useMemo } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Eye, ListChecks, Lock, PenLine } from 'lucide-react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client/errors'
import { Button, EmptyState, LoadingState } from '@edforge/ui'
import { ExamHero } from '../../components/exams/detail/ExamHero'
import { ExamRoutine } from '../../components/exams/routine/ExamRoutine'
import { openRoutinePrint, routineHtml, routineSheet } from '../../components/exams/routine/routine-sheet'
import { examGrades } from '../../components/exams/list/examsSheet'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useExam } from '../../hooks/useExams'
import { useExamDetail, useMyExamCourseIds } from '../../hooks/useExamDetail'
import { useAllResultCards } from '../../hooks/useResultCards'
import { useSchoolProfile } from '../../hooks/useSchool'
import { examAbilities } from '../../lib/exams/abilities'
import { cardStats } from '../../lib/exams/cards'
import { dayHead, examRoutine } from '../../lib/exams/routine'
import { validateExamDetailSearch } from '../../lib/exams/search'
import { useAcademicsI18n } from '../../lib/i18n'

export function ExamDetailPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const { examId } = useParams({ strict: false }) as { examId: string }
  const search = validateExamDetailSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const ctx = useExamsContext()
  const examQuery = useExam(examId, ctx.schoolId, ctx.perms.view)
  const exam = examQuery.data
  const data = useExamDetail(exam, ctx.schoolId, ctx.perms.view)
  const scoped = ctx.perms.enterMarks && !ctx.perms.transition
  const mine = useMyExamCourseIds(exam, ctx.schoolId, scoped)
  const abilities = examAbilities({ can: ctx.perms, status: exam?.status, mine })
  const generated = exam?.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, !!exam && generated && ctx.perms.viewCards)
  const stats = cardStats(cards.data?.items ?? null, ctx.scheme)
  const profile = useSchoolProfile(ctx.schoolId || null)
  const routine = useMemo(() => examRoutine(data.papers, data.courses, exam?.gradeLevels ?? [], ctx.gradeOrder), [data.papers, data.courses, exam?.gradeLevels, ctx.gradeOrder])

  const oldMarksLink = search.tab === 'marks'
  useEffect(() => {
    if (oldMarksLink) void navigate({ to: '/exams/$examId/marks', params: { examId }, search: { paper: search.paper, grade: search.grade, section: search.section } as never, replace: true })
  }, [oldMarksLink, navigate, examId, search.paper, search.grade, search.section])

  if (!ctx.perms.view || readApiError(examQuery.error).status === 403) {
    return <div className="p-6"><EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={t('examModule.list.refused.title')} description={t('examModule.list.refused.body')} /></div>
  }
  if (examQuery.isLoading) return <LoadingState className="py-24" label={t('examModule.detail.loading')} />
  if (!exam) return <div className="p-6"><EmptyState title={t('examModule.detail.notFoundTitle')} description={t('examModule.detail.notFoundDescription')} /></div>

  const draftCards = cards.data?.items ? cards.data.items.filter((c) => c.status === 'draft').length : null
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.page.${key}`, o)
  const toResults = () => void navigate({ to: '/exams/$examId/results', params: { examId } })

  const anyMarks = exam.status === 'in_progress' && data.papers.some((p) => abilities.enterMarks(p.courseId))
  const results = (exam.status === 'closed' || exam.status === 'published') && ctx.perms.viewCards
  const toMarks = () => {
    const first = data.papers.find((p) => abilities.enterMarks(p.courseId))
    void navigate({ to: '/exams/$examId/marks', params: { examId }, search: { paper: first?.examCourseId } as never })
  }
  const toCheck = () => void navigate({ to: '/exams/$examId/check', params: { examId } })
  const enter = (
    <Button size="sm" variant="secondary" className="rounded-full" onClick={toMarks}>
      <PenLine className="h-4 w-4" aria-hidden="true" />
      {k('enterMarks')}
    </Button>
  )
  const side = exam.status === 'in_progress' && ctx.perms.transition ? (
    <>
      <Button size="sm" variant="secondary" className="rounded-full" onClick={toCheck}>
        <ListChecks className="h-4 w-4" aria-hidden="true" />
        {k('checkMarks')}
      </Button>
      {anyMarks && enter}
    </>
  ) : anyMarks ? (
    enter
  ) : results ? (
    <Button size="sm" variant="secondary" className="rounded-full" onClick={toResults}>
      <Eye className="h-4 w-4" aria-hidden="true" />
      {k('seeResults')}
    </Button>
  ) : undefined

  const print =
    routine.days.length > 0
      ? () => {
          const html = routineHtml(
            routineSheet(routine),
            {
              school: profile.data?.name ?? '',
              title: k('printTitle', { exam: exam.examName }),
              dateHead: k('printDate'),
              gradeHead: (g) => examGrades(t, [g], ctx.gradeOrder, ctx.gradeLabel),
              dayLabel: (iso) => {
                const h = dayHead(iso, ctx.calendar, ctx.lang)
                return `${h.weekday}, ${h.date}`
              },
              print: k('printButton'),
            },
            ctx.lang,
          )
          if (!openRoutinePrint(html)) toast.error(k('printBlocked'))
        }
      : undefined

  return (
    <ExamHero
      ctx={ctx}
      exam={exam}
      data={data}
      abilities={abilities}
      teacher={scoped}
      draftCards={draftCards}
      withNg={stats?.withNg ?? null}
      onClosed={toResults}
      side={side}
      print={print && { label: k('printRoutine'), onPress: print }}
    >
      <ExamRoutine ctx={ctx} exam={exam} data={data} canEdit={abilities.edit} />
    </ExamHero>
  )
}
