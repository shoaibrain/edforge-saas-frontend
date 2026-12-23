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
 * The server has no floor, room rule (who a room suits) or reason and date
 * for a room out of use yet; the floor plan and the "Suits" line wait on
 * those (asked of the residence backend lane, 23 Dec).
 */
import type { ResidenceOccupancyResponseDto, ResidencyResponseDto } from '@aibrains/shared-types'

export type BedState = 'occupied' | 'leaving' | 'free' | 'out-of-use'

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
  outOfUse: boolean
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
    .sort((a, b) => num(a.name, b.name))
    .map((room) => {
      const outOfUse = room.status === 'maintenance'
      const beds = [...room.beds]
        .sort((a, b) => num(a.bed, b.bed))
        .map((b): Bed => {
          if (outOfUse) return { roomId: room.roomId, bed: b.bed, state: 'out-of-use' }
          if (!b.studentId) return { roomId: room.roomId, bed: b.bed, state: 'free' }
          const endsOn = b.residencyId ? endOf.get(b.residencyId) : undefined
          if (from && endsOn && endsOn < from) return { roomId: room.roomId, bed: b.bed, state: 'free' }
          return {
            roomId: room.roomId,
            bed: b.bed,
            state: endsOn ? 'leaving' : 'occupied',
            studentId: b.studentId,
            studentName: b.studentName,
            ...(endsOn && { endsOn }),
          }
        })
      return { roomId: room.roomId, name: room.name, outOfUse, beds }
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
