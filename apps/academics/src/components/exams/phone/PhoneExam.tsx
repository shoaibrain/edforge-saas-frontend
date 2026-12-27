/**
 * E2 One exam on a phone (/academics/exams/$examId, default tab; #717 plan
 * §4 B4): where the exam is in its five steps, a warning when marks are
 * still missing at or after the end date (there is no marks-due field, so
 * the end date stands in), marks by grade, and one action: enter the grade
 * furthest behind, or publish a closed exam's results (E3, a bottom sheet).
 * Cards missing a remark or conduct ask "Publish anyway?" first (EXM-2), and
 * so do marks the server says are still missing.
 */
import { useNavigate } from '@tanstack/react-router'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { ConfirmSheet, GroupedList, InlineAlert, ListRow, Meter, MobilePageFrame, MoreMenu, StatusSteps, StickySaveBar, type CheckItem } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useState } from 'react'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { usePublishExam } from '../../../hooks/usePublishExam'
import { IncompleteRemarksSheet } from '../detail/IncompleteRemarksSheet'
import { useBackendPending } from '../../../lib/backend-pending'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import { daysFrom } from '../../../lib/exams/dates'
import { gradeListLabel } from '../../../lib/exams/grades'
import { termOf } from '../../../lib/exams/list-view'
import { furthestBehind, marksByGrade, paperDone } from '../../../lib/exams/marks-by-grade'
import { publishChecks } from '../../../lib/exams/readiness'
import { EXAM_STATUSES } from '../../../lib/exams/status'
import { useAcademicsI18n } from '../../../lib/i18n'

const WARN = 'text-[rgb(var(--state-warning-fg))]'
/** A grade is called out as behind this many days before the end date, or later. */
const NEAR_END_DAYS = 2

export interface PhoneExamProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  /** Teacher path: enters marks, never moves the exam. */
  teacher: boolean
  draftCards: number | null
  withNg: number | null
  onMarks: (grade?: string) => void
}

