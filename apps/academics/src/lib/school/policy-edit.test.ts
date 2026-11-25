import { describe, expect, it } from 'vitest'
import { draftAsPolicy, draftFrom, draftToPayload, letterChanges, validateDraft, type SavedPolicy } from './policy-edit'

const saved: SavedPolicy = {
  policyName: 'Standard grading',
  isDefault: true,
  gpaScale: '4.0',
  roundingRule: 'nearest',
  minimumPassingGrade: 35,
  letterGrades: [
    { letter: 'A', minPercentage: 80, maxPercentage: 100, gpaPoints: 4, isPassing: true },
    { letter: 'C', minPercentage: 35, maxPercentage: 79.99, gpaPoints: 2, isPassing: true },
    { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0, isPassing: false },
    { letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isPassing: false, isTerminalFail: true },
  ],
  categoryWeights: [
    { categoryId: 'tests', categoryName: 'Tests', weight: 70 },
    { categoryId: 'hw', categoryName: 'Homework', weight: 30, dropLowest: 1 },
  ],
  dropLowestScores: [{ categoryId: 'hw', count: 2 }],
}

describe('draftFrom', () => {
  it('keeps NG outside the scale and reads drop-lowest from dropLowestScores', () => {
    const d = draftFrom(saved)
    expect(d.letters.map((l) => l.letter)).toEqual(['A', 'C', 'E'])
    expect(d.ng).toBe(true)
    expect(d.categories.find((c) => c.categoryId === 'hw')?.dropLowest).toBe('2')
    expect(validateDraft(d)).toEqual([])
  })

  it('starts a new policy with a valid A+ to E scale', () => {
    const d = draftFrom(null)
    d.name = 'New'
    expect(validateDraft(d).map((p) => p.code)).toEqual(['categoryRequired'])
    d.categories[0].name = 'Classwork'
    expect(validateDraft(d)).toEqual([])
  })
})

describe('validateDraft', () => {
  const codes = (patch: (d: ReturnType<typeof draftFrom>) => void) => {
    const d = draftFrom(saved)
    patch(d)
    return validateDraft(d).map((p) => p.code)
  }
  it('a Division scheme needs named bands with distinct floors from 0 to 100', () => {
    expect(codes((d) => (d.scheme = 'division'))).toEqual(['divisionsRequired'])
    expect(codes((d) => {
      d.scheme = 'division'
      d.divisions = [{ key: 'a', label: '', min: '60' }, { key: 'b', label: 'Second', min: '60' }, { key: 'c', label: 'Third', min: '120' }]
    })).toEqual(['divisionLabelRequired', 'divisionDuplicate', 'divisionMinInvalid'])
    expect(codes((d) => (d.divisions = [{ key: 'a', label: '', min: '' }]))).toEqual([])
  })
  it('finds gaps, overlaps, start and end', () => {
    expect(codes((d) => (d.letters[1].to = '78'))).toEqual(['gap'])
    expect(codes((d) => (d.letters[1].to = '85'))).toEqual(['overlap'])
    expect(codes((d) => (d.letters[2].from = '5'))).toEqual(['startZero'])
    expect(codes((d) => (d.letters[0].to = '99'))).toEqual(['reach100'])
  })
  it('requires the pass mark to start a letter and weights to total 100', () => {
    expect(codes((d) => (d.passMark = '40'))).toEqual(['passNotStart'])
    expect(codes((d) => (d.categories[0].weight = '60'))).toEqual(['weightsTotal'])
    expect(codes((d) => (d.name = ' '))).toEqual(['nameRequired'])
    expect(codes((d) => (d.letters[0].gpa = '4.5'))).toEqual(['gpaInvalid'])
  })
  it('says where the gap is', () => {
    const d = draftFrom(saved)
    d.letters[1].to = '78'
    expect(validateDraft(d)[0].values).toMatchObject({ from: '78.01', to: '79.99', a: 'C', b: 'A' })
  })
})

describe('draftToPayload', () => {
  it('sends drop-lowest as dropLowestScores, passing from the pass mark, and keeps NG', () => {
    const p = draftToPayload(draftFrom(saved), saved.letterGrades.filter((l) => l.isTerminalFail))
    expect(p.dropLowestScores).toEqual([{ categoryId: 'hw', count: 2 }])
    expect(p.categoryWeights.every((c) => !('dropLowest' in c))).toBe(true)
    expect(p.letterGrades.map((l) => [l.letter, l.isPassing])).toEqual([['A', true], ['C', true], ['E', false], ['NG', false]])
  })
  it('adds an NG letter when turned on for a policy without one', () => {
    const d = draftFrom({ ...saved, letterGrades: saved.letterGrades.filter((l) => !l.isTerminalFail) })
    expect(d.ng).toBe(false)
    d.ng = true
    expect(draftToPayload(d, []).letterGrades.at(-1)).toEqual({ letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isPassing: false, isTerminalFail: true })
    d.ng = false
    expect(draftToPayload(d, []).letterGrades.map((l) => l.letter)).toEqual(['A', 'C', 'E'])
  })
  it('sends the scheme, and Division bands highest first only for a Division policy', () => {
    const d = draftFrom({ ...saved, schemeType: 'division', divisions: [{ label: 'Second', minPercentage: 45 }, { label: 'First', minPercentage: 60 }] })
    expect(d.divisions.map((b) => b.label)).toEqual(['First', 'Second'])
    d.divisions.push({ key: 'x', label: ' Distinction ', min: '80' })
    const p = draftToPayload(d, [])
    expect(p.schemeType).toBe('division')
    expect(p.divisions).toEqual([{ label: 'Distinction', minPercentage: 80 }, { label: 'First', minPercentage: 60 }, { label: 'Second', minPercentage: 45 }])
    d.scheme = 'letter_gpa'
    expect(draftToPayload(d, [])).not.toHaveProperty('divisions')
    expect(draftToPayload(d, []).schemeType).toBe('letter_gpa')
  })
  it('gives new categories a stable id from their name', () => {
    const d = draftFrom(saved)
    d.categories.push({ key: 'x', categoryId: '', name: 'Class Tests', weight: '0', usually: 'summative', dropLowest: '0' })
    expect(draftToPayload(d, []).categoryWeights.at(-1)).toEqual({ categoryId: 'class_tests', categoryName: 'Class Tests', weight: 0, defaultAssessmentCategory: 'summative' })
  })
})

describe('letterChanges', () => {
  it('lists the score ranges that change letter', () => {
    const d = draftFrom(saved)
    d.letters[0].from = '75'
    d.letters[1].to = '74.99'
    expect(letterChanges(saved, draftAsPolicy(d))).toEqual([{ from: 75, to: 79.99, before: 'C', after: 'A' }])
  })
  it('is empty when nothing changes', () => {
    expect(letterChanges(saved, draftAsPolicy(draftFrom(saved)))).toEqual([])
  })
})
