import { useNavigate } from '@tanstack/react-router'
import { examMarksSearch } from '../../../lib/classroom-glance'
import type { ClassroomGlance } from './useClassroomGlance'

/** "Enter marks": the term exam's paper for this class when there is one, else the term's own sheet. */
export function useEnterMarks(sectionId: string, glance: Pick<ClassroomGlance, 'examPaper'>): () => void {
  const navigate = useNavigate()
  return () => {
    const paper = glance.examPaper
    if (paper?.kind === 'paper') void navigate({ to: '/exams/$examId/marks', params: { examId: paper.examId }, search: examMarksSearch(paper, sectionId) as never })
    else void navigate({ search: { tab: 'progress', mode: 'marks' } as never })
  }
}