export function PhoneExam({ ctx, exam, data, abilities, teacher, draftCards, withNg, onMarks }: PhoneExamProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const pending = useBackendPending()
  const publish = usePublishExam(exam)
  const { format, formatRange } = useSchoolDate()
  const [publishing, setPublishing] = useState(false)
  const [askRemarks, setAskRemarks] = useState<number | null>(null)
  const [askMarks, setAskMarks] = useState<{ left: number; ackRemarks: boolean } | null>(null)
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.phone.exam.${key}`, o)

  const grades = exam.gradeLevels ?? []
  const term = termOf(exam, ctx.terms)
  const outOf = new Set(data.papers.map((p) => p.maxMarks).filter((m): m is number => typeof m === 'number'))
  const subtitle = [
    term?.name,
    gradeListLabel(grades, ctx.gradeOrder, ctx.gradeLabel),
    formatRange(exam.startDate, exam.endDate, 'monthDay'),
    outOf.size === 1 ? k('outOf', { value: formatNumber([...outOf][0]) }) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const courseGrades = (id: string) => data.courses.find((c) => c.courseId === id)?.gradeLevels
  const { grades: byGrade, ungraded } = marksByGrade(data.progress, courseGrades, grades, ctx.gradeOrder)
  const behind = furthestBehind(byGrade)
  const missing = data.progress.filter((p) => !paperDone(p)).length
  const marking = exam.status === 'in_progress'
  const toEnd = daysFrom(ctx.today, exam.endDate)
  const allIn = byGrade.filter((g) => g.done >= g.total)
  const open = byGrade.filter((g) => g.done < g.total)

  const checks = publishChecks({ generation: exam.resultGenerationStatus, draftCards, withNg, isFinal: exam.examType === 'final' })
  const checkItems: CheckItem[] = checks.checks.map((c) => ({ id: c.id, status: c.status, label: t(`examModule.checks.${c.key}`, c.values) }))
  const canPublish = exam.status === 'closed' && abilities.transition && !teacher
  const canEnter = marking && ctx.perms.enterMarks && data.papers.length > 0
  const count = draftCards ?? 0

  const publishNow = (acknowledgeIncompleteRemarks = false, acknowledgeMissingMarks = false) => {
    if (exam.examType === 'final') {
      pending('publishFinal', ['POST /academics/exams/:id/result-cards/publish · publish a Final with its cards at once (B3)'], { everyClick: true })
      return
    }
    void publish.run({ acknowledgeIncompleteRemarks, acknowledgeMissingMarks }).then((r) => {
      if (r.missingRemarks !== undefined) {
        setPublishing(false)
        setAskRemarks(r.missingRemarks)
        return
      }
      if (r.missingMarks !== undefined) {
        setPublishing(false)
        setAskRemarks(null)
        setAskMarks({ left: r.missingMarks, ackRemarks: acknowledgeIncompleteRemarks })
        return
      }
      if (r.ok) {
        setPublishing(false)
        setAskRemarks(null)
        setAskMarks(null)
      }
    })
  }

  const more = abilities.edit
    ? [
        { label: k('edit'), onSelect: () => void navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId } }) },
        { label: k('dates'), onSelect: () => void navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId }, hash: 'sec-dates' }) },
        { label: k('papers'), onSelect: () => void navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId }, hash: 'sec-subjects' }) },
      ]
    : []

  const action = canPublish
    ? { label: k('publish'), onPress: () => setPublishing(true), disabled: checks.blocked && exam.examType !== 'final' }
    : canEnter && (behind || ungraded.some((p) => !paperDone(p)))
      ? { label: behind ? k('enter', { grade: ctx.gradeLabel(behind.grade) }) : k('enterAll'), onPress: () => onMarks(behind?.grade) }
      : null

  return (
    <MobilePageFrame
      title={exam.examName}
      subtitle={subtitle}
      chrome="pushed"
      back={{ label: k('back'), href: '/academics/exams', onPress: () => void navigate({ to: '/exams', search: {} as never }) }}
      trailing={more.length ? <MoreMenu label={k('more')} items={more} /> : undefined}
      bottomBar={action ? <StickySaveBar primary={action} status={canPublish && checks.reasonKey ? t(`examModule.hero.blocked.${checks.reasonKey}`) : undefined} /> : undefined}
    >
      <StatusSteps
        aria-label={k('steps', { status: t(`examModule.status.${exam.status}`) })}
        steps={EXAM_STATUSES.map((s) => ({ id: s, label: t(`examModule.status.${s}`) }))}
        current={exam.status}
        done={exam.status === 'published' ? [...EXAM_STATUSES] : undefined}
      />

      {marking && missing > 0 && toEnd <= 0 && (
        <InlineAlert variant="warning" title={toEnd === 0 ? k('endsToday') : k('ended', { date: format(exam.endDate, 'monthDay') })}>
          {k('missing', { count: missing, value: formatNumber(missing) })}
        </InlineAlert>
      )}

      {data.papers.length > 0 && byGrade.length > 0 && (
        <GroupedList header={k('byGrade')} footer={data.expected === null ? k('noCounts') : undefined}>
          {open.map((g) => (
            <ListRow
              key={g.grade}
              title={ctx.gradeLabel(g.grade)}
              subtitle={
                <span className={marking && behind?.grade === g.grade && toEnd <= NEAR_END_DAYS ? WARN : undefined}>
                  {k('papers_count', { count: g.total, done: formatNumber(g.done), total: formatNumber(g.total) })}
                </span>
              }
              value={<Meter value={g.done} max={g.total} tone="academics" size="sm" className="w-24" label={k('papers_count', { count: g.total, done: g.done, total: g.total })} />}
              accessory="none"
            />
          ))}
          {allIn.length > 0 && <ListRow title={k('allIn')} subtitle={allIn.map((g) => ctx.gradeLabel(g.grade)).join(', ')} accessory="none" />}
        </GroupedList>
      )}

      {ungraded.length > 0 && (
        <GroupedList header={k('papersHeader')}>
          {ungraded.map((p) => {
            const paper = data.progress.find((x) => x.courseId === p.courseId)
            return <ListRow key={p.courseId} title={paper?.name ?? p.courseId} value={paperDone(p) ? k('in') : p.expected !== null ? `${formatNumber(p.marked)}/${formatNumber(p.expected)}` : formatNumber(p.marked)} accessory="none" />
          })}
        </GroupedList>
      )}

      {data.papers.length === 0 && !data.papersLoading && <p className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">{k('noPapers')}</p>}

      <ConfirmSheet
        presentation="sheet"
        open={publishing}
        title={t('examModule.confirm.closed_published.title')}
        body={t('examModule.confirm.closed_published.body', { count, value: formatNumber(count) })}
        checks={checkItems}
        checkStatusLabels={{ ok: t('examModule.checks.statusLabels.ok'), warn: t('examModule.checks.statusLabels.warn'), error: t('examModule.checks.statusLabels.error'), pending: t('examModule.checks.statusLabels.pending') }}
        confirmLabel={publish.failed ? t('examModule.confirm.closed_published.retry') : k('publishN', { count, value: formatNumber(count) })}
        cancelLabel={k('notYet')}
        busy={publish.running}
        confirmDisabled={checks.blocked && exam.examType !== 'final'}
        progress={publish.running ? t('examModule.confirm.closed_published.progress', { done: publish.done, total: publish.total }) : undefined}
        error={publish.failed ? t('examModule.confirm.closed_published.partial', { done: publish.done, total: publish.total }) : undefined}
        onConfirm={() => publishNow()}
        onCancel={() => {
          setPublishing(false)
          publish.reset()
        }}
      />
      <IncompleteRemarksSheet
        presentation="sheet"
        count={askRemarks}
        busy={publish.running}
        progress={publish.running ? t('examModule.confirm.closed_published.progress', { done: publish.done, total: publish.total }) : undefined}
        error={publish.failed ? t('examModule.confirm.closed_published.partial', { done: publish.done, total: publish.total }) : undefined}
        onConfirm={() => publishNow(true)}
        onCancel={() => {
          setAskRemarks(null)
          publish.reset()
        }}
      />
      <ConfirmSheet
        presentation="sheet"
        tone="danger"
        open={!!askMarks}
        title={t('examModule.confirm.missingMarks.title')}
        body={t('examModule.confirm.missingMarks.body', { left: formatNumber(askMarks?.left ?? 0) })}
        confirmLabel={t('examModule.confirm.missingMarks.ctaPublish')}
        cancelLabel={k('notYet')}
        busy={publish.running}
        progress={publish.running ? t('examModule.confirm.closed_published.progress', { done: publish.done, total: publish.total }) : undefined}
        error={publish.failed ? t('examModule.confirm.closed_published.partial', { done: publish.done, total: publish.total }) : undefined}
        onConfirm={() => askMarks && publishNow(askMarks.ackRemarks, true)}
        onCancel={() => {
          setAskMarks(null)
          publish.reset()
        }}
      />
    </MobilePageFrame>
  )
}
