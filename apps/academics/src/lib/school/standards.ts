/**
 * The standards browser's arithmetic: the catalogue as a forest under each
 * parent, what a search or filter shows (matches with their ancestors, so a
 * found outcome keeps its competency), outcomes (standards with no child),
 * and which outcomes the year's coverage counts as aligned or assessed.
 */
import { sortGradeCodes } from '../../schemas/course.form'
import type { LearningStandard, StandardsCoverageRow } from '../../types/wave1'

export interface StandardsFilter {
  frameworkId: string | null
  subject: string | null
  grade: string | null
  query: string
}

export interface StandardNode {
  standard: LearningStandard
  children: StandardNode[]
}

export interface SubjectGroup {
  /** Null for standards with no subject. */
  subject: string | null
  roots: StandardNode[]
}

/** As the server compares grade labels and subjects. */
export function normalise(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function inFramework(standards: readonly LearningStandard[], frameworkId: string | null): LearningStandard[] {
  return frameworkId ? standards.filter((s) => s.contentStandardId === frameworkId) : [...standards]
}

/** Ids of the standards with no child among `standards`. */
export function outcomeIds(standards: readonly LearningStandard[]): Set<string> {
  const parents = new Set(standards.map((s) => s.parentLearningStandardId).filter(Boolean))
  return new Set(standards.filter((s) => !parents.has(s.learningStandardId)).map((s) => s.learningStandardId))
}

function matches(s: LearningStandard, filter: StandardsFilter): boolean {
  const q = normalise(filter.query)
  if (q && !normalise(s.learningStandardItemCode).includes(q) && !normalise(s.description).includes(q)) return false
  if (filter.subject && normalise(s.academicSubjectDescriptor ?? '') !== normalise(filter.subject)) return false
  if (filter.grade && !s.gradeLevels.some((g) => normalise(g) === normalise(filter.grade as string))) return false
  return true
}

export function isFiltering(filter: StandardsFilter): boolean {
  return !!(filter.query.trim() || filter.subject || filter.grade)
}

/** The framework's standards that match, each with its ancestors; the matches themselves in `matched`. */
export function filterStandards(standards: readonly LearningStandard[], filter: StandardsFilter): { shown: LearningStandard[]; matched: Set<string> } {
  const scope = inFramework(standards, filter.frameworkId)
  if (!isFiltering(filter)) return { shown: scope, matched: new Set(scope.map((s) => s.learningStandardId)) }
  const byId = new Map(scope.map((s) => [s.learningStandardId, s]))
  const matched = new Set(scope.filter((s) => matches(s, filter)).map((s) => s.learningStandardId))
  const keep = new Set<string>()
  for (const id of matched) {
    let cursor: string | undefined = id
    while (cursor && !keep.has(cursor) && byId.has(cursor)) {
      keep.add(cursor)
      cursor = byId.get(cursor)?.parentLearningStandardId
    }
  }
  return { shown: scope.filter((s) => keep.has(s.learningStandardId)), matched }
}

/** A forest: a standard whose parent is not among `standards` is a root. Order follows `standards` (the server's code order). */
export function standardsForest(standards: readonly LearningStandard[]): StandardNode[] {
  const nodes = new Map(standards.map((s) => [s.learningStandardId, { standard: s, children: [] as StandardNode[] }]))
  const roots: StandardNode[] = []
  for (const s of standards) {
    const node = nodes.get(s.learningStandardId) as StandardNode
    const parent = s.parentLearningStandardId ? nodes.get(s.parentLearningStandardId) : undefined
    if (parent && parent !== node) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

/** Roots grouped by their subject, subjects in alphabetical order and "no subject" last. */
export function groupBySubject(roots: readonly StandardNode[]): SubjectGroup[] {
  const groups = new Map<string | null, StandardNode[]>()
  for (const root of roots) {
    const subject = root.standard.academicSubjectDescriptor?.trim() || null
    groups.set(subject, [...(groups.get(subject) ?? []), root])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([subject, list]) => ({ subject, roots: list }))
}

export function subjectsOf(standards: readonly LearningStandard[]): string[] {
  const seen = new Map<string, string>()
  for (const s of standards) {
    const subject = s.academicSubjectDescriptor?.trim()
    if (subject && !seen.has(normalise(subject))) seen.set(normalise(subject), subject)
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

export function gradesOf(standards: readonly LearningStandard[]): string[] {
  return sortGradeCodes(standards.flatMap((s) => s.gradeLevels))
}

/** Every standard below a node in the forest. */
export function descendantIds(node: StandardNode): string[] {
  return node.children.flatMap((c) => [c.standard.learningStandardId, ...descendantIds(c)])
}

/** The outcomes any course plans to cover (aligned) and those this year's classwork and exams checked (assessed). */
export function coverageSets(rows: readonly StandardsCoverageRow[]): { aligned: Set<string>; assessed: Set<string> } {
  return {
    aligned: new Set(rows.flatMap((r) => r.alignedOutcomeIds)),
    assessed: new Set(rows.flatMap((r) => r.assessedOutcomeIds)),
  }
}
