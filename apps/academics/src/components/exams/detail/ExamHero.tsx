/**
 * The exam's frame (AC-12, `exams/exam.html`): the title and its term and
 * grades, the lifecycle card (five steps and where the exam stands), Print
 * routine, the one forward action (blocked with its reason when a check fails), and the ⋯
 * menu. Every step confirms in a ConfirmSheet with its consequences and the
 * checks that apply; publishing runs the interim card loop (never for a
 * Final, which waits on B3). Items a role can never use are left out.
 *
 * Closing before the last exam day asks for a reason in the same sheet
 * (EXM-1; also when the server answers 409 EXAM_CLOSE_BEFORE_END_DATE).
 * Publishing with cards missing a remark or conduct asks "Publish anyway?"
 * first (EXM-2).
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { Printer } from 'lucide-react'
import { ConfirmSheet, MoreMenu, type CheckItem } from '@edforge/ui'
import { AcademicsPage } from '../../common'
import { formatSchoolDate } from '@edforge/date-utils'
import { ExamLifecycle } from './ExamLifecycle'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { useDeleteExam, useTransitionExamStatus } from '../../../hooks/useExams'
import { usePublishExam } from '../../../hooks/usePublishExam'
import { EarlyCloseReason } from './EarlyCloseReason'
import { IncompleteRemarksSheet } from './IncompleteRemarksSheet'
import { useBackendPending } from '../../../lib/backend-pending'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import { deleteAllowed } from '../../../lib/exams/abilities'
import { insideTerm } from '../../../lib/exams/dates'
import { examGrades } from '../list/examsSheet'
import { gradesWithoutPaper } from '../../../lib/exams/papers'
import { termOf } from '../../../lib/exams/list-view'
import { backToScheduledChecks, closeChecks, publishChecks, scheduleChecks, startChecks, type Check } from '../../../lib/exams/readiness'
import { backStatus, heroSentence, nextStatus, transitionCopyKey } from '../../../lib/exams/status'
import { closesEarly, overrideReasonProblem, transitionRefusal } from '../../../lib/exams/transition-guards'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ExamHeroProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  /** Teacher path: enters marks, never moves the exam. */
  teacher: boolean
  draftCards: number | null
  withNg: number | null
  onClosed: () => void
  /** What the lifecycle card offers at its end: enter marks, see the results. */
  side?: ReactNode
  /** The page's print: the routine, or the report cards. */
  print?: { label: string; onPress: () => void }
  /** The page's own title and line, when it is not the exam itself (its results). */
  title?: string
  sub?: string
  /** Leave the lifecycle card's note out. */
  quiet?: boolean
  /** Offer no next step (results with no cards to publish). */
  hold?: boolean
  /** The routine, the marks or the results, under the lifecycle. */
  children: ReactNode
}

