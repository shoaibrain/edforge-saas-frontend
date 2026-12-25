/**
 * /academics/exams/:examId. In a school with score sheets on: an exam not yet
 * sat shows its schedule (design `academics-exams-exam`), and a teacher reading
 * one being scored gets their own papers
 * (design `academics-exams-scoring-teacher`). Everything else gets the older
 * exam page, which has its own phone branch (E2) for the default tab.
 */
import { useParams, useSearch } from '@tanstack/react-router'
import { useExamStage } from '../../hooks/useExamStage'
import { TeacherScoring } from '../../components/exams/stage/TeacherScoring'
import { ScheduleStage } from '../../components/exams/stage/ScheduleStage'
import { ExamDetailPage } from './ExamDetailPage'

export function ExamDetailModule() {
  const { examId } = useParams({ strict: false }) as { examId: string }
  const { stage } = useSearch({ strict: false }) as { stage?: 'schedule' }
  const read = useExamStage(examId)
  if (read.scorer && read.on && stage !== 'schedule' && (read.loading || read.exam?.status === 'in_progress')) return <TeacherScoring read={read} examId={examId} />
  const unsat = read.exam?.status === 'draft' || read.exam?.status === 'scheduled'
  if (read.on && (unsat || (read.scorer && stage === 'schedule' && read.exam?.status === 'in_progress'))) return <ScheduleStage read={read} examId={examId} />
  return <ExamDetailPage />
}
