/**
 * One paper in one class of an exam, from its score sheets (a sheet per part):
 * how far it is, who it belongs to and how many scores are in.
 */
import type { ScoreSheetResponseDto } from '@aibrains/shared-types'
import { returnedNote, sentAt, stageOf, type NamedSheet, type Stage } from './sheets'

export interface ClassPaper {
  key: string
  examCourseId: string
  sectionId: string
  courseName: string
  sectionName: string
  stage: Stage
  parts: ScoreSheetResponseDto[]
  returned?: ScoreSheetResponseDto
  sentAt?: string
  checkedAt?: string
  /** The class's teachers, where the server names them. */
  teachers: string[]
  /** Who checked it, where the server names them. */
  checkedBy?: string
}

export function classPapers(sheets: readonly ScoreSheetResponseDto[]): ClassPaper[] {
  const by = new Map<string, ScoreSheetResponseDto[]>()
  for (const s of sheets) {
    const key = `${s.examCourseId}|${s.sectionId}`
    by.set(key, [...(by.get(key) ?? []), s])
  }
  return [...by.entries()]
    .map(([key, parts]) => {
      const first = parts[0]!
      return {
        key,
        examCourseId: first.examCourseId,
        sectionId: first.sectionId,
        courseName: first.courseName ?? '',
        sectionName: first.sectionName ?? '',
        stage: stageOf(parts),
        parts,
        returned: returnedNote(parts),
        sentAt: sentAt(parts),
        checkedAt: parts.map((p) => p.checkedAt).filter((x): x is string => !!x).sort().at(-1),
        teachers: [...new Set((parts as NamedSheet[]).flatMap((p) => (p.teachers ?? []).map((x) => x.name)))],
        checkedBy: (parts as NamedSheet[]).filter((p) => p.checkedAt).sort((a, b) => a.checkedAt!.localeCompare(b.checkedAt!)).at(-1)?.checkedByName,
      }
    })
    .sort((a, b) => a.courseName.localeCompare(b.courseName) || a.sectionName.localeCompare(b.sectionName, undefined, { numeric: true }))
}
