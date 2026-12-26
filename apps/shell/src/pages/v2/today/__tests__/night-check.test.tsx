import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nightCheck } from '../model/night-check'

const reads = vi.hoisted(() => ({ byDate: {} as Record<string, unknown>, asked: [] as string[] }))
vi.mock('@edforge/api-client/hooks', () => ({
  useNightAttendanceAlerts: (_s: string, { date }: { date: string }) => {
    reads.asked.push(date)
    return reads.byDate[date] ?? { state: 'off', refetch: vi.fn() }
  },
}))

import { useNightCheck } from '../useNightCheck'

const boarder = (studentId: string, studentName?: string, note?: string) => ({ studentId, studentName, residenceId: 'h', residenceName: 'Cedar House', note })
const read = (date: string, absent: ReturnType<typeof boarder>[], notTaken: { residenceId: string; residenceName: string; residents: number }[] = []) => ({ date, session: 'night' as const, absent, notTaken })

beforeEach(() => { reads.byDate = {}; reads.asked = [] })

describe('nightCheck', () => {
  it('names each boarder once, at the newer night, and keeps one missed only last night', () => {
    const items = nightCheck(
      read('2027-02-10', [boarder('a', 'Alex Rowe', 'Not in the room')], [{ residenceId: 'h', residenceName: 'Cedar House', residents: 2 }]),
      read('2027-02-09', [boarder('a', 'Alex Rowe'), boarder('b')]),
    )
    expect(items.map((i) => [i.title, i.sub, i.night])).toEqual([
      ['Alex Rowe was missing tonight', 'Cedar House · Not in the room', '2027-02-10'],
      ['A boarder was missing last night', 'Cedar House', '2027-02-09'],
    ])
  })

  it('drops last night’s boarder once their residence is saved tonight without them', () => {
    const last = read('2027-02-09', [boarder('a', 'Alex Rowe')])
    const house = { residenceId: 'h', residenceName: 'Cedar House', residents: 1 }
    expect(nightCheck(read('2027-02-10', []), last)).toEqual([])
    expect(nightCheck(read('2027-02-10', [], [house]), last)).toHaveLength(1)
    expect(nightCheck(undefined, last)).toHaveLength(1)
  })

  it('reports attendance not taken last night, never tonight’s', () => {
    const house = { residenceId: 'h', residenceName: 'Cedar House', residents: 1 }
    const items = nightCheck(read('2027-02-10', [], [house]), read('2027-02-09', [], [house]))
    expect(items).toEqual([{ key: 'not-taken-h', title: 'Cedar House didn’t take attendance last night', sub: '1 boarder not checked', residenceId: 'h', night: '2027-02-09' }])
  })
})

describe('useNightCheck', () => {
  it('reads tonight and last night, across a month end', () => {
    renderHook(() => useNightCheck('s', '2027-03-01', { canRead: true }))
    expect(reads.asked).toEqual(['2027-03-01', '2027-02-28'])
  })

  it('offers to ask again for a night that failed, and says nothing where roll call is off', () => {
    const off = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    expect(off.result.current).toEqual({ items: [], retry: undefined, unread: undefined, settled: true })
    const refetch = vi.fn()
    reads.byDate['2027-02-09'] = { state: 'failed', refetch }
    const failed = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    failed.result.current.retry!()
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('counts a 404 as not checked, and is not settled while a night loads', () => {
    reads.byDate['2027-02-09'] = { state: 'missing', refetch: vi.fn() }
    reads.byDate['2027-02-10'] = { state: 'loading', refetch: vi.fn() }
    const { result } = renderHook(() => useNightCheck('s', '2027-02-10', { canRead: true }))
    expect(result.current.unread).toBe('last night’s')
    expect(result.current.settled).toBe(false)
  })
})
