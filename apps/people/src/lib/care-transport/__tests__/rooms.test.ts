import { describe, expect, it } from 'vitest'
import type { ResidenceOccupancyResponseDto, ResidencyResponseDto } from '@aibrains/shared-types'
import { countPlan, firstFreeBed, roomPlan, tapBed } from '../rooms'

const occupancy = {
  rooms: [
    { roomId: 'g12', residenceId: 'girls', name: 'G-12', status: 'available', beds: [
      { bed: '4' },
      { bed: '1', residencyId: 'st-ava', studentId: 'ava', studentName: 'Ava Kim' },
      { bed: '2', residencyId: 'st-grace', studentId: 'grace', studentName: 'Grace Hall' },
    ] },
    { roomId: 'g2', residenceId: 'girls', name: 'G-2', status: 'maintenance', beds: [{ bed: '1' }, { bed: '2' }] },
  ],
} as unknown as ResidenceOccupancyResponseDto

const stays = [
  { residencyId: 'st-ava', status: 'active' },
  { residencyId: 'st-grace', status: 'active', endDate: '2027-06-11' },
] as ResidencyResponseDto[]

describe('roomPlan', () => {
  it('draws rooms and beds in order, out of use, free, a girl and a girl leaving', () => {
    const [g2, g12] = roomPlan(occupancy, stays)
    expect(g2.name).toBe('G-2')
    expect(g2.beds.map((b) => b.state)).toEqual(['out-of-use', 'out-of-use'])
    expect(g12.beds.map((b) => [b.bed, b.state])).toEqual([['1', 'occupied'], ['2', 'leaving'], ['4', 'free']])
    expect(g12.beds[1].endsOn).toBe('2027-06-11')
  })

  it('previews a later date: a stay that ends before it frees its bed, and nothing else moves', () => {
    const later = roomPlan(occupancy, stays, '2027-06-12')[1]
    expect(later.beds.map((b) => b.state)).toEqual(['occupied', 'free', 'free'])
    expect(later.beds[1].studentId).toBeUndefined()
    expect(roomPlan(occupancy, stays, '2027-06-11')[1].beds[1].state).toBe('leaving')
  })

  it('counts free and out-of-use beds now and later', () => {
    expect(countPlan(roomPlan(occupancy, stays))).toEqual({ beds: 5, free: 1, outOfUse: 2 })
    expect(countPlan(roomPlan(occupancy, stays, '2027-06-12')).free).toBe(2)
  })
})

describe('tapBed', () => {
  const [, g12] = roomPlan(occupancy, stays)

  it('opens a girl\'s student record, never Give a bed', () => {
    expect(tapBed(g12.beds[0], true)).toEqual({ open: 'student', studentId: 'ava' })
    expect(tapBed(g12.beds[1], true)).toEqual({ open: 'student', studentId: 'grace' })
  })

  it('opens Give a bed only from a free bed, for a reader who may give it', () => {
    expect(tapBed(g12.beds[2], true)).toEqual({ open: 'give-bed', roomId: 'g12', bed: '4' })
    expect(tapBed(g12.beds[2], false)).toEqual({ open: 'nothing' })
  })

  it('does nothing on a bed out of use', () => {
    expect(tapBed(roomPlan(occupancy, stays)[0].beds[0], true)).toEqual({ open: 'nothing' })
  })

  it('gives a room record its first free bed as the job', () => {
    expect(firstFreeBed(g12)?.bed).toBe('4')
    expect(firstFreeBed(roomPlan(occupancy, stays)[0])).toBeUndefined()
  })
})
