/**
 * One exam beside the list (S-3 quick look): its lifecycle strip, what needs
 * doing now, its dates, grades, papers and results, and the one next step:
 * "Publish results" for a lead once results are built, "Enter marks" for a
 * teacher who owes marks. Every row opens the exam itself from here.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { formatSchoolDate, formatSchoolDateRange } from '@edforge/date-utils'
import { Button, QuickLookCard, QuickLookFacts } from '@edforge/ui'
import { dayParts, owesMarks, resultsState } from '../../../lib/exams/exam-list'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { DetailTab } from '../../../lib/exams/search'
import { DateLead, ExamSteps } from './parts'
import { examGrades, papersText, resultsText, type ExamsPersona } from './examsSheet'

export interface ExamQuickLookProps {
  exam: ExamResponseDto
  persona: ExamsPersona
  canPublish: boolean
  today: string
  calendar: string | null | undefined
  lang: string
  gradeOrder: readonly string[]
  gradeLabel: (code: string) => string
  onClose: () => void
  onOpen: (tab?: DetailTab | 'results') => void
}

export function ExamQuickLook({ exam, persona, canPublish, today, calendar, lang, gradeOrder, gradeLabel, onClose, onOpen }: ExamQuickLookProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.quick.${key}`, o)
  const grades = examGrades(t, exam.gradeLevels ?? [], gradeOrder, gradeLabel)
  const papers = papersText(t, formatNumber, exam)
  const results = resultsText(t, exam, calendar, lang)
  const late = exam.status === 'in_progress' && exam.endDate < today
  const needs = late ? k('late', { date: formatSchoolDate(exam.endDate, 'monthDay', { calendar, language: lang }) }) : results?.tone === 'danger' ? results.text : exam.status === 'draft' && exam.papersTotal === 0 ? k('noPapers') : null

  const next =
    persona === 'lead' && canPublish && resultsState(exam) === 'ready'
      ? { label: k('publish'), tab: 'results' as const }
      : persona === 'teacher' && owesMarks(exam)
        ? { label: k('enterMarks'), tab: 'marks' as const }
        : null

  return (
    <QuickLookCard
      recordId={exam.examId}
      label={k('label')}
      closeLabel={k('close')}
      face={<DateLead parts={dayParts(exam.startDate, calendar, lang)} planned={exam.status === 'draft'} />}
      title={exam.examName}
      sub={[t(`examModule.types.${exam.examType}`), grades].filter(Boolean).join(' · ')}
      onClose={onClose}
      record={{ label: k('open'), href: `/academics/exams/${encodeURIComponent(exam.examId)}`, onOpen: () => onOpen() }}
      actions={next ? <Button onClick={() => onOpen(next.tab)}>{next.label}</Button> : undefined}
    >
      <div className="mb-4">
        <ExamSteps status={exam.status} />
      </div>
      <QuickLookFacts
        facts={[
          ...(needs ? [{ term: k('needs'), value: <span className="text-state-danger-fg">{needs}</span> }] : []),
          { term: k('dates'), value: formatSchoolDateRange(exam.startDate, exam.endDate, 'monthDay', { calendar, language: lang }) },
          ...(grades ? [{ term: k('grades'), value: grades }] : []),
          ...(papers ? [{ term: k('papers'), value: papers }] : []),
          ...(persona === 'teacher' && owesMarks(exam) ? [{ term: k('marks'), value: t('examModule.list.owes', { count: exam.marksLeft, value: formatNumber(exam.marksLeft ?? 0) }) }] : []),
          ...(results && results.tone !== 'danger' ? [{ term: k('results'), value: results.text }] : []),
        ]}
      />
    </QuickLookCard>
  )
}
