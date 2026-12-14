import { describe, expect, it } from 'vitest'
import { columnsFromBells, columnsFromProfile, kindOf, missingKinds, overlapOf, rightNow, shiftCards, specialDays } from '../day'
import { BELLS, EXAM_DAY, GRADED, HOLIDAY } from './fixtures'

const TODAY = '2026-06-01'

describe('timeline columns', () => {
  it('gives one column per shift from gradeBells, plus the bell every other grade follows, earliest first', () => {
    const cols = columnsFromProfile(GRADED)
    expect(cols.map((c) => [c.name, c.gradeLevels, c.start, c.end, c.tone])).toEqual([
      ['Morning shift', ['PG', 'NUR'], '06:00', '10:30', 'morning'],
      ['Day shift', null, '10:00', '16:00', 'day'],
    ])
  })

  it('gives the one bell as one column without gradeBells, and none on a closed day', () => {
    expect(columnsFromProfile(EXAM_DAY).map((c) => [c.name, c.tone])).toEqual([['Exam day', 'academics']])
    expect(columnsFromProfile(HOLIDAY)).toEqual([])
    expect(columnsFromProfile(null)).toEqual([])
  })

  it('shades the hand-over only between real shifts, never the fallback', () => {
    expect(overlapOf(columnsFromProfile(GRADED))).toBeNull()
    expect(overlapOf(columnsFromProfile(EXAM_DAY))).toBeNull()
  })

  it('shows the hand-over between two overlapping graded shifts', () => {
    const early = GRADED.gradeBells![0]!
    const profile = {
      ...GRADED,
      gradeBells: [
        { ...early, gradeLevels: ['PG'] },
        { gradeLevels: ['NUR'], bell: { ...early.bell, bellScheduleId: 'bell-early', name: 'Early shift' } },
      ],
    } as typeof GRADED
    expect(overlapOf(columnsFromProfile(profile))).toEqual({ start: '06:00', end: '10:30' })
  })

  it('hides the fallback once every enabled grade has a bell, and shows it while a grade has none', () => {
    expect(columnsFromProfile(GRADED, ['PG', 'NUR', '1'], 'bell-day').map((c) => [c.name, c.fallback])).toEqual([
      ['Morning shift', undefined],
      ['Day shift', true],
    ])
    expect(columnsFromProfile(GRADED, ['PG', 'NUR'], 'bell-day').map((c) => c.name)).toEqual(['Morning shift'])
  })

  it('previews a day type from the bell list, and knows which have none', () => {
    expect(columnsFromBells(BELLS, 'exam', TODAY).map((c) => c.name)).toEqual(['Exam day'])
    expect(columnsFromBells(BELLS, 'normal', TODAY).map((c) => c.name)).toEqual(['Morning shift', 'Day shift'])
    expect([...missingKinds(BELLS, TODAY, 'normal', true)]).toEqual(['half'])
    expect(kindOf(EXAM_DAY)).toBe('exam')
    expect(kindOf(GRADED)).toBe('normal')
  })
})

describe('right now', () => {
  const cols = columnsFromProfile(GRADED)

  it('names the period, when it ends and which shift arrives next', () => {
    const state = rightNow(cols, '09:20')
    expect(state).toMatchObject({ kind: 'in', next: { name: 'Day shift' } })
    if (state?.kind !== 'in') throw new Error('in')
    expect(state.now.map((x) => [x.column.name, x.block?.name, x.endsIn])).toEqual([['Morning shift', 'Period 5', 30]])
  })

  it('says before the first bell and after the last', () => {
    const before = rightNow(cols, '05:30')
    expect(before).toMatchObject({ kind: 'before', start: '06:00' })
    if (before?.kind !== 'before') throw new Error('before')
    expect(before.arrivals.map((c) => [c.name, c.start])).toEqual([['Morning shift', '06:00'], ['Day shift', cols.find((c) => c.name === 'Day shift')!.start]])
    expect(rightNow(cols, '16:00')).toEqual({ kind: 'after' })
  })
})

describe('shift cards and special days', () => {
  it('lists the regular bells still to run, earliest first, with one Default badge and a future start', () => {
    const cards = shiftCards(BELLS, TODAY)
    expect(cards.map((c) => [c.bell.bellScheduleId, c.graded, c.isDefault, c.startsOn])).toEqual([
      ['bell-morning', true, false, null],
      ['bell-next', false, false, '2027-04-14'],
      ['bell-day', false, true, null],
    ])
    expect(cards.filter((c) => c.isDefault)).toHaveLength(1)
  })

  it('lists exam days and other special bells', () => {
    expect(specialDays(BELLS, TODAY).map((b) => b.bellScheduleId)).toEqual(['bell-exam'])
  })
})

describe('shiftGrades', () => {
  it('labels the school-wide bell the fallback once the shifts cover every grade', async () => {
    const { shiftGrades } = await import('../parts')
    const k = (key: string) => key
    const card = (gradeLevels: string[] | null) => ({ bell: { gradeLevels }, graded: !!gradeLevels?.length }) as never
    const school = card(null)
    const cards = [school, card(['NUR', '1']), card(['2'])]
    expect(shiftGrades(school, cards, ['NUR', '1', '2'], (c) => c, k as never)).toBe('fallbackCovered')
    expect(shiftGrades(school, cards, ['NUR', '1', '2', '3'], (c) => c, k as never)).toBe('everyOtherGrade')
    expect(shiftGrades(school, [school], ['NUR'], (c) => c, k as never)).toBe('wholeSchool')
  })
})
