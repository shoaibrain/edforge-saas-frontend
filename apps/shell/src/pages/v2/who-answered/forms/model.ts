import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { getGradeLevelLabel } from '@aibrains/shared-types'
import { formatSchoolDate } from '@edforge/date-utils'

export type Group = 'open' | 'draft' | 'closed'

/** The three groups in the order they matter: what families are answering first, the soonest last day at the top. */
export function grouped(forms: readonly GuardianFormResponseDto[]): Array<{ group: Group; title: string; rows: GuardianFormResponseDto[] }> {
  const of = (group: Group, title: string, status: GuardianFormResponseDto['status'], latestFirst = false) => ({
    group,
    title,
    rows: forms.filter((f) => f.status === status).sort((a, b) => (latestFirst ? b.dueDate.localeCompare(a.dueDate) : a.dueDate.localeCompare(b.dueDate))),
  })
  return [of('open', 'Families are answering', 'published'), of('draft', 'Drafts', 'draft'), of('closed', 'Closed', 'closed', true)].filter((g) => g.rows.length > 0)
}

export interface Room {
  sectionId: string
  gradeLevel?: string
}

/** A teacher reads the forms that reach their own classes: the whole school's, their grades' and their rooms'. Never a draft. */
export function forClasses(forms: readonly GuardianFormResponseDto[], rooms: readonly Room[]): GuardianFormResponseDto[] {
  const ids = new Set(rooms.map((r) => r.sectionId))
  const grades = new Set(rooms.map((r) => r.gradeLevel).filter(Boolean))
  return forms.filter((f) => {
    if (f.status === 'draft' || rooms.length === 0) return false
    if (f.sectionIds?.length) return f.sectionIds.some((id) => ids.has(id))
    if (f.gradeLevels?.length) return f.gradeLevels.some((g) => grades.has(g))
    return true
  })
}

const list = (words: readonly string[]) => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

/** "Whole school", "Grades 6 to 8", "8 B and 8 C". */
export function whoFor(f: GuardianFormResponseDto, roomName: (sectionId: string) => string | undefined): string {
  if (f.sectionIds?.length) {
    const names = f.sectionIds.map(roomName)
    if (names.some((n) => !n)) return f.sectionIds.length === 1 ? '1 class' : `${f.sectionIds.length} classes`
    return list((names as string[]).map((n) => n.replace(/^Grade /, '')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))
  }
  const codes = f.gradeLevels ?? []
  if (!codes.length) return 'Whole school'
  const numbers = codes.map(Number)
  if (numbers.every(Number.isInteger)) {
    const sorted = [...numbers].sort((a, b) => a - b)
    if (sorted.length === 1) return `Grade ${sorted[0]}`
    if (sorted.at(-1)! - sorted[0] === sorted.length - 1 && sorted.length > 2) return `Grades ${sorted[0]} to ${sorted.at(-1)}`
    return `Grades ${list(sorted.map(String))}`
  }
  return list(codes.map((c) => getGradeLevelLabel(c)))
}

/** A school day as the family form pages say it: "Monday, Mar 1". */
export function dayWords(date: string): string {
  const day = date.slice(0, 10)
  return `${formatSchoolDate(day, 'weekday').split(',')[0]}, ${formatSchoolDate(day, 'monthDay')}`
}

export function whenLine(f: GuardianFormResponseDto): string {
  return f.status === 'closed' ? `Closed ${dayWords(f.dueDate)}` : `Answer by ${dayWords(f.dueDate)}`
}
