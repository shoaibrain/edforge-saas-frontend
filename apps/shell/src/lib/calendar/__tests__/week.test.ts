import { describe, expect, it } from 'vitest'
import type { SchoolRole } from '@edforge/types'
import { fitVariants, pickVariant, titleForms } from '../fit'
import { lensOptionsFor, lensWord, restrictLayersByRole } from '../lens'
import { joinLeaveRuns } from '../runs'
import type { LayeredEvent } from '../source'
import { minutesInZone } from '../clock'
import { bandsOf, cascade, chooseBell, heightOf, layoutDay, yOf, type BellPeriod } from '../weekLayout'

const period = (n: number, startTime: string, endTime: string, periodType = 'instructional', periodSet?: string): BellPeriod => ({
  periodId: `p${n}`,
  classPeriodName: `Period ${n}`,
  startTime,
  endTime,
  periodType,
  periodSet,
  sortOrder: n,
})

const BELL = [period(1, '09:30', '10:15'), period(2, '10:15', '11:00'), period(3, '11:00', '11:45'), period(4, '11:45', '12:15', 'lunch'), period(5, '12:15', '13:00')]

describe('titles that fit whole (CL-7, R-50)', () => {
  it('offers the title, then a form without the grade word, then the lead before the comma', () => {
    expect(titleForms('Road safety talk, Grades 4 and 5')).toEqual(['Road safety talk, Grades 4 and 5', 'Road safety talk, 4 and 5', 'Road safety talk'])
    expect(titleForms('Library induction, Grade 1')).toEqual(['Library induction, Grade 1', 'Library induction, 1', 'Library induction'])
    expect(titleForms('Fire drill')).toEqual(['Fire drill'])
    expect(titleForms('पुस्तकालय परिचय, कक्षा १')[1]).toBe('पुस्तकालय परिचय, १')
  })

  it('drops the place before the time, then the subline, only after the shortest title', () => {
    const variants = fitVariants('Dental check, Grades 1 and 2', [['10:00 AM', 'Health room']])
    expect(variants.map((v) => [v.title, v.lines])).toEqual([
      ['Dental check, Grades 1 and 2', ['10:00 AM · Health room']],
      ['Dental check, 1 and 2', ['10:00 AM · Health room']],
      ['Dental check', ['10:00 AM · Health room']],
      ['Dental check', ['10:00 AM']],
      ['Dental check', []],
    ])
  })

  it('picks the first variant that fits, else the barest', () => {
    const variants = fitVariants('Dental check, Grades 1 and 2', [['10:00 AM', 'Health room']])
    expect(pickVariant(variants, (v) => v.title.length <= 22)).toBe(1)
    expect(pickVariant(variants, () => false)).toBe(variants.length - 1)
    expect(pickVariant(variants, () => true)).toBe(0)
  })
})

describe('a school with no bell', () => {
  it('keeps the approved band geometry, unnamed', () => {
    const bands = bandsOf([])
    expect(bands.map((b) => b.height)).toEqual([44, 60, 60, 60, 30, 60, 60, 60, 60, 60, 76])
    expect([bands[0]!.start, bands[1]!.start, bands[bands.length - 1]!.end]).toEqual([8 * 60 + 30, 9 * 60 + 30, 17 * 60 + 30])
    expect(bands.every((b) => b.unnamed)).toBe(true)
    expect(bands.map((b) => b.kind)).toEqual(['before', 'period', 'period', 'period', 'break', 'period', 'period', 'period', 'period', 'period', 'after'])
    expect(heightOf(bands)).toBe(630)
  })
})

describe('the lens filter (CL-2)', () => {
  const all = ['events', 'closures', 'terms', 'staff', 'fees', 'leave'] as const
  it('limits a nurse to closures and whole-staff days, and an accountant to fees and closures', () => {
    expect(restrictLayersByRole(['Nurse'], all)).toEqual(['closures', 'staff'])
    expect(restrictLayersByRole(['Accountant'], all)).toEqual(['closures', 'fees'])
    expect(restrictLayersByRole(['Accountant'], ['events', 'terms', 'staff'])).toEqual([])
  })

  it('leaves every other role, and anyone with another role too, as the lens has it', () => {
    expect(restrictLayersByRole(['Principal'], all)).toEqual([...all])
    expect(restrictLayersByRole(['Nurse', 'Teacher'] as SchoolRole[], all)).toEqual([...all])
    expect(restrictLayersByRole([], all)).toEqual([...all])
  })

  it('names the lens by who is looking and offers a nurse and an accountant only their own', () => {
    expect(lensWord('school', ['Principal'])).toBe('school')
    expect(lensWord('classes', ['Teacher'])).toBe('yours')
    expect(lensWord('school', ['Nurse'])).toBe('health')
    expect(lensWord('school', ['Accountant'])).toBe('fees')
    expect(lensWord('me', ['Parent'])).toBe('me')
    expect(lensOptionsFor(['Nurse'], false)).toEqual(['school'])
    expect(lensOptionsFor(['Accountant'], false)).toEqual(['school'])
    expect(lensOptionsFor(['Parent'], true)).toEqual(['me'])
    expect(lensOptionsFor(['Teacher'], false)).toEqual(['classes', 'me', 'school'])
    expect(lensOptionsFor(['Principal'], false)).toEqual(['school', 'classes', 'me'])
  })
})

