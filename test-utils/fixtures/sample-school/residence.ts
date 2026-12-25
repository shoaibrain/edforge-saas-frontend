/**
 * The sample school's two residences, in the published shapes: rooms, beds and who sleeps in each,
 * the weekend passes and tonight's sheet. The girls' residence is the one the approved screens draw.
 * The boys' residence is only counted there (32 beds, 28 taken), so its boys are the first of the
 * school's Grade 8 to 12 boys.
 *
 * Test only: never import this from application code.
 */

import type {
  ResidenceOccupancyResponseDto,
  ResidenceResponseDto,
  ResidenceRoomResponseDto,
  ResidencyResponseDto,
  ResidentialLeaveResponseDto,
  RollCallSheetResponseDto,
} from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, staffNamed, studentNamed } from '.'
import { at } from './day'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const SINCE = SAMPLE.year.startDate
/** A Grade 12 stay has its end set: the night before the year's leaving day. */
const LAST_NIGHT = '2027-06-11'
const stamp = { createdAt: at(SINCE, '08:00'), updatedAt: at(SINCE, '08:00') }
const id = (kind: string, n: number) => relatedId(SCHOOL, `${kind}${String(n).padStart(6, '0')}`)

/** Each room's name, floor, the grades it is for, and who sleeps in beds 1 to 4. `null` is free. */
type Room = readonly [name: string, floor: string, grades: readonly [from: number, to: number], sleepers: readonly (string | null)[]]
const GIRLS: readonly Room[] = [
  ['G-11', '1', [10, 12], ['Grace Sullivan', 'Aurora Adams', 'Sophia Edwards', 'Alice Hamilton']],
  ['G-12', '1', [8, 10], ['Katherine Miller', 'Susanna Lindgren', 'Lily Vargas', null]],
  ['G-13', '1', [11, 12], ['Alexandra Kowalski-Brennan', 'Nora Brown', 'Rosa Shepherd', 'Maya Thomas']],
  ['G-14', '1', [8, 8], ['Summer Porter', 'Bethany Cooper', 'Olivia Gordon', 'Ava Hernandez']],
  ['G-15', '1', [10, 10], ['Amelia Stewart', 'Lucy King', 'Elena Jackson', null]],
  ['G-16', '1', [10, 10], ['Zoe Spencer', 'Ruby McDonald', 'Sophia Webb', null]],
  ['G-21', '2', [11, 11], ['Leah Richardson', 'Hazel Phillips', 'Evelyn Diaz', 'Aria Castillo']],
  ['G-22', '2', [11, 11], ['Ruby Snyder', 'Priya Perez', 'Emily Stevens', null]],
  ['G-23', '2', [12, 12], ['Tessa Scott', 'Maya Reyes', 'Naomi Bell', 'Isabella Owens']],
  ['G-24', '2', [12, 12], ['Emily Gibson', 'Zoe Wright', 'Alice Cook', 'Aria Watson']],
]
const OUT_OF_USE: Record<string, { reason: string; until: string }> = { 'G-15 4': { reason: 'Window', until: '2027-02-19' } }

const boys = SAMPLE.students.filter((s) => s.gender === 'male' && Number(s.gradeLevel) >= 8).slice(0, 28)
const BOYS: readonly Room[] = Array.from({ length: 8 }, (_, r): Room => [
  `B-1${r + 1}`, '1', [8, 12], Array.from({ length: 4 }, (_, b) => (boys[r * 4 + b] ? name(boys[r * 4 + b]) : null)),
])

const HOUSES = [
  { n: 1, name: "Girls' residence", gender: 'female', head: 'Diane Sherman', rooms: GIRLS },
  { n: 2, name: "Boys' residence", gender: 'male', head: 'Stanley Chavez', rooms: BOYS },
] as const

export const GIRLS_RESIDENCE_ID = id('e1', 1)

function house(h: (typeof HOUSES)[number]) {
  const residenceId = id('e1', h.n)
  const stays: ResidencyResponseDto[] = []
  const rooms = h.rooms.map(([roomName, floor, [from, to], sleepers], r): ResidenceRoomResponseDto => {
    const roomId = id('e2', h.n * 100 + r)
    const outOfUse = OUT_OF_USE[`${roomName} 4`]
    return {
      roomId, residenceId, name: roomName, status: 'available', floor,
      position: { order: r },
      suits: { gender: h.gender, gradeLevels: Array.from({ length: to - from + 1 }, (_, i) => String(from + i)) },
      ...(outOfUse && { outOfUse }),
      beds: sleepers.map((sleeper, b) => {
        const bed = String(b + 1)
        if (!sleeper) return { bed }
        const s = studentNamed(sleeper)
        const residencyId = id('e3', h.n * 1000 + r * 10 + b)
        stays.push({ residencyId, schoolId: SCHOOL, studentId: s.id, residenceId, roomId, bed, startDate: SINCE, status: 'active', ...(s.gradeLevel === '12' && { endDate: LAST_NIGHT }), ...stamp })
        return { bed, residencyId, studentId: s.id, studentName: name(s) }
      }),
    }
  })
  const residence: ResidenceResponseDto = {
    residenceId, schoolId: SCHOOL, name: h.name, restrictedTo: [h.gender], isActive: true, wardenStaffIds: [staffNamed(h.head).id],
    rooms: rooms.length, beds: rooms.reduce((n, x) => n + x.beds.length, 0), occupied: stays.length, ...stamp,
  }
  return { residence, rooms, stays }
}

