/**
 * Write a notice: what the person has chosen, and the words the page says
 * about it (design final-notices-compose, notices__compose.js). Pure, so the
 * page and its tests read the same sentences.
 */
import type { CreateNoticeDto, NoticeAudience, NoticeResponseDto, UpdateNoticeDto } from '@aibrains/shared-types'

/** Which families, when the audience is families. */
export type Narrow = 'all' | 'grades' | 'classrooms' | 'tag' | 'group'

export interface NoticeDraft {
  title: string
  body: string
  audience: NoticeAudience
  narrow: Narrow
  gradeLevels: string[]
  sectionIds: string[]
  tagIds: string[]
  groupIds: string[]
  when: 'now' | 'later'
  /** yyyy-mm-dd, the school's day. */
  day: string
  /** HH:mm. */
  time: string
  /** yyyy-mm-dd; empty keeps it up. */
  takeDown: string
  ack: boolean
}

export const EMPTY_DRAFT: NoticeDraft = {
  title: '',
  body: '',
  audience: 'school',
  narrow: 'all',
  gradeLevels: [],
  sectionIds: [],
  tagIds: [],
  groupIds: [],
  when: 'now',
  day: '',
  time: '',
  takeDown: '',
  ack: false,
}

/** The backend refuses a tag or group notice that reaches more students (NOTICE_AUDIENCE_TOO_LARGE). */
const AUDIENCE_LIMIT = 3000

export const isBlank = (d: NoticeDraft) => !d.title.trim() || !d.body.trim()

/** The families' pick, once the person has made one: the names and how many students it reaches today. */
export interface FamilyPick {
  kind: Exclude<Narrow, 'all'>
  names: string[]
  /** Students it reaches today; undefined while it is read. */
  students?: number
}

export function pickName(p: FamilyPick): string {
  if (p.kind !== 'grades' || p.names.length < 2 || !p.names.every((n) => /^Grade /.test(n))) return listOf(p.names)
  const bare = p.names.map((n) => n.replace(/^Grade /, ''))
  return `Grades ${listOf(bare)}`
}

