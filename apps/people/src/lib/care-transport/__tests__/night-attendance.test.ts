import { describe, expect, it } from 'vitest'
import type { ResidentialLeaveResponseDto, RollCallSheetResponseDto } from '@aibrains/shared-types'
import { countNight, nightCanSave, nightRooms, nightSaveBody, tapSeat, tonightState, type NightRoom } from '../night-attendance'

const resident = (studentId: string, roomId: string, roomName: string, bed: string, extra: object = {}) => ({
  studentId, studentName: studentId, residencyId: `r-${studentId}`, roomId, roomName, bed, ...extra,
})

const sheet: RollCallSheetResponseDto = {
  schoolId: 's', residenceId: 'girls', date: '2027-02-10', session: 'night', version: 0,
  residents: [
    resident('scarlett', 'g12', 'G-12', '4'),
    resident('ava', 'g12', 'G-12', '1'),
    resident('mia', 'g2', 'G-2', '2', { leave: { leaveId: 'pass-1', status: 'out' } }),
    resident('zoe', 'g2', 'G-2', '1', { mark: 'absent' }),
  ],
} as RollCallSheetResponseDto

const pass = { leaveId: 'pass-1', expectedReturn: '2027-02-14T16:00:00-07:00' } as ResidentialLeaveResponseDto

describe('nightRooms', () => {
  it('orders rooms and beds as the building does', () => {
    const rooms = nightRooms(sheet, [pass])
    expect(rooms.map((r) => r.roomName)).toEqual(['G-2', 'G-12'])
    expect(rooms[1].seats.map((s) => s.bed)).toEqual(['1', '4'])
  })

  it('starts every seat hollow and keeps marks already saved', () => {
    const seats = nightRooms(sheet, [pass]).flatMap((r) => r.seats)
    expect(seats.find((s) => s.studentId === 'scarlett')?.mark).toBe('uncounted')
    expect(seats.find((s) => s.studentId === 'zoe')?.mark).toBe('missing')
  })

  it('sets a girl on a pass with when she is due back, never as missing', () => {
    const mia = nightRooms(sheet, [pass]).flatMap((r) => r.seats).find((s) => s.studentId === 'mia')
    expect(mia?.awayUntil).toBe(pass.expectedReturn)
    expect(mia?.mark).toBe('uncounted')
  })
})

describe('counting and saving', () => {
  const rooms = nightRooms(sheet, [pass])
  const fill = (rs: NightRoom[], ids: string[]) =>
    rs.map((r) => ({ ...r, seats: r.seats.map((s) => (ids.includes(s.studentId) ? tapSeat(s) : s)) }))

  it('leaves passes out of the count', () => {
    expect(countNight(rooms)).toEqual({ total: 3, counted: 1, missing: 1, toCount: 2, away: 1 })
  })

  it('waits for every girl on the roll to be In or Missing', () => {
    expect(nightCanSave(rooms)).toBe(false)
    expect(nightCanSave(fill(rooms, ['scarlett']))).toBe(false)
    expect(nightCanSave(fill(rooms, ['scarlett', 'ava']))).toBe(true)
  })

  it('has no mark-all: a tap fills one seat and taps back, and a pass never changes', () => {
    const [g2] = rooms
    const mia = g2.seats.find((s) => s.studentId === 'mia')!
    expect(tapSeat(mia)).toBe(mia)
    const ava = rooms[1].seats.find((s) => s.studentId === 'ava')!
    expect(tapSeat(tapSeat(ava)).mark).toBe('uncounted')
  })

  it('sends In and Missing for the girls on the roll, and nothing for a girl on a pass', () => {
    const done = fill(rooms, ['scarlett', 'ava'])
    expect(nightSaveBody(0, done)).toEqual({
      version: 0,
      marks: [
        { studentId: 'zoe', mark: 'absent' },
        { studentId: 'ava', mark: 'present' },
        { studentId: 'scarlett', mark: 'present' },
      ],
    })
    expect(() => nightSaveBody(0, rooms)).toThrow()
  })

  it('cannot save an empty residence', () => {
    expect(nightCanSave([])).toBe(false)
  })
})

describe('tonightState', () => {
  const zero = { total: 3, counted: 0, missing: 0, toCount: 3, away: 1 }
  it('reads not started before the first save', () => {
    expect(tonightState({ version: 0 }, zero)).toBe('not-started')
  })
  it('reads counting while girls are still to count', () => {
    expect(tonightState({ version: 1 }, { ...zero, counted: 1, toCount: 2 })).toBe('counting')
  })
  it('puts Missing first, whatever else is left', () => {
    expect(tonightState({ version: 1 }, { ...zero, counted: 1, missing: 1, toCount: 2 })).toBe('missing')
  })
  it('reads accounted for once every girl is In or on a pass', () => {
    expect(tonightState({ version: 2 }, { ...zero, counted: 3, toCount: 0 })).toBe('accounted')
  })
})

describe('a student saved as missing and then found', () => {
  const rooms = nightRooms(sheet, [pass]).map((r) => ({
    ...r,
    seats: r.seats.map((s) => (s.awayUntil === undefined ? { ...s, mark: 'in' as const } : s)),
  }))

  it('gets the line on their mark', () => {
    const body = nightSaveBody(1, rooms, { ids: new Set(['zoe']), note: 'Marked missing 8:12 PM, recorded in 10:48 AM' })
    expect(body.marks.find((m) => m.studentId === 'zoe')).toEqual({ studentId: 'zoe', mark: 'present', note: 'Marked missing 8:12 PM, recorded in 10:48 AM' })
    expect(body.marks.find((m) => m.studentId === 'ava')).not.toHaveProperty('note')
  })

  it('keeps a saved note on the next save', () => {
    const kept = nightRooms({ ...sheet, residents: [resident('zoe', 'g2', 'G-2', '1', { mark: 'present', note: 'kept' })] } as RollCallSheetResponseDto)
    expect(nightSaveBody(2, kept).marks).toEqual([{ studentId: 'zoe', mark: 'present', note: 'kept' }])
  })
})
