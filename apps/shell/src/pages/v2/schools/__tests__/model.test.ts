import { describe, expect, it } from 'vitest'
import type { SchoolPulse } from '../../../../hooks/useSchoolPulses'
import type { ApprovalInboxResponseDto } from '@aibrains/shared-types'
import { byNeed, calledBy, classNames, furthestBehind, groupFigures, openClasses, periodNearlyOver, unread, waitingOf } from '../model'

const pulse = (taken: number, total: number, rate: number | null, here = 90): SchoolPulse =>
  ({
    today: { status: 'ready', taken, total, rate: here },
    moneyState: null,
    students: { marked: 100, enrolled: 100 },
    money: rate == null ? null : { collected: rate, billed: 100, rate, late: 0 },
  }) as unknown as SchoolPulse

const school = (name: string, p: SchoolPulse | undefined) => ({ id: name, name, pulse: p })

describe('all schools', () => {
  it('puts classes not taken first, then the school furthest behind on fees', () => {
    const rows = [school('C', pulse(10, 10, 82)), school('B', pulse(10, 10, 71)), school('A', pulse(8, 10, 90))]
    expect(byNeed(rows).map((r) => r.name)).toEqual(['A', 'B', 'C'])
    expect(openClasses(rows[2]!.pulse)).toBe(2)
  })

  it('says furthest behind only of the one lowest among those that gave a figure', () => {
    const rows = [school('A', pulse(8, 10, 64)), school('B', pulse(10, 10, 71))]
    expect(furthestBehind(rows[0]!, rows)).toBe(true)
    expect(furthestBehind(rows[1]!, rows)).toBe(false)
    expect(furthestBehind(rows[0]!, [rows[0]!])).toBe(false)
  })

  it('totals the group only when every school gave its figure', () => {
    const all = [school('A', pulse(8, 10, 64, 88)), school('B', pulse(10, 10, 72, 94))]
    expect(groupFigures(all)).toEqual({ students: { in: 182, enrolled: 200 }, money: { collected: 136, billed: 200 } })
    expect(groupFigures([...all, school('C', undefined)])).toEqual({ students: null, money: null })
  })

  it('puts a school whose figures did not load last, never as one with nothing waiting', () => {
    const lost = { today: { status: 'failed', taken: 0, total: 0, rate: null } } as unknown as SchoolPulse
    expect(unread(lost)).toBe(true)
    expect(byNeed([school('A', lost), school('B', pulse(10, 10, 90))]).map((r) => r.name)).toEqual(['B', 'A'])
  })

  it('counts the leave in a school’s inbox, and gives no count when a kind did not answer', () => {
    const inbox = (over: Partial<ApprovalInboxResponseDto>) =>
      ({ total: 3, counts: { staff_leave: 1, student_leave: 2 }, unavailable: [], items: [{ kind: 'staff_leave', since: '2027-02-08T09:00:00Z' }], ...over }) as unknown as ApprovalInboxResponseDto
    expect(waitingOf(inbox({}), '2027-02-10', 'UTC')).toEqual({ state: 'ready', total: 3, staff: 1, students: 2, oldestDays: 2 })
    expect(waitingOf(inbox({ unavailable: ['student_leave'] } as Partial<ApprovalInboxResponseDto>), '2027-02-10', 'UTC')).toEqual({ state: 'failed' })
  })

  it('names the school and its classes as the drawing says them, and the period only near its end', () => {
    expect(calledBy('Quarry Hill School')).toBe('Quarry Hill')
    expect(classNames(['Grade 11 A', 'Grade 11 B'], 'en')).toBe('Grade 11 A and 11 B')
    const periods = [{ classPeriodName: 'Period 2', startTime: '09:50', endTime: '10:45' }]
    expect(periodNearlyOver(periods, '10:40')).toBe('Period 2')
    expect(periodNearlyOver(periods, '10:00')).toBeUndefined()
  })
})
