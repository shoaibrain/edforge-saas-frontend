import { describe, expect, it } from 'vitest'
import type { LocationResponseDto } from '@aibrains/shared-types'
import type { GradeShift, ShiftsByGrade } from '@/lib/scheduling/shifts'
import type { RoomSectionDto } from '@/services/section-rooms.service'
import { buildRoomRows, formFromInputs, groupRooms, matchesFilter, roomChanges, roomFormOf, unplacedClasses } from '../rooms'

const room = (id: string, roomNumber: string, buildingName?: string, floorNumber?: number): LocationResponseDto => ({
  locationId: id,
  schoolId: 'school-1',
  tenantId: 'tenant-1',
  roomNumber,
  buildingName,
  floorNumber,
  capacity: 30,
  locationType: 'classroom',
  isActive: true,
  createdAt: '2026-04-01T00:00:00.000Z',
  updatedAt: '2026-04-01T00:00:00.000Z',
})

const shift = (id: string, name: string, tone: 'morning' | 'day'): GradeShift => ({
  bellScheduleId: id,
  name,
  start: tone === 'morning' ? '06:00' : '10:00',
  end: tone === 'morning' ? '09:30' : '16:00',
  tone,
  isDefault: false,
})

const morning = shift('bell-morning', 'Morning shift', 'morning')
const day = shift('bell-day', 'Day shift', 'day')
const shifts: ShiftsByGrade = { shifts: [morning, day], byGrade: new Map([['1', morning], ['2', day]]), rest: null }

const section = (id: string, locationId: string | undefined, courseId: string, name?: string): RoomSectionDto => ({
  sectionId: id,
  sectionName: name ?? id,
  courseId,
  locationId,
  isActive: true,
})

const courses = [
  { courseId: 'course-1', gradeLevels: ['1'] },
  { courseId: 'course-2', gradeLevels: ['2'] },
]

const rooms = [room('a101', '101', 'Main', 1), room('a102', '102', 'Main', 2), room('b1', 'B-1')]
const sections = [
  section('s1', 'a101', 'course-1', 'Class 1 A'),
  section('s2', 'a101', 'course-2', 'Class 2 A'),
  section('s3', undefined, 'course-1', 'Class 1 B'),
]

describe('rooms by shift', () => {
  it('puts each class in its grade shift and keeps unplaced classes apart', () => {
    const rows = buildRoomRows(rooms, sections, courses, shifts)
    expect(rows.map((r) => r.room.roomNumber)).toEqual(['101', '102', 'B-1'])
    expect(rows[0]!.morning.map((o) => o.name)).toEqual(['Class 1 A'])
    expect(rows[0]!.day.map((o) => o.name)).toEqual(['Class 2 A'])
    expect(rows[0]!.none).toEqual([])
    expect(rows[2]!.occupants).toEqual([])
  })

  it('marks a room free in a shift when no class meets there', () => {
    const rows = buildRoomRows(rooms, sections, courses, shifts)
    expect(matchesFilter(rows[0]!, 'morning')).toBe(false)
    expect(matchesFilter(rows[0]!, 'day')).toBe(false)
    expect(matchesFilter(rows[1]!, 'morning')).toBe(true)
    expect(matchesFilter(rows[2]!, 'day')).toBe(true)
  })

  it('groups by building and floor, no building last', () => {
    const rows = buildRoomRows(rooms, sections, courses, shifts)
    const groups = groupRooms(rows, 'all')
    expect(groups.map((g) => g.name)).toEqual(['Main', null])
    expect(groups[0]!.floors.map((f) => f.floor)).toEqual([1, 2])
    expect(groups[1]!.floors[0]!.rooms.map((r) => r.room.roomNumber)).toEqual(['B-1'])
  })

  it('filters rooms free in the morning', () => {
    const rows = buildRoomRows(rooms, sections, courses, shifts)
    const groups = groupRooms(rows, 'morning')
    expect(groups.flatMap((g) => g.rooms.map((r) => r.room.roomNumber))).toEqual(['102', 'B-1'])
  })

  it('names classes with no room, or a room the school no longer has', () => {
    expect(unplacedClasses(sections, rooms).map((s) => s.sectionId)).toEqual(['s3'])
    expect(unplacedClasses([...sections, section('s4', 'gone', 'course-1')], rooms).map((s) => s.sectionId)).toEqual(['s3', 's4'])
  })
})

describe('room inspector values', () => {
  it('parses blank seats and floor as unknown', () => {
    expect(formFromInputs({ roomNumber: ' 101 ', locationType: 'lab', capacity: '', buildingName: ' Main ', floorNumber: '' })).toEqual({
      roomNumber: '101',
      locationType: 'lab',
      capacity: null,
      buildingName: 'Main',
      floorNumber: null,
    })
  })

  it('sends only the fields that changed', () => {
    const changes = roomChanges(rooms[0]!, { ...roomFormOf(rooms[0]!), capacity: 35, floorNumber: 2 })
    expect(changes).toEqual({ capacity: 35, floorNumber: 2 })
    expect(roomChanges(rooms[0]!, roomFormOf(rooms[0]!))).toEqual({})
  })
})