const built = HOUSES.map(house)
export const SAMPLE_RESIDENCES: readonly ResidenceResponseDto[] = built.map((h) => h.residence)
export const SAMPLE_OCCUPANCY: readonly ResidenceOccupancyResponseDto[] = built.map(({ residence, rooms }) => ({ residence, rooms }))
export const SAMPLE_RESIDENCIES: readonly ResidencyResponseDto[] = built.flatMap((h) => h.stays)

const stayOf = (student: string) => SAMPLE_RESIDENCIES.find((s) => s.studentId === studentNamed(student).id)!

type Ask = [student: string, status: ResidentialLeaveResponseDto['status'], reason: string, destination: string, out: string, back: string, extra?: Partial<ResidentialLeaveResponseDto>]
const PASSES: readonly Ask[] = [
  ['Katherine Miller', 'requested', 'Her grandmother’s birthday. Her uncle Dennis collects her at the gate.', 'Home to Grant Avenue', at('2027-02-12', '14:00'), at('2027-02-16', '16:00'), { collectedBy: 'Her uncle Dennis' }],
  ['Rosa Shepherd', 'requested', 'Dentist', 'Ridgeton Center', at('2027-02-11', '10:00'), at('2027-02-11', '13:00')],
  ['Alexandra Kowalski-Brennan', 'out', 'With her aunt', 'Ridgeton', at('2027-02-09', '17:00'), at('2027-02-11', '17:00'), { actualOut: at('2027-02-09', '17:10') }],
  ['Sophia Edwards', 'out', 'Family', 'Home', at('2027-02-10', '07:00'), at('2027-02-16', '16:00'), { actualOut: at('2027-02-10', '07:05') }],
  ['Summer Porter', 'out', 'Family', 'Home', at('2027-02-08', '15:00'), at(TODAY, '17:00'), { actualOut: at('2027-02-08', '15:20') }],
]
export const SAMPLE_PASSES: readonly ResidentialLeaveResponseDto[] = PASSES.map(([student, status, reason, destination, expectedOut, expectedReturn, extra], n) => {
  const stay = stayOf(student)
  const s = studentNamed(student)
  return {
    leaveId: id('e4', n + 1), schoolId: SCHOOL, studentId: s.id, studentName: name(s), residencyId: stay.residencyId, residenceId: stay.residenceId,
    status, reason, destination, expectedOut, expectedReturn, overdue: false, requestedBy: staffNamed('Diane Sherman').id, ...stamp, ...extra,
  }
})

/** Passes as they stand at a moment: one out and past its return is overdue. */
export const passesAt = (now: string): ResidentialLeaveResponseDto[] =>
  SAMPLE_PASSES.map((p) => ({ ...p, overdue: p.status === 'out' && p.expectedReturn < now }))

/** A night's sheet, those away on a pass named and the first `counted` of the rest already in (a warden saves it in parts). */
export function sheetFor(residenceId: string, date: string, session: RollCallSheetResponseDto['session'], counted = 0): RollCallSheetResponseDto | undefined {
  const h = SAMPLE_OCCUPANCY.find((x) => x.residence.residenceId === residenceId)
  if (!h) return undefined
  const residents = h.rooms.flatMap((room) =>
    room.beds.flatMap((b) => {
      if (!b.studentId || !b.residencyId) return []
      const pass = SAMPLE_PASSES.find((p) => p.studentId === b.studentId && p.status === 'out' && p.expectedReturn.slice(0, 10) >= date)
      return [{ studentId: b.studentId, studentName: b.studentName, residencyId: b.residencyId, roomId: room.roomId, roomName: room.name, bed: b.bed, ...(pass && { leave: { leaveId: pass.leaveId, status: pass.status } }) }]
    }),
  )
  const onLeave = residents.filter((r) => r.leave).length
  const present = Math.min(counted, residents.length - onLeave)
  const marked = new Set(residents.filter((r) => !r.leave).slice(0, present).map((r) => r.studentId))
  return {
    schoolId: SCHOOL, residenceId, date, session, version: present ? 1 : 0,
    residents: residents.map((r) => (marked.has(r.studentId) ? { ...r, mark: 'present' as const } : r)),
    counts: { residents: residents.length, onLeave, present, late: 0, excused: 0, absent: 0, unmarked: residents.length - onLeave - present },
  }
}
