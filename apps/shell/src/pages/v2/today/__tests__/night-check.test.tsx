import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { needsOlderNight, nightCheck } from '../model/night-check'

const reads = vi.hoisted(() => ({ byDate: {} as Record<string, unknown>, asked: [] as string[], on: true }))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: () => reads.on }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useNightAttendanceAlerts: (_s: string, { date }: { date: string }, { canRead }: { canRead: boolean }) => {
    if (!canRead) return { state: 'off', refetch: vi.fn() }
    reads.asked.push(date)
    return reads.byDate[date] ?? { state: 'ready', data: { date, session: 'night', absent: [], notTaken: [] }, refetch: vi.fn() }
  },
}))

import { useNightCheck } from '../useNightCheck'

const house = { residenceId: 'h', residenceName: 'Cedar House', residents: 2 }
const boarder = (studentId: string, residenceId = 'h') => ({ studentId, studentName: studentId, residenceId, residenceName: 'Cedar House' })
const read = (date: string, absent: ReturnType<typeof boarder>[] = [], notTaken: (typeof house)[] = []) => ({ date, session: 'night' as const, absent, notTaken })
const ready = (data: ReturnType<typeof read>) => ({ state: 'ready', data, refetch: vi.fn() })

beforeEach(() => { reads.byDate = {}; reads.asked = []; reads.on = true })

describe('nightCheck', () => {
  it('lists a boarder once, at the latest night their residence saved', () => {
    const found = nightCheck([read('2027-02-10', [boarder('a')]), read('2027-02-09', [boarder('a'), boarder('b')])])
    expect(found.missing).toEqual([{ residenceId: 'h', residenceName: 'Cedar House', night: '2027-02-10', students: [{ studentId: 'a', name: 'a' }] }])
  })

  it('keeps last night’s boarder until tonight is saved, and drops them once it is without them', () => {
    const last = read('2027-02-09', [boarder('a')])
    expect(nightCheck([read('2027-02-10', [], [house]), last]).missing).toHaveLength(1)
    expect(nightCheck([read('2027-02-10'), last]).missing).toEqual([])
    expect(nightCheck([undefined, last]).missing).toHaveLength(1)
  })

  it('reports attendance not taken last night, never tonight’s', () => {
    expect(nightCheck([read('2027-02-10', [], [house]), read('2027-02-09')]).notTaken).toEqual([])
    expect(nightCheck([read('2027-02-10'), read('2027-02-09', [], [house])]).notTaken).toEqual([house])
  })

  it('asks for an older night only while a residence has saved none', () => {
    expect(needsOlderNight([read('2027-02-10', [], [house]), read('2027-02-09', [], [house])])).toBe(true)
    expect(needsOlderNight([read('2027-02-10', [], [house]), read('2027-02-09')])).toBe(false)
    expect(needsOlderNight([read('2027-02-10', [], [house]), undefined])).toBe(false)
  })
})

describe('useNightCheck', () => {
  it('reads tonight and last night, across a month end', () => {
    renderHook(() => useNightCheck('s', '2027-03-01', { canRead: true }))
    expect(reads.asked).toEqual(['2027-03-01', '2027-02-28'])
  })

  it('goes back to the night that did save, and still names who was missing then', () => {
    reads.byDate['2027-02-10'] = ready(read('2027-02-10', [], [house]))
    reads.byDate['2027-02-09'] = ready(read('2027-02-09', [], [house]))
    reads.byDate['2027-02-08'] = ready(read('2027-02-08', [boarder('a')]))
    const { result } = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    expect(result.current.missing[0].night).toBe('2027-02-08')
    expect(result.current.notTaken).toEqual([house])
    expect(reads.asked).not.toContain('2027-02-07')
  })

  it('is off, asking nothing, where night attendance is switched off', () => {
    reads.on = false
    const { result } = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    expect(result.current.on).toBe(false)
    expect(reads.asked).toEqual([])
  })

  it('counts a failed or missing night as not checked, and offers to ask again', () => {
    const refetch = vi.fn()
    reads.byDate['2027-02-09'] = { state: 'missing', refetch }
    reads.byDate['2027-02-10'] = { state: 'loading', refetch: vi.fn() }
    const { result } = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    expect(result.current.settled).toBe(false)
    result.current.retry!()
    expect(refetch).toHaveBeenCalledOnce()
  })
})
