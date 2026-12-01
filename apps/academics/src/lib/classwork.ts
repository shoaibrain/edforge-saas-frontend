/**
 * The classroom Classwork tab's rules: the stream grouped by topic, the
 * filters, how many students each marked item has marks for, the "Needs a
 * look" counts, moving items and topics, the create and edit payloads, and
 * the publish time in the school's time zone. Pure, so the page, the editor
 * and the tests share one implementation.
 */
import { addIsoDays } from '@edforge/date-utils'
import { longDate } from './school-date'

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
  /** When a scheduled item publishes (UTC). */
  scheduledAt?: string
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
  if (d <= addIsoDays(today, 7)) return 'soon'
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
export function createPayload(f: EditorForm, status: ClassworkStatus, categoryName?: string) {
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

/**
 * What a save sends for the publish time: a new time, null to take a
 * scheduled item off the schedule (it goes back to draft), or nothing.
 */
export function scheduleChange(scheduledAt: string | undefined, wanted: string | null): { scheduledAt?: string | null } {
  if (wanted && wanted !== scheduledAt) return { scheduledAt: wanted }
  if (!wanted && scheduledAt) return { scheduledAt: null }
  return {}
}

function knownZone(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return null
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The wall clock in a zone; the device's when the zone is missing or unknown. */
function wallClock(at: Date, timeZone: string | null): { day: string; time: string; ms: number } {
  if (!timeZone) {
    return {
      day: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
      time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
      ms: Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes(), at.getSeconds()),
    }
  }
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const [y, mo, d, mi, se] = ['year', 'month', 'day', 'minute', 'second'].map(get)
  const h = get('hour') % 24
  return { day: `${y}-${pad(mo)}-${pad(d)}`, time: `${pad(h)}:${pad(mi)}`, ms: Date.UTC(y, mo - 1, d, h, mi, se) }
}

/** A day and time on the school's clock ("2026-12-01", "08:00") as the UTC instant the server stores. */
export function scheduleInstant(day: string, time: string, timeZone?: string | null): string {
  const zone = knownZone(timeZone)
  const [y, mo, d] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  if (!zone) return new Date(y, mo - 1, d, h, mi).toISOString()
  const wall = Date.UTC(y, mo - 1, d, h, mi)
  const offset = (at: number) => wallClock(new Date(at), zone).ms - at
  return new Date(wall - offset(wall - offset(wall))).toISOString()
}

/** A stored instant as a day and time on the school's clock. */
export function scheduleParts(instant: string, timeZone?: string | null): { day: string; time: string } {
  const { day, time } = wallClock(new Date(instant), knownZone(timeZone))
  return { day, time }
}

/** "12 Poush 2083 at 08:00" on the school's calendar and clock. */
export function publishTimeText(instant: string, calendar: string, timeZone: string | null | undefined, t: (key: string, values?: Record<string, unknown>) => string): string {
  const { day, time } = scheduleParts(instant, timeZone)
  return t('classrooms.cw.schedule.at', { date: longDate(day, calendar), time })
}

/** Why a publish time can't be saved: missing a part, or not in the future. */
export function scheduleProblem(day: string, time: string, timeZone?: string | null, now: Date = new Date()): 'missing' | 'past' | null {
  if (!day || !time) return 'missing'
  return Date.parse(scheduleInstant(day, time, timeZone)) <= now.getTime() ? 'past' : null
}

/** The type tile's colours, shared by the stream, the panel and the editor. */
export const TILE: Record<ClassworkType, string> = {
  assignment: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  quiz: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  question: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  material: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
}
