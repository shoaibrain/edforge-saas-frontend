/**
 * The classroom Classwork tab's rules: the stream grouped by topic, the
 * filters, how many students each marked item has marks for, the "Needs a
 * look" counts, moving items and topics, and the create and edit payloads.
 * Pure, so the page, the editor and the tests share one implementation.
 */
import { addDays } from './progress'

export type ClassworkType = 'assignment' | 'quiz' | 'question' | 'material'
export type ClassworkStatus = 'draft' | 'scheduled' | 'published'

export interface StreamItem {
  itemId: string
  type: ClassworkType
  title: string
  description?: string
  topicId?: string
  sortOrder: number
  categoryId?: string
  assessmentCategory?: string
  possiblePoints?: number
  dueDate?: string
  status: ClassworkStatus
  createdAt: string
  updatedAt: string
}

export interface StreamTopic {
  topicId: string
  name: string
  sortOrder: number
}

export const GRADED: readonly ClassworkType[] = ['assignment', 'quiz']

export function isGraded(item: Pick<StreamItem, 'type'>): boolean {
  return GRADED.includes(item.type)
}

export type StreamSort = 'topic' | 'due' | 'newest'

export interface StreamSection {
  topic: StreamTopic | null
  items: StreamItem[]
}

/**
 * Topic sections in their order, items in theirs; "No topic" last. Empty
 * topics show while nothing is filtered, so a new topic is visible at once.
 * Sorting by due date or newest gives one flat section.
 */
export function buildStream(
  items: readonly StreamItem[],
  topics: readonly StreamTopic[],
  opts: { search?: string; type?: ClassworkType | null; sort?: StreamSort },
): StreamSection[] {
  const q = opts.search?.trim().toLowerCase() ?? ''
  const shown = items.filter((i) => (!opts.type || i.type === opts.type) && (!q || i.title.toLowerCase().includes(q) || (i.description ?? '').toLowerCase().includes(q)))
  const filtered = !!q || !!opts.type
  if (opts.sort === 'due') {
    const key = (i: StreamItem) => i.dueDate?.slice(0, 10) || '9999-99-99'
    return [{ topic: null, items: [...shown].sort((a, b) => key(a).localeCompare(key(b)) || a.title.localeCompare(b.title)) }]
  }
  if (opts.sort === 'newest') {
    return [{ topic: null, items: [...shown].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }]
  }
  const byOrder = (a: StreamItem, b: StreamItem) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
  const known = new Set(topics.map((t) => t.topicId))
  const sections: StreamSection[] = [...topics]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((topic) => ({ topic, items: shown.filter((i) => i.topicId === topic.topicId).sort(byOrder) }))
    .filter((s) => !filtered || s.items.length > 0)
  const loose = shown.filter((i) => !i.topicId || !known.has(i.topicId)).sort(byOrder)
  if (loose.length > 0) sections.push({ topic: null, items: loose })
  return sections
}

export function typeCounts(items: readonly StreamItem[]): Record<ClassworkType, number> {
  const out: Record<ClassworkType, number> = { assignment: 0, quiz: 0, question: 0, material: 0 }
  for (const i of items) out[i.type] += 1
  return out
}

export interface MarkGrade {
  studentId: string
  assignments?: ReadonlyArray<{ assignmentId: string; earnedPoints?: number; isMissing?: boolean; isExcused?: boolean }>
}

export interface MarkProgress {
  /** The item has a column in Progress (same id). */
  linked: boolean
  marked: number
  total: number
}

/** Students on the roster with a mark (or Missing, or Excused) for the item's column. */
export function markProgress(itemId: string, grades: readonly MarkGrade[], rosterIds: ReadonlySet<string>): MarkProgress {
  let linked = false
  const done = new Set<string>()
  for (const g of grades) {
    const a = g.assignments?.find((x) => x.assignmentId === itemId)
    if (!a) continue
    linked = true
    if (rosterIds.has(g.studentId) && (typeof a.earnedPoints === 'number' || a.isMissing || a.isExcused)) done.add(g.studentId)
  }
  return { linked, marked: done.size, total: rosterIds.size }
}

export type DueState = 'over' | 'soon' | 'later'

/** Past due, due within the week, or later; null without a due date. */
export function dueState(dueDate: string | undefined, today: string): DueState | null {
  if (!dueDate) return null
  const d = dueDate.slice(0, 10)
  if (d < today) return 'over'
  if (d <= addDays(today, 7)) return 'soon'
  return 'later'
}

export interface StreamLook {
  /** Marks still to enter across marked items. */
  marksToEnter: number
  /** Marked items with marks still to enter. */
  itemsToMark: number
  dueSoon: number
  drafts: number
}

