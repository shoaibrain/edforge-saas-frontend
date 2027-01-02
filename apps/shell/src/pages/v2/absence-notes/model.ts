/**
 * What today's absence notes and the text queue say, worked out from the
 * reads. Pure, so each rule is testable on its own.
 */
import type { AbsenceTextSendDto, MessageConsentDto, WhatsappQueueItemDto } from '@aibrains/shared-types'

export interface AbsentRecord {
  studentId: string
  studentName?: string
  status: string
  sectionId?: string
  ownerSectionId?: string
  classroomName?: string
}

export interface ClassRef {
  sectionId: string
  sectionName?: string
  gradeLevel?: string | number
}

/**
 * Why a family is held back or can't be reached. The dry run says most of it,
 * but its consent reasons are about SMS consent: whether a family agreed to the
 * text queue comes from their recorded `whatsapp` consent.
 */
export type Hold = 'here' | 'no_phone' | 'no_guardian' | 'restricted' | 'no_consent' | 'phone_changed'

interface AbsentChild {
  studentId: string
  name: string
  classKey: string
  classLabel: string
  hold: Hold | null
}

export interface ClassGroup {
  key: string
  label: string
  children: AbsentChild[]
}

const HOLDS: Partial<Record<string, Hold>> = {
  not_absent: 'here',
  no_phone: 'no_phone',
  no_primary_guardian: 'no_guardian',
  contact_restricted: 'restricted',
}

/** Children the dry run says aren't final yet: nothing goes to their families. */
export const notFinalOf = (dry: Pick<AbsenceTextSendDto, 'recipients'> | undefined): Set<string> =>
  new Set((dry?.recipients ?? []).filter((r) => r.reason === 'register_not_final').map((r) => r.studentId))

export const holdsOf = (dry: Pick<AbsenceTextSendDto, 'recipients'> | undefined): Map<string, Hold> =>
  new Map((dry?.recipients ?? []).flatMap((r) => (r.reason && HOLDS[r.reason] ? [[r.studentId, HOLDS[r.reason]!] as const] : [])))

/** Whether the queue can open a chat, going by one guardian's consent when the dry run names them. */
export function consentHold(rows: readonly MessageConsentDto[], guardianId?: string): Hold | null {
  const granted = rows.filter((c) => c.channel === 'whatsapp' && c.status === 'granted' && (!guardianId || c.guardianId === guardianId))
  if (granted.some((c) => c.coversCurrentPhone)) return null
  return granted.length ? 'phone_changed' : 'no_consent'
}

export const holdWords: Record<Hold, string> = {
  here: 'Marked present since, left out',
  no_phone: 'No phone number for the family; call them',
  no_guardian: 'No parent on file',
  restricted: 'The school mustn’t contact this parent',
  no_consent: 'Family hasn’t agreed to texts; call them',
  phone_changed: 'Their number changed since they agreed; call them',
}

/** Children marked excused and not also absent: they get no note, but they are not in school. */
export function excusedCount(records: readonly AbsentRecord[]): number {
  const absent = new Set(records.filter((r) => r.status === 'absent').map((r) => r.studentId))
  return new Set(records.filter((r) => r.status === 'excused' && !absent.has(r.studentId)).map((r) => r.studentId)).size
}

/**
 * Today's absent children by class. A class that hasn't finished attendance is
 * left out: nothing goes to a family until the fact behind it is final.
 */
export function classGroups(records: readonly AbsentRecord[], classes: readonly ClassRef[], waiting: ReadonlySet<string>, holds: ReadonlyMap<string, Hold>): ClassGroup[] {
  const byId = new Map(classes.map((c) => [c.sectionId, c]))
  const groups = new Map<string, ClassGroup & { sort: string }>()
  const seen = new Set<string>()
  for (const r of records) {
    const sectionId = r.ownerSectionId ?? r.sectionId
    if (r.status !== 'absent' || seen.has(r.studentId) || (sectionId && waiting.has(sectionId))) continue
    seen.add(r.studentId)
    const cls = sectionId ? byId.get(sectionId) : undefined
    const label = cls?.sectionName ?? r.classroomName ?? 'No class named'
    const key = cls?.sectionId ?? label
    const grade = Number(cls?.gradeLevel)
    const sort = `${cls ? (Number.isFinite(grade) ? String(grade).padStart(3, '0') : '000') : 'zzz'} ${label}`
    const group = groups.get(key) ?? { key, label, sort, children: [] }
    group.children.push({ studentId: r.studentId, name: r.studentName ?? 'A student', classKey: key, classLabel: label, hold: holds.get(r.studentId) ?? null })
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.sort.localeCompare(b.sort)).map(({ sort: _sort, ...g }) => g)
}

