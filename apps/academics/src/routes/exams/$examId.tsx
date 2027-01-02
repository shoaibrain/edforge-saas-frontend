/**
 * /academics/exams/:examId. In a school with score sheets on: an exam not yet
 * sat shows its schedule (design `academics-exams-exam`). While it is scored a
 * teacher gets their own papers (design `academics-exams-scoring-teacher`) and
 * those who check it get every class's paper (design
 * `academics-exams-check-marks`), and once scoring has ended everyone gets the
 * report cards (design `academics-exams-results`), if they may read them. Everything else, or a tab asked for, gets the older exam page,
 * which has its own phone branch (E2) for the default tab.
 */
import { useParams, useSearch } from '@tanstack/react-router'
import { readApiError } from '@edforge/api-client/errors'
import { useExamStage } from '../../hooks/useExamStage'
import { TeacherScoring } from '../../components/exams/stage/TeacherScoring'
import { CheckScores } from '../../components/exams/stage/CheckScores'
import { ResultsStage } from '../../components/exams/stage/ResultsStage'
import { ScheduleStage } from '../../components/exams/stage/ScheduleStage'
import { ExamDetailPage } from './ExamDetailPage'

export function ExamDetailModule() {
  const { examId } = useParams({ strict: false }) as { examId: string }
  const { paper, section } = useSearch({ strict: false }) as { paper?: string; section?: string }
  const { stage, tab } = useSearch({ strict: false }) as { stage?: 'schedule'; tab?: string }
  const read = useExamStage(examId)
  const teacherScores = read.scorer && read.on && (read.loading || read.exam?.status === 'in_progress')
  // A tab of the exam's own page was asked for: its details, subjects, scores or report cards.
  // The old scores tab knows nothing of score sheets (a sent sheet would still take typing), so a teacher gets their papers instead.
  if (tab && !(tab === 'marks' && teacherScores)) return <ExamDetailPage />
  if (teacherScores && stage !== 'schedule') return <TeacherScoring read={read} examId={examId} />
  if (!read.scorer && read.on && stage !== 'schedule' && read.ctx.perms.transition && read.exam?.status === 'in_progress') return <CheckScores read={read} examId={examId} paper={paper} section={section} />
  if (read.on && read.ctx.perms.viewCards && (read.exam?.status === 'closed' || read.exam?.status === 'published')) return <ResultsStage read={read} examId={examId} />
  const unsat = read.exam?.status === 'draft' || read.exam?.status === 'scheduled'
  // Until the exam itself is read, or when it can't be, this page says so under the stage it opens at; a missing exam keeps "not found".
  if (read.on && !read.exam && (read.loading || (read.error && readApiError(read.error).status !== 404))) return <ScheduleStage read={read} examId={examId} />
  if (read.on && (unsat || (stage === 'schedule' && read.exam?.status === 'in_progress'))) return <ScheduleStage read={read} examId={examId} />
  return <ExamDetailPage />
}
