/** The class sections a child can be admitted into, and how one is named in short. */
import type { SectionResponseDto } from '@aibrains/shared-types'
import { gradeName } from '../../curriculum/labels'

export function registerSections(sections: readonly SectionResponseDto[], grade: string): SectionResponseDto[] {
  return sections
    .filter((s) => s.keepsDailyRegister && s.gradeLevel === grade && s.status !== 'closed')
    .sort((a, b) => (a.sectionNumber ?? '').localeCompare(b.sectionNumber ?? '', undefined, { numeric: true }))
}

export function classCode(s: Pick<SectionResponseDto, 'gradeLevel' | 'sectionNumber'>): string {
  return [s.gradeLevel, s.sectionNumber].filter(Boolean).join(' ')
}

/** "Grade 6 B", where the class is named in full. */
export function classTitle(s: Pick<SectionResponseDto, 'gradeLevel' | 'sectionNumber'>, t: Parameters<typeof gradeName>[1]): string {
  return [gradeName(s.gradeLevel ?? '', t), s.sectionNumber].filter(Boolean).join(' ')
}

/** Seats still open across the sections that say how many they take. */
export function openSeats(sections: readonly SectionResponseDto[]): number | null {
  const counted = sections.filter((s) => s.maxEnrollment)
  if (!counted.length) return null
  return counted.reduce((n, s) => n + Math.max(0, (s.maxEnrollment ?? 0) - (s.currentEnrollment ?? 0)), 0)
}