export interface SendPlan {
  /** Everyone the send names: reachable families and those the queue will show as unreachable. */
  studentIds: string[]
  /** Families that will get a text: the button's count. */
  reachable: number
  unreachable: AbsentChild[]
}

export function sendPlan(groups: readonly ClassGroup[], leftOut: ReadonlySet<string>): SendPlan {
  const all = groups.flatMap((g) => g.children).filter((c) => c.hold !== 'here' && !leftOut.has(c.studentId))
  return {
    studentIds: all.map((c) => c.studentId),
    reachable: all.filter((c) => !c.hold).length,
    unreachable: all.filter((c) => c.hold),
  }
}

/** The school's note as it will read for one child. */
export const renderNote = (body: string, firstName: string, date: string): string => body.replace(/\{studentFirstName\}/g, firstName).replace(/\{date\}/g, date)

export const NAME_SLOT = '[first name]'
export const DATE_SLOT = '[date]'
export const toEditable = (body: string) => renderNote(body, NAME_SLOT, DATE_SLOT)
export const fromEditable = (text: string) => text.split(NAME_SLOT).join('{studentFirstName}').split(DATE_SLOT).join('{date}')

/** The number the chat opens to with only its last four digits, after the area code of a US or Canadian number. */
export function maskedNumber(link: string | undefined): string | null {
  const digits = /^https:\/\/wa\.me\/(\d{4,})/.exec(link ?? '')?.[1]
  if (!digits) return null
  const area = /^1(\d{3})\d{7}$/.exec(digits)?.[1]
  return `${area ? `(${area}) ` : ''}•••-${digits.slice(-4)}`
}

export const BLOCKED: Record<NonNullable<WhatsappQueueItemDto['blockedReason']>, string> = {
  no_phone: 'No phone number on file',
  phone_needs_country_code: 'Number needs its country code',
  no_consent: 'Hasn’t agreed to text messages',
  consent_withdrawn: 'Asked not to get text messages',
  consent_phone_changed: 'Number changed since they agreed',
  contact_restricted: 'The school mustn’t contact this parent',
  guardian_not_found: 'No parent on file',
}

export interface Done {
  item: WhatsappQueueItemDto
  status: 'opened' | 'skipped'
  at: number
  by?: string | null
}

export const queueKey = (i: Pick<WhatsappQueueItemDto, 'sendId' | 'party'>) => `${i.sendId} ${i.party}`

export interface QueueView {
  current: WhatsappQueueItemDto | null
  waiting: WhatsappQueueItemDto[]
  blocked: WhatsappQueueItemDto[]
  done: Done[]
  /** "Family k of n", counting only those a chat can open for. */
  position: number
  openable: number
}

/** The server lists only what is still to do, so what this visit did is kept beside it. */
export function queueView(items: readonly WhatsappQueueItemDto[], done: readonly Done[]): QueueView {
  const gone = new Set(done.map((d) => queueKey(d.item)))
  const left = items.filter((i) => !gone.has(queueKey(i)))
  const linkable = left.filter((i) => i.link && !i.blockedReason)
  const opened = done.filter((d) => d.status === 'opened').length
  return {
    current: linkable[0] ?? null,
    waiting: linkable.slice(1),
    blocked: left.filter((i) => !i.link || i.blockedReason),
    done: [...done],
    position: opened + 1,
    openable: opened + linkable.length,
  }
}

/** "Wednesday, Feb 10, 2027", as the notes page writes the day. */
export const noteDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
/** The day as the drawn note words it, without the year. */
export const previewDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })

const list = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

/** The classes still to finish, as the note names them: "7 A and 9 B". */
export const classList = (names: readonly string[]) => list(names.map((n) => n.replace(/^Grade /, '')))

/** The families to ring instead of texting, by child: "Zoe Lee’s and Theo Hunt’s families". */
export const theirFamilies = (names: readonly string[]) => `${list(names.map((n) => `${n}’s`))} ${names.length === 1 ? 'family' : 'families'}`

export const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] ?? ''
export const families = (n: number) => `${n} ${n === 1 ? 'family' : 'families'}`
export const children = (n: number) => `${n} ${n === 1 ? 'child' : 'children'}`
