/**
 * /academics/exams/:examId. In a school with score sheets on: an exam not yet
 * sat shows its schedule (design `academics-exams-exam`). While it is scored a
 * teacher gets their own papers (design `academics-exams-scoring-teacher`) and
 * those who check it get every class's paper (design
 * `academics-exams-check-marks`). Everything else gets the older exam page,
 * which has its own phone branch (E2) for the default tab.
 */
import { useParams, useSearch } from '@tanstack/react-router'
import { useExamStage } from '../../hooks/useExamStage'
import { TeacherScoring } from '../../components/exams/stage/TeacherScoring'
import { CheckScores } from '../../components/exams/stage/CheckScores'
import { ScheduleStage } from '../../components/exams/stage/ScheduleStage'
import { ExamDetailPage } from './ExamDetailPage'

export function ExamDetailModule() {
  const { examId } = useParams({ strict: false }) as { examId: string }
  const { paper, section } = useSearch({ strict: false }) as { paper?: string; section?: string }
  const { stage, tab } = useSearch({ strict: false }) as { stage?: 'schedule'; tab?: string }
  const read = useExamStage(examId)
  // A tab of the exam's own page was asked for: its details, subjects, scores or report cards.
  if (tab) return <ExamDetailPage />
  if (read.scorer && read.on && stage !== 'schedule' && (read.loading || read.exam?.status === 'in_progress')) return <TeacherScoring read={read} examId={examId} />
  if (!read.scorer && read.on && stage !== 'schedule' && read.ctx.perms.transition && read.exam?.status === 'in_progress') return <CheckScores read={read} examId={examId} paper={paper} section={section} />
  const unsat = read.exam?.status === 'draft' || read.exam?.status === 'scheduled'
  if (read.on && (unsat || (stage === 'schedule' && read.exam?.status === 'in_progress'))) return <ScheduleStage read={read} examId={examId} />
  return <ExamDetailPage />
}
