/**
 * Rooms, worked out from the reads: each room's classes per shift, grouped by
 * building and floor, the free-room filter and the classes still without a
 * room. Pure, so grouping and the filter are tested from fixtures.
 */
import type { LocationResponseDto, LocationType, UpdateLocationDto } from '@aibrains/shared-types'
import type { ShiftTone, ShiftsByGrade } from '@/lib/scheduling/shifts'
import type { RoomSectionDto } from '@/services/section-rooms.service'
import type { CourseGrades } from '@/lib/school/course-grades'

export type ShiftKey = ShiftTone | 'none'
export type RoomFilter = 'all' | 'morning' | 'day'

export interface Occupant {
  sectionId: string
  /** The class's short name: its number, else its name, else its course. */
  name: string
  shift: ShiftKey
}

export interface RoomRow {
  room: LocationResponseDto
  occupants: Occupant[]
  morning: Occupant[]
  day: Occupant[]
  /** Classes whose grade has no shift yet. */
  none: Occupant[]
}

export interface FloorGroup {
  /** Null when the room has no floor. */
  floor: number | null
  rooms: RoomRow[]
}

export interface BuildingGroup {
  key: string
  /** Null when the room has no building. */
  name: string | null
  floors: FloorGroup[]
  rooms: RoomRow[]
}

export interface RoomForm {
  roomNumber: string
  locationType: LocationType
  capacity: number | null
  buildingName: string
  floorNumber: number | null
}

export const ROOM_TYPES: readonly LocationType[] = ['classroom', 'lab', 'gym', 'auditorium', 'library', 'office', 'cafeteria', 'other']

const byRoomNumber = (a: RoomRow, b: RoomRow) => a.room.roomNumber.localeCompare(b.room.roomNumber, undefined, { numeric: true, sensitivity: 'base' })

/** A class's name as the bubbles and chips show it. */
function sectionLabel(section: RoomSectionDto): string {
  return section.sectionName?.trim() || section.sectionNumber?.trim() || section.courseName?.trim() || section.sectionId.slice(0, 8)
}

/** The shifts a section's grades follow; a course can span grades in more than one shift. */
function shiftsOf(section: RoomSectionDto, gradesOf: Map<string, string[]>, shifts: ShiftsByGrade): Set<ShiftKey> {
  const codes = (section.courseId && gradesOf.get(section.courseId)) || []
  const keys = new Set<ShiftKey>()
  for (const code of codes) {
    const shift = shifts.byGrade.get(code) ?? shifts.rest
    keys.add(shift?.tone ?? 'none')
  }
  if (keys.size === 0) keys.add('none')
  return keys
}

/**
 * Each active room with the classes that meet in it, by shift. A class is in a
 * shift when any of its course's grades follows that shift; a class with no
 * grade shift is kept apart rather than guessed into one.
 */
export function buildRoomRows(
  rooms: readonly LocationResponseDto[],
  sections: readonly RoomSectionDto[],
  courses: readonly CourseGrades[],
  shifts: ShiftsByGrade,
): RoomRow[] {
  const gradesOf = new Map(courses.map((c) => [c.courseId, c.gradeLevels ?? []]))
  const byRoom = new Map<string, Occupant[]>()
  for (const section of sections) {
    if (!section.locationId || section.isActive === false || section.status === 'closed') continue
    const keys = shiftsOf(section, gradesOf, shifts)
    const occupant = { sectionId: section.sectionId, name: sectionLabel(section), shift: [...keys][0]! }
    const list = byRoom.get(section.locationId) ?? []
    for (const shift of keys) list.push({ ...occupant, shift })
    byRoom.set(section.locationId, list)
  }
  return rooms
    .map((room) => {
      const occupants = byRoom.get(room.locationId) ?? []
      return {
        room,
        occupants,
        morning: occupants.filter((o) => o.shift === 'morning'),
        day: occupants.filter((o) => o.shift === 'day'),
        none: occupants.filter((o) => o.shift === 'none'),
      }
    })
    .sort(byRoomNumber)
}

/** A room is free in a shift when no class meets there in it. */
export function matchesFilter(row: RoomRow, filter: RoomFilter): boolean {
  if (filter === 'morning') return row.morning.length === 0
  if (filter === 'day') return row.day.length === 0
  return true
}

