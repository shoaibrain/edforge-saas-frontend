/**
 * The marks a teacher still has to enter in their own classrooms, for the
 * Classes cards. An exam in scoring and its score sheets (`acadScoreSheets`)
 * are the only source: with either unread, a card says nothing about scores.
 */
import { useScoreSheets, type ScoreSheetList } from '@edforge/api-client/hooks'
import { useExams } from '../../../hooks/useExams'

export interface ScoringExam {
  examId: string
  examName: string
}

export interface ScoresDue {
  exam: string
  examId: string
  paper: string
  entered: number
  total: number
}

export function useScoring(schoolId: string, academicYearId: string | undefined, on: boolean): (ScoringExam & ScoreSheetList)[] {
  const exams = useExams({ schoolId, academicYearId, status: 'in_progress' }, on && !!academicYearId)
  const scoring = on ? [...(exams.data?.items ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate)) : []
  const sheets = useScoreSheets(schoolId, scoring.map((e) => e.examId))
  return scoring.flatMap((e) => sheets.filter((s) => s.examId === e.examId).map((s) => ({ ...s, examName: e.examName })))
}

/** The first sheet, oldest exam first, that the caller may still write and that lacks marks. */
export function scoresDue(scoring: readonly (ScoringExam & ScoreSheetList)[], classroomIds: readonly string[]): ScoresDue | null {
  for (const exam of scoring) {
    for (const sheet of exam.items) {
      const total = sheet.progress.students - sheet.progress.notTaking
      if (sheet.state === 'entering' && sheet.allowed.includes('edit') && classroomIds.includes(sheet.sectionId) && sheet.progress.entered < total) {
        return { exam: exam.examName, examId: exam.examId, paper: sheet.examCourseId, entered: sheet.progress.entered, total }
      }
    }
  }
  return null
}
