/**
 * /academics/exams/:examId. A teacher reading an exam that is being scored,
 * in a school with score sheets on, gets their own papers
 * (design `academics-exams-scoring-teacher`). Everyone else gets the exam
 * page, which has its own phone branch (E2) for the default tab.
 */
import { useParams, useSearch } from '@tanstack/react-router'
import { useExamStage } from '../../hooks/useExamStage'
import { TeacherScoring } from '../../components/exams/stage/TeacherScoring'
import { ExamDetailPage } from './ExamDetailPage'

export function ExamDetailModule() {
  const { examId } = useParams({ strict: false }) as { examId: string }
  const { stage } = useSearch({ strict: false }) as { stage?: 'schedule' }
  const read = useExamStage(examId)
  if (read.scorer && read.on && stage !== 'schedule' && (read.loading || read.exam?.status === 'in_progress')) return <TeacherScoring read={read} examId={examId} />
  return <ExamDetailPage />
}