export function ExamHero({ ctx, exam, data, abilities, teacher, draftCards, withNg, onClosed, side: sideAction, print, title, sub, quiet, hold, children }: ExamHeroProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.hero.${key}`, o)
  const navigate = useNavigate()
  const pending = useBackendPending()
  const transition = useTransitionExamStatus()
  const deleteExam = useDeleteExam()
  const publish = usePublishExam(exam)
  const [sheet, setSheet] = useState<{ to: ExamStatus } | 'delete' | null>(null)
  const [reason, setReason] = useState('')
  const [reasonTried, setReasonTried] = useState(false)
  /** The server refused the close as early although today looked past the end date. */
  const [serverEarly, setServerEarly] = useState(false)
  const [askRemarks, setAskRemarks] = useState<number | null>(null)
  const [askMissingMarks, setAskMissingMarks] = useState<{ to: 'closed' | 'published'; marksLeft: number | null; ackRemarks: boolean } | null>(null)

  const day = (d?: string) => (d ? formatSchoolDate(d, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }) : '')
  const term = termOf(exam, ctx.terms)
  const subtitle = [term?.name, examGrades(t, exam.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel)].filter(Boolean).join(' · ')

  const sentence = heroSentence(exam, { today: ctx.today, marked: data.expected ? data.marked : null, expected: data.expected, cardCount: draftCards })
  const sentenceText = k(`sentence.${sentence.key}`, { ...sentence.values, date: day(sentence.values.date as string | undefined), count: (sentence.values.count ?? sentence.values.expected) as number })
  const note = quiet ? null : exam.status === 'scheduled' ? (teacher ? null : t('examModule.page.marksNote')) : sentenceText
  const side =
    note || sideAction ? (
      <span className="flex flex-wrap items-center gap-3">
        {note && <span className="text-[0.8125rem] leading-[1.125rem] text-text-secondary">{note}</span>}
        {sideAction}
      </span>
    ) : undefined

  const next = nextStatus(exam.status)
  const back = backStatus(exam.status)
  const courseGrades = (id: string) => data.courses.find((c) => c.courseId === id)?.gradeLevels ?? []
  const uncovered = gradesWithoutPaper(data.papers.map((p) => ({ courseGrades: courseGrades(p.courseId) })), exam.gradeLevels ?? [])
  const datesInTerm = !term || insideTerm(exam.startDate, exam.endDate, term)

  const stepChecks = (to: ExamStatus) => {
    if (exam.status === 'draft' && to === 'scheduled') return scheduleChecks({ papers: data.papers.length, uncoveredGrades: data.courses.length ? uncovered.length : 0, datesInTerm, hasDefaultPolicy: !ctx.policyMissing })
    if (exam.status === 'scheduled' && to === 'in_progress') return startChecks({ students: data.students, today: ctx.today, startDate: exam.startDate })
    if (exam.status === 'in_progress' && to === 'scheduled') return backToScheduledChecks({ marks: data.scores.isComplete ? (data.scores.data?.items.length ?? 0) : null })
    if (exam.status === 'in_progress' && to === 'closed')
      return closeChecks({ unmarkedPapers: data.expected !== null ? data.progress.filter((p) => p.expected !== null && p.marked < p.expected).length : null, hasDefaultPolicy: !ctx.policyMissing, papers: data.papers.length })
    if (exam.status === 'closed' && to === 'published') return publishChecks({ generation: exam.resultGenerationStatus, draftCards, withNg, isFinal: exam.examType === 'final' })
    return { checks: [] as Check[], blocked: false, reasonKey: undefined }
  }

  const forward = next ? stepChecks(next) : null
  const checkItems = (cs: Check[]): CheckItem[] => cs.map((c) => ({ id: c.id, status: c.status, label: t(`examModule.checks.${c.key}`, { ...c.values, date: day(c.values?.date as string | undefined) }) }))
  const statusLabels = { ok: t('examModule.checks.statusLabels.ok'), warn: t('examModule.checks.statusLabels.warn'), error: t('examModule.checks.statusLabels.error'), pending: t('examModule.checks.statusLabels.pending') }

  const canMarks = exam.status === 'in_progress' && data.scores.isComplete ? data.scores.data?.items.length ?? 0 : null
  const menu = [
    ...(abilities.edit ? [{ label: k('menu.edit'), onSelect: () => navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId } }) }] : []),
    ...(back && abilities.transition ? [{ label: k(`menu.back_${back}`), onSelect: () => setSheet({ to: back }) }] : []),
    ...(abilities.delete
      ? [{ label: k('menu.delete'), danger: true, disabled: !deleteAllowed(exam.status, exam.status === 'scheduled' ? (data.scores.isComplete ? data.scores.data?.items.length ?? 0 : null) : exam.status === 'draft' ? 0 : canMarks), disabledReason: k('menu.deleteRule'), onSelect: () => setSheet('delete') }]
      : []),
  ]

  const closeSheet = () => {
    setSheet(null)
    setReason('')
    setReasonTried(false)
    setServerEarly(false)
  }

  const runPublish = (acknowledgeIncompleteRemarks = false, acknowledgeMissingMarks = false) =>
    void publish.run({ acknowledgeIncompleteRemarks, acknowledgeMissingMarks }).then((r) => {
      if (r.missingRemarks !== undefined) {
        setSheet(null)
        setAskRemarks(r.missingRemarks)
        return
      }
      if (r.missingMarks !== undefined) {
        setSheet(null)
        setAskRemarks(null)
        setAskMissingMarks({ to: 'published', marksLeft: r.missingMarks, ackRemarks: acknowledgeIncompleteRemarks })
        return
      }
      if (r.ok) {
        setSheet(null)
        setAskRemarks(null)
        setAskMissingMarks(null)
      }
    })

  const early = sheet !== 'delete' && sheet?.to === 'closed' && (closesEarly(exam, ctx.today) || serverEarly)
  const reasonProblem = early ? overrideReasonProblem(reason) : null

  const doTransition = (to: ExamStatus, acknowledgeMissingMarks = false) => {
    if (to === 'published') {
      if (exam.examType === 'final') {
        pending('publishFinal', ['POST /academics/exams/:id/result-cards/publish · publish a Final with its cards at once (B3)'], { everyClick: true })
        return
      }
      runPublish(false, acknowledgeMissingMarks)
      return
    }
    if (to === 'closed' && early && reasonProblem) {
      setReasonTried(true)
      return
    }
    transition.mutate(
      {
        examId: exam.examId,
        schoolId: exam.schoolId,
        targetStatus: to,
        ...(to === 'closed' && early ? { overrideReason: reason.trim() } : {}),
        ...(acknowledgeMissingMarks ? { acknowledgeMissingMarks: true } : {}),
      },
      {
        onSuccess: () => {
          closeSheet()
          setAskMissingMarks(null)
          if (to === 'closed') onClosed()
        },
        onError: (error) => {
          const ref = transitionRefusal(error)
          if (to === 'closed' && ref?.kind === 'closeEarly') {
            setServerEarly(true)
            setReasonTried(reason.trim() !== '')
          }
          if (to === 'closed' && ref?.kind === 'missingMarks') {
            setSheet(null)
            setAskMissingMarks({ to: 'closed', marksLeft: ref.marksLeft, ackRemarks: false })
          }
        },
      },
    )
  }

  const sheetTo = sheet && sheet !== 'delete' ? sheet.to : null
  const sheetChecks = sheetTo ? stepChecks(sheetTo) : null
  const copyKey = sheetTo ? transitionCopyKey(exam.status, sheetTo) : ''
  const count = draftCards ?? 0
  const primaryLabel = next ? (next === 'published' ? t(`${transitionCopyKey(exam.status, next)}.cta`, { count, value: formatNumber(count) }) : t(`${transitionCopyKey(exam.status, next)}.cta`)) : ''
  const owingPapers = data.progress.filter((p) => p.expected !== null && p.marked < p.expected)

  return (
    <>
      <AcademicsPage
        kind="pushed"
        wide
        title={title ?? exam.examName}
        sub={sub ?? subtitle}
        back={{ label: k('back'), href: '/academics/exams', onPress: () => void navigate({ to: '/exams', search: {} as never }) }}
        action={
          next && (next === 'published' ? abilities.publish : abilities.transition) && !teacher && !hold
            ? {
                label: primaryLabel,
                onPress: () => setSheet({ to: next }),
                enabled: !(!!forward?.blocked && !(next === 'published' && exam.examType === 'final' && exam.resultGenerationStatus === 'generated')),
                reason: forward?.reasonKey ? k(`blocked.${forward.reasonKey}`) : undefined,
              }
            : undefined
        }
        secondary={print ? { ...print, icon: Printer } : undefined}
        menu={menu.length ? <MoreMenu label={k('menu.label')} items={menu} /> : undefined}
        head={<ExamLifecycle status={exam.status} side={side} />}
      >
        {children}
      </AcademicsPage>
      <ConfirmSheet
        open={!!sheetTo}
        title={sheetTo ? t(`${copyKey}.title`, { exam: exam.examName }) : ''}
        body={
          sheetTo === 'in_progress' && data.students !== null ? (
            t(`${copyKey}.bodyCount`, { count: data.students, value: formatNumber(data.students) })
          ) : early ? (
            <>
              {t(`${copyKey}.body`)}
              <EarlyCloseReason endLabel={formatSchoolDate(exam.endDate, 'medium', { calendar: ctx.calendar, language: ctx.lang })} value={reason} onChange={setReason} showError={reasonTried} refused={serverEarly} disabled={transition.isPending} />
            </>
          ) : (
            t(`${copyKey}.body`, { count, value: formatNumber(count) })
          )
        }
        checks={sheetChecks ? checkItems(sheetChecks.checks) : undefined}
        checkStatusLabels={statusLabels}
        confirmLabel={sheetTo === 'published' && publish.failed ? t('examModule.confirm.closed_published.retry') : sheetTo ? (sheetTo === 'published' ? t(`${copyKey}.cta`, { count, value: formatNumber(count) }) : t(`${copyKey}.cta`)) : ''}
        cancelLabel={t('examModule.confirm.cancel')}
        tone={sheetTo === 'closed' ? 'danger' : 'primary'}
        busy={transition.isPending || publish.running}
        confirmDisabled={(!!sheetChecks?.blocked && !(sheetTo === 'published' && exam.examType === 'final')) || (early && reasonTried && !!reasonProblem)}
        progress={publish.running ? t('examModule.confirm.closed_published.progress', { done: publish.done, total: publish.total }) : undefined}
        error={publish.failed ? t('examModule.confirm.closed_published.partial', { done: publish.done, total: publish.total }) : undefined}
        onConfirm={() => sheetTo && doTransition(sheetTo)}
        onCancel={() => {
          closeSheet()
          publish.reset()
        }}
      />
      <IncompleteRemarksSheet
        count={askRemarks}
        busy={publish.running}
        progress={publish.running ? t('examModule.confirm.closed_published.progress', { done: publish.done, total: publish.total }) : undefined}
        error={publish.failed ? t('examModule.confirm.closed_published.partial', { done: publish.done, total: publish.total }) : undefined}
        onConfirm={() => runPublish(true)}
        onCancel={() => {
          setAskRemarks(null)
          publish.reset()
        }}
      />
      <ConfirmSheet
        open={!!askMissingMarks}
        tone="danger"
        title={t('examModule.confirm.missingMarks.title')}
        body={
          <div className="flex flex-col gap-2">
            <p>
              {data.expected !== null
                ? t('examModule.confirm.missingMarks.bodyCounts', {
                    marked: formatNumber(data.marked),
                    expected: formatNumber(data.expected),
                    left: formatNumber(askMissingMarks?.marksLeft ?? Math.max(0, data.expected - data.marked)),
                  })
                : t('examModule.confirm.missingMarks.body', {
                    left: formatNumber(askMissingMarks?.marksLeft ?? 0),
                  })}
            </p>
            {owingPapers.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-lg border border-separator bg-background-primary p-2.5 text-xs">
                {owingPapers.map((p) => (
                  <li key={p.examCourseId} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-text-primary">{p.name}</span>
                    <span className="tabular-nums text-text-secondary">
                      {t('examModule.confirm.missingMarks.paperRatio', {
                        marked: formatNumber(p.marked),
                        expected: formatNumber(p.expected ?? 0),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        }
        confirmLabel={
          askMissingMarks?.to === 'published'
            ? t('examModule.confirm.missingMarks.ctaPublish')
            : t('examModule.confirm.missingMarks.ctaClose')
        }
        cancelLabel={t('examModule.confirm.cancel')}
        busy={transition.isPending || publish.running}
        onConfirm={() => {
          if (!askMissingMarks) return
          if (askMissingMarks.to === 'published') runPublish(askMissingMarks.ackRemarks, true)
          else doTransition('closed', true)
        }}
        onCancel={() => {
          setAskMissingMarks(null)
          closeSheet()
          publish.reset()
        }}
      />
      <ConfirmSheet
        open={sheet === 'delete'}
        tone="danger"
        title={t('examModule.confirm.delete.title')}
        body={t('examModule.confirm.delete.body')}
        confirmLabel={t('examModule.confirm.delete.cta')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={deleteExam.isPending}
        onConfirm={() => deleteExam.mutate({ examId: exam.examId, schoolId: exam.schoolId }, { onSuccess: () => navigate({ to: '/exams', search: {} as never }) })}
        onCancel={() => setSheet(null)}
      />
    </>
  )
}
