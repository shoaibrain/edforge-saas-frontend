import { describe, expect, it } from 'vitest'
import {
  MAX_NAMED_STUDENTS,
  MAX_NAME_LENGTH,
  errorKey,
  draftOf,
  draftShape,
  emptyDraft,
  kindOf,
  neverUsed,
  overlapsOf,
  shapeOf,
  studentsOf,
  toCreate,
  toUpdate,
  validate,
} from '../discount-rule-model'
import type { DiscountRule } from '@edforge/types'
import { rule } from './discount-rule-fixture'

const base = () => ({ ...emptyDraft('year-1'), name: 'Scholarship 10%', valueText: '10', feeTypes: ['tuition' as const] })

describe('discount rule kinds', () => {
  it('builds a sibling condition', () => {
    const dto = toCreate({ ...base(), kind: 'sibling', minSiblings: 3 })
    expect(dto.condition).toEqual({ type: 'sibling', minSiblings: 3 })
  })

  it('builds a scholarship condition with and without a label', () => {
    const withLabel = toCreate({ ...base(), kind: 'scholarship', studentIds: ['s1', 's2'], scholarshipLabel: '  Merit  ' })
    expect(withLabel.condition).toEqual({ type: 'scholarship', studentIds: ['s1', 's2'], scholarshipId: 'Merit' })
    const withoutLabel = toCreate({ ...base(), kind: 'scholarship', studentIds: ['s1'], scholarshipLabel: '   ' })
    expect(withoutLabel.condition).toEqual({ type: 'scholarship', studentIds: ['s1'] })
  })

  it('builds a staff_child condition', () => {
    const dto = toCreate({ ...base(), kind: 'staff_child', studentIds: ['s1', 's2', 's3'], scholarshipLabel: 'ignored' })
    expect(dto.condition).toEqual({ type: 'staff_child', studentIds: ['s1', 's2', 's3'] })
  })

  it('refuses a named rule with no students', () => {
    expect(validate({ ...base(), kind: 'scholarship', studentIds: [] })).toContain('students')
    expect(validate({ ...base(), kind: 'staff_child', studentIds: [] })).toContain('students')
    expect(validate({ ...base(), kind: 'sibling', studentIds: [] })).not.toContain('students')
  })

  it('refuses more than 500 students', () => {
    const ids = Array.from({ length: MAX_NAMED_STUDENTS + 1 }, (_, i) => `s${i}`)
    expect(validate({ ...base(), kind: 'staff_child', studentIds: ids })).toContain('students')
    expect(validate({ ...base(), kind: 'staff_child', studentIds: ids.slice(0, MAX_NAMED_STUDENTS) })).not.toContain('students')
  })

  it('sends condition on update only when the students change', () => {
    const existing = rule({
      id: 'r1',
      name: 'Scholarship 10%',
      type: 'percentage',
      value: 10,
      applicableFeeTypes: ['tuition'],
      priority: 0,
      academicYearId: 'year-1',
      condition: { type: 'scholarship', studentIds: ['s1', 's2'], scholarshipId: 'Merit' },
    })
    const unchanged = toUpdate({ ...base(), kind: 'scholarship', studentIds: ['s2', 's1'], scholarshipLabel: 'Merit' }, existing)
    expect(unchanged.condition).toBeUndefined()
    const changed = toUpdate({ ...base(), kind: 'scholarship', studentIds: ['s1', 's3'], scholarshipLabel: 'Merit' }, existing)
    expect(changed.condition).toEqual({ type: 'scholarship', studentIds: ['s1', 's3'], scholarshipId: 'Merit' })
  })

  it('reports no overlaps or never-used for named rules', () => {
    const named = shapeOf(
      rule({
        id: 'r1',
        condition: { type: 'staff_child', studentIds: ['s1'] },
        applicableFeeTypes: ['tuition'],
        priority: 1,
        academicYearId: 'year-1',
      }),
    )
    const all = [rule({ id: 'r1', condition: { type: 'staff_child', studentIds: ['s1'] } }), rule({ id: 'r2' })]
    expect(overlapsOf(named, all)).toEqual([])
    expect(neverUsed(named, all)).toBe(false)
  })

  it('round trips draftOf', () => {
    const scholarship = rule({
      id: 'r1',
      condition: { type: 'scholarship', studentIds: ['s1', 's2'], scholarshipId: 'Merit' },
      academicYearId: 'year-1',
    })
    const draft = draftOf(scholarship)
    expect(draft.kind).toBe('scholarship')
    expect(draft.studentIds).toEqual(['s1', 's2'])
    expect(draft.scholarshipLabel).toBe('Merit')
    expect(kindOf(scholarship)).toBe('scholarship')
    expect(studentsOf(scholarship)).toEqual(['s1', 's2'])
    expect(draftShape({ ...draft, kind: 'championship' as never }).minSiblings).toBeNull()
    expect(draftShape({ ...draft, kind: 'staff_child' }).minSiblings).toBeNull()
    const sibling = rule({ id: 'r2', condition: { type: 'sibling', minSiblings: 4 }, academicYearId: 'year-1' })
    expect(draftOf(sibling).kind).toBe('sibling')
    expect(draftOf(sibling).minSiblings).toBe(4)
    expect(draftOf(sibling).studentIds).toEqual([])
    expect(studentsOf(sibling)).toEqual([])
  })
})

describe('a long name (#1193)', () => {
  it('is refused with its own message instead of being cut', () => {
    const long = { ...base(), kind: 'sibling' as const, name: 'x'.repeat(MAX_NAME_LENGTH + 110) }
    expect(validate(long)).toContain('name')
    expect(errorKey('name', long.type, long)).toBe('nameLong')
    expect(validate({ ...long, name: 'x'.repeat(MAX_NAME_LENGTH) })).not.toContain('name')
    expect(errorKey('name', 'percentage', { name: '' })).toBe('name')
  })
})

describe('a stored named rule with no students', () => {
  it.each(['scholarship', 'staff_child'] as const)('reads a %s rule as naming nobody', (type) => {
    const stored = rule({ condition: { type } as DiscountRule['condition'] })
    expect(studentsOf(stored)).toEqual([])
    expect(draftOf(stored).studentIds).toEqual([])
  })
})