/** "Bus 2 riders", "7 A, 8 B and 9 B". */
function listOf(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

const KIND_WORD: Record<FamilyPick['kind'], string> = { grades: 'Grades', classrooms: 'Classrooms', tag: 'Tag', group: 'Saved group' }

export const pickKindWord = (p: FamilyPick) => KIND_WORD[p.kind]

/** Too many students for a tag or a saved group, which the backend refuses before saving. */
export const tooLarge = (p: FamilyPick | null) => !!p && (p.kind === 'tag' || p.kind === 'group') && (p.students ?? 0) > AUDIENCE_LIMIT

const students = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'student' : 'students'}`

/** Possessive of a name the way the design writes it: "bus riders’", "Grade 7’s". */
function possessive(name: string): string {
  const lower = name.charAt(0).toLowerCase() + name.slice(1)
  return /s$/i.test(lower) ? `${lower}’` : `${lower}’s`
}

export interface Said {
  /** The filled button. */
  commit: string
  /** The line beside the commit; phone shows it only when the commit can't run. */
  /** The sentence under the commit: its lead in bold, then the rest. */
  outcome: { lead?: string; rest: string }
  /** The line is a reason the commit can't run. */
  blocked: boolean
  /** Beside the step's name ("38 students", "All staff"). */
  reach: string
  /** Under the audience chips. */
  help: string
  /** At the foot of the circular. */
  forLine: string
}

export interface SayInput {
  draft: NoticeDraft
  pick: FamilyPick | null
  /** Students in all families, when known. */
  allStudents?: number
  schoolName: string
  /** "Friday 7:00 AM", for a later notice. */
  whenWords: string
  /** "Friday at 7:00 AM". */
  whenAt: string
  editing: boolean
  offline: boolean
}

export function say({ draft: d, pick, allStudents, schoolName, whenWords, whenAt, editing, offline }: SayInput): Said {
  const later = d.when === 'later'
  const blank = isBlank(d)
  const families = d.audience === 'families'
  const big = families && tooLarge(pick)
  const narrowed = families && d.narrow !== 'all' ? pick : null
  const count = families ? (narrowed ? narrowed.students : allStudents) : undefined

  const reach = d.audience === 'staff' ? 'All staff' : families && count !== undefined ? students(count) : ''
  const help =
    d.audience === 'staff'
      ? 'Every member of staff sees it in Messages. Staff notices don’t send a push.'
      : d.audience === 'school'
        ? 'Everyone at the school: staff, students and their families.'
        : narrowed && (narrowed.kind === 'tag' || narrowed.kind === 'group')
          ? 'Their families get it, counted again when it goes out. Staff can always read it.'
          : 'Their families get it. Staff can always read it.'
  const forLine =
    d.audience === 'staff'
      ? 'For all staff'
      : d.audience === 'school'
        ? `For everyone at ${schoolName}`
        : narrowed
          ? `For the families of ${narrowed.kind === 'tag' ? possessiveFree(pickName(narrowed)) : pickName(narrowed)}`
          : 'For all families'

  const who = families ? (count !== undefined ? `Families of ${students(count)}` : narrowed ? `Families of ${pickName(narrowed)}` : 'All families') : d.audience === 'staff' ? 'All staff' : 'Everyone at the school'

  let commit: string
  if (editing) commit = 'Save changes'
  else if (blank) commit = d.audience === 'staff' ? 'Publish to all staff' : d.audience === 'families' ? 'Publish to the families' : 'Publish to the whole school'
  else if (later) commit = `Schedule for ${whenWords}`
  else if (d.audience === 'staff') commit = 'Publish to all staff'
  else if (d.audience === 'school') commit = 'Publish to the whole school'
  else if (big && narrowed) commit = `Publish to ${possessive(pickName(narrowed))} families`
  else if (count !== undefined) commit = `Publish to the families of ${students(count)}`
  else if (narrowed) commit = `Publish to the families of ${pickName(narrowed)}`
  else commit = 'Publish to all families'

  let outcome: { lead?: string; rest: string }
  let blocked = false
  if (offline) {
    outcome = { lead: 'No internet, so it can’t publish.', rest: ' The draft is kept on this device; publish when you’re back online.' }
    blocked = true
  } else if (blank) {
    outcome = { rest: 'Write a title and the notice first.' }
    blocked = true
  } else if (big) {
    outcome = { rest: 'Pick a smaller group, or all families, to publish.' }
    blocked = true
  } else if (editing) outcome = { rest: 'Readers see the change at once. Receipts stay.' }
  else if (d.audience === 'staff') outcome = { lead: 'All staff', rest: later ? ` see it in Messages on ${whenAt}.` : ' see it in Messages now.' }
  else if (later) outcome = { lead: who, rest: ` get it and a push on ${whenAt}.` }
  else outcome = { lead: who, rest: d.audience === 'school' ? ' gets it now, with a push.' : ' get it now, with a push.' }

  return { commit, outcome, blocked, reach, help, forLine }
}

/** A tag's name in a sentence reads in lower case ("For the families of bus riders"). */
function possessiveFree(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1)
}

/** A school's wall clock at an instant: its day (yyyy-mm-dd) and time (HH:mm). */
export function wallOf(at: Date, zone: string): { day: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  )
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

const offsetAt = (at: number, zone: string) => {
  const { day, time } = wallOf(new Date(at), zone)
  return Date.parse(`${day}T${time}:00Z`) - Math.floor(at / 60_000) * 60_000
}

/** The instant a wall-clock time in the school's zone names, whatever zone the browser is in. */
export function instantAt(day: string, time: string, zone: string): Date {
  const wall = Date.parse(`${day}T${time}:00Z`)
  if (Number.isNaN(wall)) return new Date(NaN)
  return new Date(wall - offsetAt(wall - offsetAt(wall, zone), zone))
}

const iso = (at: Date) => (Number.isNaN(at.getTime()) ? undefined : at.toISOString())

/** When a later notice goes out, from the school day and time it was given, as ISO. */
export function publishAtOf(d: NoticeDraft, zone: string): string | undefined {
  if (d.when !== 'later' || !d.day || !d.time) return undefined
  return iso(instantAt(d.day, d.time, zone))
}

/** The take-down date as the end of that school day. */
function expiresAtOf(d: NoticeDraft, zone: string): string | undefined {
  if (!d.takeDown) return undefined
  return iso(instantAt(d.takeDown, '23:59', zone))
}

function narrowing(d: NoticeDraft): Pick<CreateNoticeDto, 'gradeLevels' | 'sectionIds' | 'tagIds' | 'groupIds'> {
  if (d.audience !== 'families') return {}
  if (d.narrow === 'grades' && d.gradeLevels.length) return { gradeLevels: d.gradeLevels }
  if (d.narrow === 'classrooms' && d.sectionIds.length) return { sectionIds: d.sectionIds }
  if (d.narrow === 'tag' && d.tagIds.length) return { tagIds: d.tagIds }
  if (d.narrow === 'group' && d.groupIds.length) return { groupIds: d.groupIds }
  return {}
}

export function createBody(d: NoticeDraft, publish: boolean, zone: string): CreateNoticeDto {
  return {
    title: d.title.trim(),
    body: d.body.trim(),
    audience: d.audience,
    ...narrowing(d),
    publishAt: publishAtOf(d, zone),
    expiresAt: expiresAtOf(d, zone),
    requiresAck: d.ack,
    publish,
  }
}

export function updateBody(d: NoticeDraft, version: number, publish: boolean, zone: string): UpdateNoticeDto {
  const n = narrowing(d)
  return {
    title: d.title.trim(),
    body: d.body.trim(),
    audience: d.audience,
    gradeLevels: n.gradeLevels ?? null,
    sectionIds: n.sectionIds ?? null,
    tagIds: n.tagIds ?? null,
    groupIds: n.groupIds ?? null,
    ...(publishAtOf(d, zone) ? { publishAt: publishAtOf(d, zone) } : {}),
    expiresAt: expiresAtOf(d, zone) ?? null,
    requiresAck: d.ack,
    ...(publish ? { action: 'publish' as const } : {}),
    version,
  }
}

/** A notice read back from the server, as the page holds it. */
export function draftOf(n: NoticeResponseDto, zone: string): NoticeDraft {
  const narrow: Narrow = n.gradeLevels?.length ? 'grades' : n.sectionIds?.length ? 'classrooms' : n.tagIds?.length ? 'tag' : n.groupIds?.length ? 'group' : 'all'
  const later = !!n.publishAt && n.status === 'draft'
  const at = n.publishAt ? wallOf(new Date(n.publishAt), zone) : null
  return {
    title: n.title,
    body: n.body,
    audience: n.audience,
    narrow,
    gradeLevels: n.gradeLevels ?? [],
    sectionIds: n.sectionIds ?? [],
    tagIds: n.tagIds ?? [],
    groupIds: n.groupIds ?? [],
    when: later ? 'later' : 'now',
    day: later && at ? at.day : '',
    time: later && at ? at.time : '',
    takeDown: n.expiresAt ? wallOf(new Date(n.expiresAt), zone).day : '',
    ack: n.requiresAck,
  }
}


/**
 * The words that changed between what the person had and what someone else
 * saved, for the conflict state: the old words struck, the new ones after them.
 */
export function marked(before: string, after: string): { text: string; was?: boolean }[] {
  const a = before.split(/(\s+)/)
  const b = after.split(/(\s+)/)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const out: { text: string; was?: boolean }[] = []
  if (start) out.push({ text: a.slice(0, start).join('') })
  const gone = a.slice(start, endA).join('')
  const came = b.slice(start, endB).join('')
  if (gone.trim()) out.push({ text: gone.trim(), was: true }, { text: ' ' })
  if (came) out.push({ text: came })
  if (endB < b.length) out.push({ text: b.slice(endB).join('') })
  return out
}
