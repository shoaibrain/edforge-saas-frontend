import type { NoticeReceiptsDto, NoticeResponseDto } from '@aibrains/shared-types'
import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { formatGradeLabel } from '@edforge/types'

export type BoardGroup = 'scheduled' | 'live' | 'draft' | 'down'

const GROUPS: ReadonlyArray<readonly [BoardGroup, string]> = [
  ['scheduled', 'Scheduled'],
  ['live', 'Live'],
  ['draft', 'Drafts'],
  ['down', 'Taken down'],
]

const ms = (at: string | undefined) => (at ? Date.parse(at) : Number.NaN)

export function groupOf(n: NoticeResponseDto, now: number): BoardGroup {
  if (n.status === 'draft') return 'draft'
  if (n.status === 'withdrawn' || ms(n.expiresAt) <= now) return 'down'
  return ms(n.publishAt) > now ? 'scheduled' : 'live'
}

const changed = (n: NoticeResponseDto) => ms(n.updatedAt)

/** The board's groups in order: what goes out next first, then the newest. */
export function grouped(items: readonly NoticeResponseDto[], now: number): Array<{ group: BoardGroup; title: string; rows: NoticeResponseDto[] }> {
  return GROUPS.map(([group, title]) => {
    const rows = items.filter((n) => groupOf(n, now) === group)
    rows.sort((a, b) =>
      group === 'scheduled' ? ms(a.publishAt) - ms(b.publishAt) : group === 'live' ? ms(b.publishAt) - ms(a.publishAt) : changed(b) - changed(a),
    )
    return { group, title, rows }
  }).filter((g) => g.rows.length > 0)
}

/** "Today, 7:00 AM", "Yesterday, 1:15 PM", "Friday, February 12, 7:00 AM" (still to come), "Feb 9". */
export function when(at: string, now: number, zone: string): string {
  const today = schoolToday(zone, new Date(now))
  const day = schoolToday(zone, new Date(at))
  const time = formatSchoolTime(at, { timeZone: zone })
  if (day === today) return `Today, ${time}`
  if (day === addIsoDays(today, -1)) return `Yesterday, ${time}`
  if (day > today) return `${formatSchoolDate(at, 'weekday', { timeZone: zone })}, ${time}`
  return formatSchoolDate(at, 'monthDay', { timeZone: zone })
}

function grades(codes: readonly string[]): string {
  const labels = codes.map(formatGradeLabel)
  if (labels.length === 1) return labels[0]
  if (!labels.every((l) => l.startsWith('Grade '))) return labels.join(', ')
  const numbers = labels.map((l) => Number(l.slice(6))).sort((a, b) => a - b)
  const run = numbers.length > 2 && numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1)
  return `Grades ${run ? `${numbers[0]} to ${numbers[numbers.length - 1]}` : numbers.join(', ')}`
}

/** Who a family notice is narrowed to, in words; null when it goes to every family. */
function narrowed(n: NoticeResponseDto): string | null {
  if (n.gradeLevels?.length) return grades(n.gradeLevels)
  if (n.sectionIds?.length) return n.sectionIds.length === 1 ? 'one classroom' : `${n.sectionIds.length} classrooms`
  if (n.groupIds?.length || n.tagIds?.length) return 'a chosen group'
  return null
}

export function audienceLabel(n: NoticeResponseDto): string {
  if (n.audience === 'staff') return 'Staff'
  if (n.audience === 'school') return 'Whole school'
  return `Families · ${narrowed(n) ?? 'whole school'}`
}

/** Who receives a scheduled notice when it goes live. Staff get no push. */
export function getsLine(n: NoticeResponseDto): string {
  if (n.audience === 'staff') return 'All staff get it in Messages then.'
  if (n.audience === 'school') return 'Everyone at the school gets it in Messages with a push then.'
  const of = narrowed(n)
  return `${of ? `The families of ${of}` : 'Families'} get it in Messages with a push then.`
}

export function forLine(n: NoticeResponseDto, school: string): string {
  const to =
    n.audience === 'staff' ? 'For all staff' : n.audience === 'school' ? `For everyone at ${school}` : narrowed(n) ? `For the families of ${narrowed(n)}` : `For the families of ${school}`
  return n.requiresAck ? `${to} · Please acknowledge` : to
}

type Read = NoticeReceiptsDto['items'][number]

/** Who read it, by role, in the order the design lists them. */
export function byRole(audience: NoticeResponseDto['audience'], reads: readonly Read[]) {
  const kind = (r: Read) => (r.role === 'Parent' ? 'Parents' : r.role === 'Student' ? 'Students' : r.role === 'Teacher' ? 'Teachers' : 'Office and leaders')
  const staff = (k: string) => (k === 'Teachers' || k === 'Office and leaders' ? 'Staff' : k)
  const rows = audience === 'staff' ? ['Teachers', 'Office and leaders'] : audience === 'school' ? ['Parents', 'Students', 'Staff'] : ['Parents', 'Students']
  return rows.map((label) => {
    const mine = reads.filter((r) => (audience === 'school' ? staff(kind(r)) : kind(r)) === label)
    return { label, read: mine.length, acknowledged: mine.filter((r) => r.acknowledgedAt).length }
  })
}

/** Each read as a place along the time from publishing to now, 0 to 100. */
export function ribbon(publishAt: string, reads: readonly Read[], now: number) {
  const start = ms(publishAt)
  const span = Math.max(now - start, 60_000)
  return reads.map((r) => ({
    at: Math.min(100, Math.max(0, ((ms(r.readAt) - start) / span) * 100)),
    acknowledged: !!r.acknowledgedAt,
  }))
}

/** The minutes by which more than half of the readers had read it; null when that took over an hour. */
export function halfWithin(publishAt: string, reads: readonly Read[]): number | null {
  if (reads.length === 0) return null
  const after = reads.map((r) => ms(r.readAt) - ms(publishAt)).sort((a, b) => a - b)
  const minutes = Math.max(1, Math.ceil(after[Math.floor(after.length / 2)] / 60_000))
  return minutes <= 60 ? minutes : null
}
