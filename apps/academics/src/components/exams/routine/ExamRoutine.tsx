/**
 * The exam page's body (AC-12, `exams/exam.html`): the facts line, then the
 * routine as day columns (a day strip on a phone). A new exam with no papers
 * shows the next step instead: one tap adds a paper for every course taught
 * in the exam's grades.
 *
 * Who sets each paper (EX-6), its hall (EX-5) and the admit cards (EX-8) have
 * no read yet, so a paper card shows its time and full marks only.
 */
import { useMemo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { FileText, Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { Button, DayRoutine, cn, useIsPhone, useMediaQuery, type DayRoutineDay } from '@edforge/ui'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { useAddPapers } from '../../../hooks/useAddPapers'
import { archetypePassPct } from '../../../lib/exams/grades'
import { eligibleCourses } from '../../../lib/exams/papers'
import { clockLabel, dayHead, examRoutine, type RoutinePaper } from '../../../lib/exams/routine'
import { examGrades } from '../list/examsSheet'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ExamFacts } from './ExamFacts'

interface ExamRoutineProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  /** The reader can change the exam's papers. */
  canEdit: boolean
}

export function ExamRoutine({ ctx, exam, data, canEdit }: ExamRoutineProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.page.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const add = useAddPapers(exam)
  const grades = useMemo(() => exam.gradeLevels ?? [], [exam.gradeLevels])
  const routine = useMemo(() => examRoutine(data.papers, data.courses, grades, ctx.gradeOrder), [data.papers, data.courses, grades, ctx.gradeOrder])
  const eligible = useMemo(() => eligibleCourses(data.courses, grades, data.papers), [data.courses, grades, data.papers])

  const paperItem = (p: RoutinePaper) => ({
    key: p.examCourseId,
    title: `${p.subject} · ${examGrades(t, p.grades, ctx.gradeOrder, ctx.gradeLabel)}`,
    lines: [...(p.startTime ? [clockLabel(p.startTime, ctx.lang)] : []), k('fullMarks', { value: formatNumber(p.maxMarks) })],
  })
  const days: DayRoutineDay[] = [
    ...routine.days.map((d) => {
      const h = dayHead(d.date, ctx.calendar, ctx.lang)
      return { key: d.date, weekday: h.weekday, date: h.date, short: h.short, day: h.day, foot: h.month, items: d.papers.map(paperItem) }
    }),
    ...(routine.undated.length
      ? [{ key: 'undated', weekday: k('undated.title'), date: k('undated.sub', { count: routine.undated.length, value: formatNumber(routine.undated.length) }), short: k('undated.short'), day: '–', foot: formatNumber(routine.undated.length), items: routine.undated.map(paperItem) }]
      : []),
  ]

  const addAll = () =>
    add.mutate(
      { courses: eligible.map((e) => e.course), passPct: archetypePassPct(ctx.archetype) },
      {
        onSuccess: (r) => {
          if (r.added) toast.success(k('empty.added', { count: r.added, value: formatNumber(r.added) }))
          if (r.failed) toast.error(k('empty.failed', { count: r.failed, value: formatNumber(r.failed) }))
        },
      },
    )

  if (data.papersLoading) return <div aria-busy="true" className="h-40 animate-pulse rounded-2xl bg-background-secondary" />

  if (data.papers.length === 0)
    return (
      <>
        {canEdit && (
          <section aria-labelledby="exam-next-step" className={cn('flex gap-4 rounded-2xl bg-background-secondary p-5 shadow-raised', phone ? 'flex-col' : 'mb-6 items-center')}>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="flex items-center gap-2 text-[0.8125rem] font-semibold leading-[1.125rem] text-text-secondary">
                <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-md bg-background-tertiary">
                  <FileText className="h-3.5 w-3.5" />
                </span>
                {k('empty.eyebrow')}
              </span>
              <h2 id="exam-next-step" className="m-0 font-[family-name:var(--font-display)] text-[1.375rem] font-semibold leading-7 text-text-primary [font-variation-settings:'wdth'_88]">
                {k('empty.title')}
              </h2>
              <p className="m-0 text-sm leading-5 text-text-secondary">{eligible.length ? k('empty.body', { count: grades.length, value: formatNumber(grades.length) }) : k('empty.noCourses')}</p>
            </div>
            <div className={cn('flex flex-none gap-2', phone ? 'flex-col items-stretch' : 'items-center')}>
              {eligible.length > 0 && (
                <Button onClick={addAll} disabled={add.isPending} className={cn('rounded-full', phone && 'min-h-11')}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {k('empty.add', { count: eligible.length, value: formatNumber(eligible.length) })}
                </Button>
              )}
              <Button variant="ghost" className="rounded-full" onClick={() => void navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId }, hash: 'sec-subjects' })}>
                {k('empty.addOne')}
              </Button>
            </div>
          </section>
        )}
        <ExamFacts ctx={ctx} exam={exam} papers={0} />
        {!canEdit && <p className="m-0 mt-3 text-[0.8125rem] leading-[1.125rem] text-text-secondary">{k('empty.waiting')}</p>}
      </>
    )

  return (
    <>
      <ExamFacts ctx={ctx} exam={exam} papers={data.papers.length} className={phone ? undefined : 'mb-5'} />
      {!phone && (
        <h2 className="m-0 mb-3 px-1 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-text-primary [font-variation-settings:'wdth'_88]">{k('routine')}</h2>
      )}
      <DayRoutine days={days} layout={phone ? 'strip' : 'columns'} compact={touch} stripLabel={k('days')} />
    </>
  )
}
