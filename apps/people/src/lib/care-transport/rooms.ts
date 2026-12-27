/**
 * Rooms and beds, and A room (people-residence-rooms-and-beds,
 * people-residence-room; RB-1..RB-8, record rule).
 *
 * Each bed is a person or a free place. Only free, out-of-use, leaving and
 * selected beds are boxed; a girl's bed is quiet. A tap on a girl opens her
 * student record and never starts a bed change; only a free bed opens Give a
 * bed. The "From <date>" switch is a preview: a stay that ends before that
 * date shows its bed free, and nothing changes until a bed is given.
 *
 * Floor, who a room suits and why it is out of use come with the school's
 * room rules; without them the plan is one floor and says neither.
 */
import type { ResidenceOccupancyResponseDto, ResidencyResponseDto } from '@aibrains/shared-types'

type BedState = 'occupied' | 'leaving' | 'free' | 'out-of-use'

export interface Bed {
  roomId: string
  bed: string
  state: BedState
  studentId?: string
  studentName?: string
  /** The stay's last night, when it ends: the girl is leaving. */
  endsOn?: string
}

export interface Room {
  roomId: string
  name: string
  floor?: string
  suits?: { gender?: string; gradeLevels?: string[] }
  outOfUse?: { reason: string; until?: string }
  beds: Bed[]
}

/** What a tap on a bed opens. */
export type BedTap = { open: 'student'; studentId: string } | { open: 'give-bed'; roomId: string; bed: string } | { open: 'nothing' }

const num = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

/**
 * The plan for tonight, or previewed from `from` (YYYY-MM-DD): a stay ending
 * before that day frees its bed in the preview.
 */
export function roomPlan(
  occupancy: ResidenceOccupancyResponseDto,
  stays: readonly ResidencyResponseDto[] = [],
  from?: string,
): Room[] {
  const endOf = new Map(stays.filter((s) => s.status === 'active' && s.endDate).map((s) => [s.residencyId, s.endDate as string]))
  return [...occupancy.rooms]
    .sort((a, b) => num(a.floor ?? '', b.floor ?? '') || (a.position?.order ?? 0) - (b.position?.order ?? 0) || num(a.name, b.name))
    .map((room) => {
      // A room out of use takes no one new; whoever sleeps there still shows.
      const outOfUse = room.outOfUse ?? (room.status === 'maintenance' ? { reason: '' } : undefined)
      const beds = [...room.beds]
        .sort((a, b) => num(a.bed, b.bed))
        .map((b): Bed => {
          if (!b.studentId) return { roomId: room.roomId, bed: b.bed, state: outOfUse ? 'out-of-use' : 'free' }
          const endsOn = b.residencyId ? endOf.get(b.residencyId) : undefined
          if (from && endsOn && endsOn < from) return { roomId: room.roomId, bed: b.bed, state: outOfUse ? 'out-of-use' : 'free' }
          return {
            roomId: room.roomId,
            bed: b.bed,
            state: endsOn ? 'leaving' : 'occupied',
            studentId: b.studentId,
            studentName: b.studentName,
            ...(endsOn && { endsOn }),
          }
        })
      return { roomId: room.roomId, name: room.name, floor: room.floor, suits: room.suits, outOfUse, beds }
    })
}

/**
 * A tap on a bed. `canGive` is the reader's right to give beds (residence
 * head or organization admin); a reader without it opens only girls' records.
 */
export function tapBed(bed: Bed, canGive: boolean): BedTap {
  if (bed.studentId && (bed.state === 'occupied' || bed.state === 'leaving')) return { open: 'student', studentId: bed.studentId }
  if (bed.state === 'free' && canGive) return { open: 'give-bed', roomId: bed.roomId, bed: bed.bed }
  return { open: 'nothing' }
}

export interface PlanCount {
  beds: number
  free: number
  outOfUse: number
}

export function countPlan(rooms: readonly Room[]): PlanCount {
  const beds = rooms.flatMap((r) => r.beds)
  return {
    beds: beds.length,
    free: beds.filter((b) => b.state === 'free').length,
    outOfUse: beds.filter((b) => b.state === 'out-of-use').length,
  }
}

/** A room's first free bed: the one its record's job gives. */
export function firstFreeBed(room: Room): Bed | undefined {
  return room.beds.find((b) => b.state === 'free')
}

/** The rooms floor by floor, in the order they were given. */
export function byFloor(rooms: readonly Room[]): { floor: string; rooms: Room[] }[] {
  const out = new Map<string, Room[]>()
  for (const room of rooms) out.set(room.floor ?? '', [...(out.get(room.floor ?? '') ?? []), room])
  return [...out].map(([floor, list]) => ({ floor, rooms: list }))
}

/** The grades a room is for, as its first and last: one grade when they are the same. */
/** Who a room is for, as the words say it. */
export function suitsWho(room: Room): 'girls' | 'boys' | 'students' {
  return room.suits?.gender === 'female' ? 'girls' : room.suits?.gender === 'male' ? 'boys' : 'students'
}

export function gradeSpan(room: Room): [string, string] | undefined {
  const grades = [...(room.suits?.gradeLevels ?? [])].sort(num)
  return grades.length ? [grades[0], grades[grades.length - 1]] : undefined
}

/** The day the preview shows: the day after the latest stay that has an end, if any has one after `today`. */
export function previewFrom(stays: readonly ResidencyResponseDto[], today: string): string | undefined {
  const last = stays.flatMap((s) => (s.status === 'active' && s.endDate && s.endDate >= today ? [s.endDate] : [])).sort().at(-1)
  if (!last) return undefined
  const day = new Date(`${last}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + 1)
  return day.toISOString().slice(0, 10)
}

/** The rooms a search finds, by room name or by who sleeps there. */
export function findRooms(rooms: readonly Room[], text: string): Room[] {
  const needle = text.trim().toLowerCase()
  if (!needle) return [...rooms]
  return rooms.filter((r) => r.name.toLowerCase().includes(needle) || r.beds.some((b) => b.studentName?.toLowerCase().includes(needle)))
}

export interface BedCandidate<S> {
  student: S
  suits: boolean
}

/** Who may be offered a bed: not already in one, never another gender than the room's, those its grades suit first. */
export function bedCandidates<S extends { studentId: string; gender?: string; currentGradeLevel?: string }>(students: readonly S[], room: Room, taken: ReadonlySet<string>): BedCandidate<S>[] {
  const { gender, gradeLevels } = room.suits ?? {}
  return students
    .filter((s) => !taken.has(s.studentId) && (!gender || !s.gender || s.gender === gender))
    .map((student) => ({ student, suits: !gradeLevels?.length || (!!student.currentGradeLevel && gradeLevels.includes(student.currentGradeLevel)) }))
    .sort((a, b) => Number(b.suits) - Number(a.suits))
}
