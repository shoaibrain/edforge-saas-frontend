/**
 * One exam beside the list (`?sel=`): type and term, status, name and
 * grades, one big figure for its state, its papers, what happened, and the
 * one action that fits. Read-only roles get "Open exam".
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { QuickLookBlock, QuickLookLine, QuickLookPanel, cn } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { ExamStatusChip } from '../ExamStatusChip'
import { useExamCourses } from '../../../hooks/useExamCourses'
import { daysFrom, endState } from '../../../lib/exams/dates'
import { gradeListLabel } from '../../../lib/exams/grades'
import { mayHaveStopped, termOf } from '../../../lib/exams/list-view'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { DetailTab } from '../../../lib/exams/search'
import type { ExamProgressFields } from '../../../services/academics.service'

export interface ExamQuickLookProps {
  ctx: ExamsContext
  exam: ExamResponseDto & ExamProgressFields
  draftCards?: { drafts: number; capped: boolean }
  readOnly: boolean
  canDelete: boolean
  staffName: (userId: string | undefined) => string
  onClose: () => void
  returnFocus: () => void
  onOpen: (tab?: DetailTab) => void
  onDelete: () => void
}

const BTN = 'inline-flex h-10 items-center justify-center rounded-xl px-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function ExamQuickLook({ ctx, exam, draftCards, readOnly, canDelete, staffName, onClose, returnFocus, onOpen, onDelete }: ExamQuickLookProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.quick.${key}`, o)
  const papers = useExamCourses(exam.examId, ctx.schoolId)
  const items = papers.data?.items ?? []
  const day = (d: string) => formatSchoolDate(d, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })
  const term = termOf(exam, ctx.terms)

  let big: string
  let bigNote = ''
  let cta: { label: string; tab?: DetailTab } = { label: k('open') }
  if (exam.status === 'in_progress') {
    big = t('examModule.status.in_progress')
    const end = endState(exam.endDate, ctx.today)
    bigNote = end === 'endsToday' ? k('endsToday') : end === 'ended' ? k('ended', { date: day(exam.endDate) }) : k('ends', { date: day(exam.endDate) })
    cta = { label: k('enterMarks'), tab: 'marks' }
  } else if (exam.status === 'scheduled') {
    const days = Math.max(0, daysFrom(ctx.today, exam.startDate))
    big = k('days', { count: days, value: formatNumber(days) })
    bigNote = k('untilStart')
  } else if (exam.status === 'closed' && (exam.resultGenerationStatus === 'failed' || mayHaveStopped(exam))) {
    big = k('failed')
    bigNote = exam.resultGenerationStatus === 'failed' ? k('failedNote') : k('stoppedNote')
    cta = { label: k('fix'), tab: 'cards' }
  } else if (exam.status === 'closed' && exam.resultGenerationStatus === 'generated') {
    big = draftCards ? `${formatNumber(draftCards.drafts)}${draftCards.capped ? '+' : ''}` : '—'
    bigNote = k('draftCards')
    cta = { label: k('review'), tab: 'cards' }
  } else if (exam.status === 'closed') {
    big = t('examModule.status.closed')
    bigNote = k('building')
  } else {
    big = t(`examModule.status.${exam.status}`)
    bigNote = exam.status === 'draft' ? k('draftNote') : ''
  }
  if (readOnly) cta = { label: k('open') }

  const fullMarks = items.reduce((n, p) => n + p.maxMarks, 0)
  return (
    <QuickLookPanel
      label={k('label')}
      title={`${t(`examModule.types.${exam.examType}`)}${term ? ` · ${term.name}` : ''}`}
      status={<ExamStatusChip status={exam.status} />}
      onClose={onClose}
      closeLabel={k('close')}
      returnFocus={returnFocus}
      top={
        <>
          <span className="text-sm text-[rgb(var(--text-secondary))]">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{exam.examName}</b>
            {(exam.gradeLevels ?? []).length > 0 && ` · ${k('grades', { grades: gradeListLabel(exam.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel) })}`}
          </span>
          <span className="flex flex-wrap items-baseline gap-2">
            <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{big}</b>
            {bigNote && <span className="text-sm text-[rgb(var(--text-secondary))]">{bigNote}</span>}
          </span>
        </>
      }
      actions={
        <>
          <button type="button" className={cn(BTN, 'flex-1 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]')} onClick={() => onOpen(cta.tab)}>
            {cta.label}
          </button>
          {exam.status !== 'draft' && (
            <button type="button" className={cn(BTN, 'border border-[rgb(var(--border-primary))] text-[rgb(var(--text-primary))]')} onClick={() => onOpen('marks')}>
              {k('markSheets')}
            </button>
          )}
        </>
      }
      footer={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline-offset-2 hover:underline" onClick={() => onOpen()}>
            {k('openWhole')} →
          </button>
          {canDelete && (
            <button type="button" className="ml-auto font-semibold text-[rgb(var(--state-danger-fg))] hover:underline" onClick={onDelete}>
              {k('deleteDraft')}
            </button>
          )}
        </span>
      }
    >
      <QuickLookBlock title={k('subjects')}>
        {papers.isLoading ? (
          <QuickLookLine label={k('loading')} />
        ) : items.length === 0 ? (
          <QuickLookLine label={k('noSubjects')} />
        ) : (
          <>
            {items.slice(0, 8).map((p) => (
              <QuickLookLine key={p.examCourseId} label={p.courseName ?? p.courseCode ?? '—'} value={<span className="text-xs text-[rgb(var(--text-secondary))]">{k('fullMarks', { marks: formatNumber(p.maxMarks) })}</span>} />
            ))}
            {items.length > 8 && <QuickLookLine label={k('more', { count: items.length - 8 })} />}
            <span className="my-1 border-t border-[rgb(var(--border-secondary))]" />
            <QuickLookLine label={k('papers', { count: items.length })} value={k('fullMarks', { marks: formatNumber(fullMarks) })} strong />
            {typeof exam.papersMarked === 'number' && typeof exam.marksLeft === 'number' && (
              <QuickLookLine label={k('marked', { marked: formatNumber(exam.papersMarked), total: formatNumber(items.length) })} value={exam.marksLeft > 0 ? k('marksLeft', { count: exam.marksLeft, value: formatNumber(exam.marksLeft) }) : k('allEntered')} />
            )}
          </>
        )}
      </QuickLookBlock>
      <QuickLookBlock title={k('happened')}>
        {exam.updatedAt && exam.updatedAt !== exam.createdAt && (
          <QuickLookLine label={k('changed')} sub={staffName(exam.updatedBy)} value={<span className="text-xs text-[rgb(var(--text-secondary))]">{day(exam.updatedAt)}</span>} />
        )}
        <QuickLookLine label={k('created')} sub={staffName(exam.createdBy)} value={<span className="text-xs text-[rgb(var(--text-secondary))]">{day(exam.createdAt)}</span>} />
      </QuickLookBlock>
    </QuickLookPanel>
  )
}