export function streamLook(items: readonly StreamItem[], progress: ReadonlyMap<string, MarkProgress>, today: string): StreamLook {
  let marksToEnter = 0
  let itemsToMark = 0
  for (const i of items) {
    const p = progress.get(i.itemId)
    if (!isGraded(i) || !p?.linked) continue
    const left = Math.max(0, p.total - p.marked)
    if (left > 0) {
      marksToEnter += left
      itemsToMark += 1
    }
  }
  return {
    marksToEnter,
    itemsToMark,
    dueSoon: items.filter((i) => i.status !== 'draft' && dueState(i.dueDate, today) === 'soon').length,
    drafts: items.filter((i) => i.status === 'draft').length,
  }
}

/** The reorder payload after moving one item up or down within its section. */
export function moveWithin<T extends { sortOrder: number }>(list: readonly T[], index: number, dir: -1 | 1, id: (t: T) => string): Array<{ id: string; sortOrder: number }> | null {
  const to = index + dir
  if (to < 0 || to >= list.length) return null
  const next = [...list]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next.map((t, i) => ({ id: id(t), sortOrder: i }))
}

export interface EditorForm {
  type: ClassworkType
  title: string
  description: string
  topicId: string
  dueDate: string
  possiblePoints: string
  categoryId: string
  purpose: 'formative' | 'summative' | 'none'
}

export type EditorErrors = Partial<Record<'title' | 'possiblePoints', 'required' | 'tooLong' | 'invalid'>>

export function validateEditor(f: EditorForm): EditorErrors {
  const e: EditorErrors = {}
  if (!f.title.trim()) e.title = 'required'
  else if (f.title.trim().length > 255) e.title = 'tooLong'
  if (GRADED.includes(f.type) && f.possiblePoints.trim() !== '') {
    const n = Number(f.possiblePoints)
    if (!Number.isFinite(n) || n < 0 || n > 10000) e.possiblePoints = 'invalid'
  }
  return e
}

export function formFromItem(item: StreamItem): EditorForm {
  return {
    type: item.type,
    title: item.title,
    description: item.description ?? '',
    topicId: item.topicId ?? '',
    dueDate: item.dueDate?.slice(0, 10) ?? '',
    possiblePoints: typeof item.possiblePoints === 'number' ? String(item.possiblePoints) : '',
    categoryId: item.categoryId ?? '',
    purpose: item.assessmentCategory === 'formative' || item.assessmentCategory === 'summative' ? item.assessmentCategory : 'none',
  }
}

/** The create payload. Questions and materials carry no points, due date or category. */
export function createPayload(f: EditorForm, status: 'draft' | 'published', categoryName?: string) {
  const graded = GRADED.includes(f.type)
  return {
    type: f.type,
    title: f.title.trim(),
    description: f.description.trim() || undefined,
    topicId: f.topicId || undefined,
    dueDate: graded && f.dueDate ? f.dueDate : undefined,
    possiblePoints: graded && f.possiblePoints.trim() !== '' ? Number(f.possiblePoints) : undefined,
    categoryId: graded && f.categoryId ? f.categoryId : undefined,
    categoryName: graded && f.categoryId ? categoryName : undefined,
    assessmentCategory: graded && f.purpose !== 'none' ? f.purpose : undefined,
    status,
  }
}

/**
 * The fields that changed, ready for PATCH. A cleared description is sent
 * as an empty string and a cleared date, points or topic as null, so
 * clearing sticks. The status changes only when asked: a scheduled item
 * stays scheduled.
 */
export function updatePayload(item: StreamItem, f: EditorForm, status?: 'draft' | 'published', categoryName?: string): Record<string, unknown> {
  const before = formFromItem(item)
  const graded = GRADED.includes(item.type)
  const out: Record<string, unknown> = {}
  if (f.title.trim() !== before.title) out.title = f.title.trim()
  if (f.description.trim() !== before.description.trim()) out.description = f.description.trim()
  if (f.topicId !== before.topicId) out.topicId = f.topicId || null
  if (graded) {
    if (f.dueDate !== before.dueDate) out.dueDate = f.dueDate || null
    if (f.possiblePoints.trim() !== before.possiblePoints) out.possiblePoints = f.possiblePoints.trim() === '' ? null : Number(f.possiblePoints)
    if (f.categoryId !== before.categoryId) {
      out.categoryId = f.categoryId || null
      out.categoryName = f.categoryId ? categoryName ?? null : null
    }
    if (f.purpose !== before.purpose) out.assessmentCategory = f.purpose === 'none' ? null : f.purpose
  }
  if (status && status !== item.status) out.status = status
  return out
}

/** The type tile's colours, shared by the stream, the panel and the editor. */
export const TILE: Record<ClassworkType, string> = {
  assignment: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  quiz: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  question: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  material: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
}
