import { describe, expect, it } from 'vitest'
import type { SchoolPulse } from '../../../../hooks/useSchoolPulses'
import { byNeed, furthestBehind, groupFigures, openClasses } from '../model'

const pulse = (taken: number, total: number, rate: number | null, here = 90): SchoolPulse =>
  ({
    today: { status: 'ready', taken, total, rate: here },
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
})
