/**
 * The marks a teacher still has to enter in their own classrooms, for the
 * Classes cards. An exam in scoring and its score sheets (`acadScoreSheets`)
 * are the only source: with either unread, a card says nothing about scores.
 */
import type { ScoreSheetResponseDto } from '@aibrains/shared-types'
import { useScoreSheets } from '@edforge/api-client/hooks'
import { useExams } from '../../../hooks/useExams'

export interface ScoringExam {
  examId: string
  examName: string
}

type Sheet = Pick<ScoreSheetResponseDto, 'examCourseId' | 'sectionId' | 'part' | 'state' | 'progress' | 'courseName' | 'sectionName' | 'partLabel'> & { allowed: readonly string[] }
type Sheets = { examId: string; items: Sheet[] }

export interface ScoresDue {
  exam: string
  examId: string
  paper: string
  sectionId: string
  entered: number
  total: number
}

export function useScoring(schoolId: string, academicYearId: string | undefined, on: boolean): (ScoringExam & Sheets)[] {
  const exams = useExams({ schoolId, academicYearId, status: 'in_progress' }, on && !!academicYearId)
  const scoring = on ? [...(exams.data?.items ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate)) : []
  const sheets = useScoreSheets(schoolId, scoring.map((e) => e.examId))
  return scoring.flatMap((e) => sheets.filter((s) => s.examId === e.examId).map((s) => ({ ...s, examName: e.examName })))
}

/** The first sheet, oldest exam first, that the caller may still write and that lacks marks. */
export function scoresDue(scoring: readonly (ScoringExam & Sheets)[], classroomIds: readonly string[]): ScoresDue | null {
  for (const exam of scoring) {
    for (const sheet of exam.items) {
      const total = sheet.progress.students - sheet.progress.notTaking
      if (sheet.state === 'entering' && sheet.allowed.includes('edit') && classroomIds.includes(sheet.sectionId) && sheet.progress.entered < total) {
        return { exam: exam.examName, examId: exam.examId, paper: sheet.examCourseId, sectionId: sheet.sectionId, entered: sheet.progress.entered, total }
      }
    }
  }
  return null
}