/** Rooms grouped by building, then by floor; no building and no floor come last. */
export function groupRooms(rows: readonly RoomRow[], filter: RoomFilter = 'all'): BuildingGroup[] {
  const shown = rows.filter((row) => matchesFilter(row, filter))
  const buildings = new Map<string, { name: string | null; rooms: RoomRow[] }>()
  for (const row of shown) {
    const name = row.room.buildingName?.trim() || null
    const key = name ? `b:${name}` : 'none'
    const group = buildings.get(key) ?? { name, rooms: [] }
    group.rooms.push(row)
    buildings.set(key, group)
  }
  return [...buildings.entries()]
    .map(([key, group]) => {
      const floors = new Map<number | null, RoomRow[]>()
      for (const row of group.rooms) {
        const floor = row.room.floorNumber ?? null
        floors.set(floor, [...(floors.get(floor) ?? []), row])
      }
      return {
        key,
        name: group.name,
        rooms: group.rooms,
        floors: [...floors.entries()]
          .map(([floor, rooms]) => ({ floor, rooms: rooms.sort(byRoomNumber) }))
          .sort((a, b) => (a.floor ?? Number.MAX_SAFE_INTEGER) - (b.floor ?? Number.MAX_SAFE_INTEGER)),
      }
    })
    .sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name)))
}

/** Classes with no room, or with a room the school no longer has: the page's one suggestion. */
export function unplacedClasses(
  sections: readonly RoomSectionDto[],
  rooms: readonly LocationResponseDto[],
): RoomSectionDto[] {
  const known = new Set(rooms.map((r) => r.locationId))
  return sections.filter((s) => s.isActive !== false && s.status !== 'closed' && (!s.locationId || !known.has(s.locationId)))
}

export function roomFormOf(room: LocationResponseDto): RoomForm {
  return {
    roomNumber: room.roomNumber,
    locationType: room.locationType,
    capacity: room.capacity ?? null,
    buildingName: room.buildingName ?? '',
    floorNumber: room.floorNumber ?? null,
  }
}

export const emptyRoomForm = (): RoomForm => ({ roomNumber: '', locationType: 'classroom', capacity: null, buildingName: '', floorNumber: null })

const int = (value: string): number | null => {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

/** Parse what the inspector typed; blank seats and floor stay unknown. */
export function formFromInputs(input: { roomNumber: string; locationType: LocationType; capacity: string; buildingName: string; floorNumber: string }): RoomForm {
  return {
    roomNumber: input.roomNumber.trim(),
    locationType: input.locationType,
    capacity: int(input.capacity),
    buildingName: input.buildingName.trim(),
    floorNumber: int(input.floorNumber),
  }
}

/** Only the fields the operator changed; the server keeps every other value. */
export function roomChanges(room: LocationResponseDto, form: RoomForm): UpdateLocationDto {
  const before = roomFormOf(room)
  const changes: UpdateLocationDto = {}
  if (form.roomNumber !== before.roomNumber) changes.roomNumber = form.roomNumber
  if (form.locationType !== before.locationType) changes.locationType = form.locationType
  if (form.capacity !== before.capacity) changes.capacity = form.capacity ?? undefined
  if (form.buildingName !== before.buildingName) changes.buildingName = form.buildingName || undefined
  if (form.floorNumber !== before.floorNumber) changes.floorNumber = form.floorNumber ?? undefined
  return changes
}

/** One row of the Rooms settings page: a floor of classrooms, or one lab or shared room. */
export interface DrawnLine {
  key: string
  /** Set on a floor's row; a single room's row is named by the room. */
  room?: string
  floor: number | null
  building: string | null
  names: string[]
  classes: string[]
}

export interface DrawnRooms {
  classrooms: DrawnLine[]
  shared: DrawnLine[]
  /** More than one building among the classroom floors, so a row names its building. */
  severalBuildings: boolean
}

const classNames = (row: RoomRow) => [...new Set(row.occupants.map((o) => o.name))]

const singleLine = (row: RoomRow): DrawnLine => ({
  key: row.room.locationId,
  room: row.room.roomNumber,
  floor: row.room.floorNumber ?? null,
  building: row.room.buildingName?.trim() || null,
  names: [row.room.roomNumber],
  classes: classNames(row),
})

/** Classrooms by building and floor; labs one by one under them; every other room is shared. */
export function drawnRooms(rows: readonly RoomRow[]): DrawnRooms {
  const floors = groupRooms(rows.filter((r) => r.room.locationType === 'classroom')).flatMap((building) =>
    building.floors.map(({ floor, rooms }) => ({
      key: `${building.key}:${floor ?? 'none'}`,
      floor,
      building: building.name,
      names: rooms.map((r) => r.room.roomNumber),
      classes: [],
    })),
  )
  const labs = rows.filter((r) => r.room.locationType === 'lab').map(singleLine)
  const shared = rows.filter((r) => r.room.locationType !== 'classroom' && r.room.locationType !== 'lab').map(singleLine)
  return {
    classrooms: [...floors, ...labs],
    shared,
    severalBuildings: new Set(floors.map((f) => f.building)).size > 1,
  }
}
