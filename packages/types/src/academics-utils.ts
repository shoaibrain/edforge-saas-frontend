/**
 * Academics Utilities
 *
 * Shared formatters and helpers for academics data display.
 */

import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'

// ============================================================================
// GRADE LEVEL UTILITIES
// ============================================================================

const GRADE_ORDER: Record<string, number> = {
  'pre-k': -2, prek: -2, pk: -2,
  k: -1, kindergarten: -1, kg: -1,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5,
  '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
  '11': 11, '12': 12,
}

/**
 * Sort grade levels in natural order: PK, K, 1, 2, ... 12.
 */
export function gradeSort(a: string, b: string): number {
  const aOrder = GRADE_ORDER[a.toLowerCase()] ?? 99
  const bOrder = GRADE_ORDER[b.toLowerCase()] ?? 99
  if (aOrder !== bOrder) return aOrder - bOrder
  return a.localeCompare(b)
}

/**
 * Format a grade level key for display.
 *
 * Examples:
 *   formatGradeLabel('pk')  → "Pre-K"
 *   formatGradeLabel('k')   → "Kinder."
 *   formatGradeLabel('1')   → "Grade 1"
 *   formatGradeLabel('12')  → "Grade 12"
 */
export function formatGradeLabel(grade: string): string {
  const lower = grade.toLowerCase()
  if (lower === 'pre-k' || lower === 'prek' || lower === 'pk') return 'Pre-K'
  if (lower === 'k' || lower === 'kindergarten' || lower === 'kg')
    return 'Kinder.'
  const num = parseInt(grade, 10)
  if (!isNaN(num)) return `Grade ${num}`
  return grade
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The one grade a section belongs to. Sections carry no grade of their own, so
 * a course spanning several grades is resolved from the section name: the
 * grade whose code or label appears in it (longest match wins), else the
 * lowest grade of the course.
 */
export function sectionGrade(
  sectionName: string | undefined,
  gradeCodes: readonly string[],
  labelOf: (code: string) => string | undefined = () => undefined,
): string | undefined {
  const index = (code: string) => {
    const i = GRADE_LEVEL_OPTIONS.findIndex((o) => o.value === code)
    return i === -1 ? Number.MAX_SAFE_INTEGER : i
  }
  const codes = [...new Set(gradeCodes)].sort((a, b) => index(a) - index(b))
  if (codes.length <= 1) return codes[0]
  const name = sectionName?.trim()
  if (name) {
    let best: { code: string; length: number } | undefined
    for (const code of codes) {
      for (const candidate of [code, labelOf(code)]) {
        const text = candidate?.trim()
        if (!text) continue
        const tail = /\d$/.test(text) ? '(?!\\d)' : '(?![\\p{L}\\p{N}])'
        const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(text)}${tail}`, 'iu')
        if (re.test(name) && (!best || text.length > best.length)) best = { code, length: text.length }
      }
    }
    if (best) return best.code
  }
  return codes[0]
}

// ============================================================================
// CLASSROOM COUNTS
// ============================================================================

/**
 * The one definition of an open classroom (#1100): it has a course (legacy
 * homeroom rows do not), is active (a legacy string `'true'` counts) and is not
 * closed. Mirrors the server's sections summary, so Today and the Classrooms
 * page count the same classrooms.
 */
export function isOpenClassroom(section: { courseId?: string | null; isActive?: boolean | string; status?: string }): boolean {
  return !!section.courseId && (section.isActive === true || section.isActive === 'true') && section.status !== 'closed'
}
