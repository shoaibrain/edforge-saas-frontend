/**
 * Night attendance (people-residence-warden-roll-call; RC-4, CR-2, FR-2).
 *
 * A safety roll: every seat starts hollow, the residence head counts each
 * girl by her face, and nothing is marked for her. A girl on an approved pass
 * sits in her room already set, with when she is due back, and is never
 * Missing. Save waits until every girl still on the roll is In or Missing.
 *
 * A girl in the health room counts as in (CR-2). The server keeps no
 * health-room stays yet (edforge #2384), so no one is set that way until it
 * lands.
 */
import type { ResidentialLeaveResponseDto, RollCallSheetResponseDto, SaveRollCallDto } from '@aibrains/shared-types'

type Resident = RollCallSheetResponseDto['residents'][number]

/** How the residence head has counted a girl: not yet, In, or Missing. */
export type NightMark = 'uncounted' | 'in' | 'missing'

export interface NightSeat {
  studentId: string
  name: string
  bed: string
  mark: NightMark
  /** Set when a pass covers tonight: she can't be marked, and this is when she is due back. */
  awayUntil?: string
  /** The note kept on the saved mark. A save without it would wipe it. */
  note?: string
}

export interface NightRoom {
  roomId: string
  roomName: string
  seats: NightSeat[]
}

function markOf(r: Resident): NightMark {
  if (r.mark === 'present' || r.mark === 'late' || r.mark === 'excused') return 'in'
  if (r.mark === 'absent') return 'missing'
  return 'uncounted'
}

/** The sheet as rooms of seats, in room then bed order, passes set. */
export function nightRooms(sheet: RollCallSheetResponseDto, passes: readonly ResidentialLeaveResponseDto[] = []): NightRoom[] {
  const passById = new Map(passes.map((p) => [p.leaveId, p]))
  const rooms = new Map<string, NightRoom>()
  for (const r of sheet.residents) {
    const room = rooms.get(r.roomId) ?? { roomId: r.roomId, roomName: r.roomName ?? '', seats: [] }
    const seat: NightSeat = { studentId: r.studentId, name: r.studentName ?? '', bed: r.bed, mark: markOf(r), ...(r.note && { note: r.note }) }
    // The server sets `leave` only when a pass covers tonight.
    if (r.leave) {
      seat.awayUntil = passById.get(r.leave.leaveId)?.expectedReturn ?? ''
    }
    room.seats.push(seat)
    rooms.set(r.roomId, room)
  }
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })
  return [...rooms.values()]
    .sort((a, b) => byName(a.roomName, b.roomName))
    .map((room) => ({ ...room, seats: [...room.seats].sort((a, b) => byName(a.bed, b.bed)) }))
}

export interface NightCount {
  /** Girls on the roll tonight (passes left out). */
  total: number
  counted: number
  missing: number
  /** Still to count: Save waits on these. */
  toCount: number
  away: number
}

export function countNight(rooms: readonly NightRoom[]): NightCount {
  const c: NightCount = { total: 0, counted: 0, missing: 0, toCount: 0, away: 0 }
  for (const seat of rooms.flatMap((r) => r.seats)) {
    if (seat.awayUntil !== undefined) {
      c.away++
      continue
    }
    c.total++
    if (seat.mark === 'uncounted') c.toCount++
    else c.counted++
    if (seat.mark === 'missing') c.missing++
  }
  return c
}

/** Save is open only once every girl on the roll is In or Missing (RC-4). */
export function nightCanSave(rooms: readonly NightRoom[]): boolean {
  const c = countNight(rooms)
  return c.total > 0 && c.toCount === 0
}

/** One tap on a seat: hollow fills to In, In taps back to hollow. A girl on a pass doesn't change. */
export function tapSeat(seat: NightSeat): NightSeat {
  if (seat.awayUntil !== undefined) return seat
  return { ...seat, mark: seat.mark === 'in' ? 'uncounted' : 'in' }
}

/** The save body: girls on a pass are left to the pass, never sent as absent. */
export function nightSaveBody(version: number, rooms: readonly NightRoom[], backIn?: { ids: ReadonlySet<string>; note: string }): SaveRollCallDto {
  if (!nightCanSave(rooms)) throw new Error('Night attendance is not fully counted')
  const marks = rooms
    .flatMap((r) => r.seats)
    .filter((s) => s.awayUntil === undefined)
    .map((s) => {
      const note = backIn?.ids.has(s.studentId) ? backIn.note : s.note
      return { studentId: s.studentId, mark: s.mark === 'in' ? ('present' as const) : ('absent' as const), ...(note && { note }) }
    })
  return { version, marks }
}

/**
 * Where a residence's night stands, for Care's lead line (CR-2): not started,
 * still counting, someone Missing, or every girl accounted for. Accounted for
 * means every girl is In, on a pass or in the health room; it is never "all
 * in" while one is out on a pass.
 */
export type TonightState = 'not-started' | 'counting' | 'missing' | 'accounted'

export function tonightState(sheet: Pick<RollCallSheetResponseDto, 'version'>, count: NightCount): TonightState {
  if (count.missing > 0) return 'missing'
  if (sheet.version === 0 && count.counted === 0) return 'not-started'
  if (count.toCount > 0) return 'counting'
  return 'accounted'
}