describe('leave is one bar (CL-7)', () => {
  const leave = (day: string, title: string): LayeredEvent => ({ id: `leave:${day}`, layer: 'leave', role: 'leave', title, start: day })
  it('joins consecutive days with the same words and leaves other items alone', () => {
    const closure: LayeredEvent = { id: 'c', layer: 'closures', role: 'closure', title: 'Holiday', start: '2026-12-15' }
    const out = joinLeaveRuns([leave('2026-12-16', 'On leave: Sunita Rai'), leave('2026-12-17', 'On leave: Sunita Rai'), leave('2026-12-17', 'On leave: Kishor KC'), leave('2026-12-19', 'On leave: Sunita Rai'), closure])
    expect(out.filter((e) => e.role === 'leave').map((e) => [e.title, e.start, e.end])).toEqual([
      ['On leave: Sunita Rai', '2026-12-16', '2026-12-17'],
      ['On leave: Kishor KC', '2026-12-17', undefined],
      ['On leave: Sunita Rai', '2026-12-19', undefined],
    ])
    expect(out).toContain(closure)
  })
})

describe('the week runs on the bell (FS-20)', () => {
  it('chooses the period set with the most periods, in time order', () => {
    const fri = [period(11, '09:30', '10:00', 'instructional', 'Fri'), period(12, '10:00', '10:30', 'instructional', 'Fri')]
    const lower = BELL.map((p) => ({ ...p, periodSet: 'Lower' })).reverse()
    expect(chooseBell([...fri, ...lower]).map((p) => p.periodId)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(chooseBell([])).toEqual([])
  })

  it('makes every period the same height, the break thin, with a band before and after school', () => {
    const bands = bandsOf(BELL)
    expect(bands.map((b) => [b.kind, b.height, b.number])).toEqual([
      ['before', 44, undefined],
      ['period', 60, 1],
      ['period', 60, 2],
      ['period', 60, 3],
      ['break', 30, undefined],
      ['period', 60, 4],
      ['after', 76, undefined],
    ])
    expect(heightOf(bands)).toBe(44 + 60 * 4 + 30 + 60 + 76 - 60)
  })

  it('puts 10:48 AM two-thirds of the way through Period 2, where the now line belongs', () => {
    const bands = bandsOf(BELL)
    const period2 = bands[2]!
    expect(yOf(10 * 60 + 48, bands)).toBeCloseTo(period2.top + period2.height * (33 / 45), 5)
    expect(yOf(8 * 60, bands)).toBe(0)
    expect(yOf(23 * 60, bands)).toBe(heightOf(bands))
  })

  it('reads the clock in the school’s zone', () => {
    expect(minutesInZone(new Date('2026-12-16T05:03:00Z'), 'Asia/Kathmandu')).toBe(10 * 60 + 48)
  })
})

describe('items that start together (CL-3)', () => {
  const at = (start: number, end: number, item: string) => ({ item, start, end })
  it('sits two side by side within 30 minutes, then +N at the foot of the second', () => {
    const { placed, hidden } = cascade([at(600, 660, 'a'), at(610, 660, 'b'), at(620, 660, 'c')])
    expect(placed.map((p) => [p.item, p.slot, p.across, p.depth])).toEqual([
      ['a', 0, 2, 0],
      ['b', 1, 2, 0],
    ])
    expect(hidden.map((h) => [h.host.item, h.items])).toEqual([['b', ['c']]])
  })

  it('steps a later item in by one when it overlaps an earlier one and starts 30 minutes or more after it', () => {
    const together = cascade([at(570, 690, 'a'), at(580, 630, 'b')])
    expect(together.placed.map((p) => [p.item, p.slot, p.depth])).toEqual([
      ['a', 0, 0],
      ['b', 1, 0],
    ])
    const later = cascade([at(570, 690, 'a'), at(630, 660, 'b')])
    expect(later.placed.map((p) => [p.item, p.slot, p.depth])).toEqual([
      ['a', 0, 0],
      ['b', 0, 1],
    ])
  })

  it('keeps a teacher’s own periods in a 60px column with school items beside them, one at a time', () => {
    const bands = bandsOf(BELL)
    const boxes = layoutDay({ bands, own: [at(615, 660, 'own')], items: [at(615, 660, 'a'), at(620, 640, 'b')] })
    const own = boxes.find((b) => b.kind === 'own')!
    expect(own.width).toBe('60px')
    expect(boxes.filter((b) => b.kind === 'item').map((b) => b.item)).toEqual(['a'])
    expect(boxes.find((b) => b.kind === 'more')?.more).toEqual(['b'])
    const alone = layoutDay({ bands, own: [at(615, 660, 'own')], items: [] })
    expect(alone[0]!.width).toBe('calc(100% - 6px)')
  })
})
