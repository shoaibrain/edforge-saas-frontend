/** Discount rules (#630): grouping by year, priority between rules, the draft and the requests. */
import { describe, it, expect } from 'vitest'
import { draftOf, emptyDraft, neverUsed, overlapsOf, serverValidation, shapeOf, toCreate, toUpdate, validate, yearGroups } from '../discount-rule-model'
import { YEARS, rule } from './discount-rule-fixture'

describe('yearGroups', () => {
  it('puts the current year first, then the latest, then a year the school no longer lists; the winning priority leads', () => {
    const groups = yearGroups(
      [
        rule({ id: 'a', academicYearId: 'y-old' }),
        rule({ id: 'b', academicYearId: 'gone' }),
        rule({ id: 'c', academicYearId: 'y-now', priority: 1, name: 'B' }),
        rule({ id: 'd', academicYearId: 'y-now', priority: 5, name: 'Z' }),
        rule({ id: 'e', academicYearId: 'y-test' }),
      ],
      YEARS,
    )
    expect(groups.map((g) => g.yearId)).toEqual(['y-now', 'y-test', 'y-old', 'gone'])
    expect(groups[0]!.rules.map((r) => r.id)).toEqual(['d', 'c'])
    expect(groups[3]!.year).toBeUndefined()
  })
})

describe('overlapsOf', () => {
  const two = rule({ id: 'two', name: 'Two or more', priority: 1, applicableFeeTypes: ['tuition', 'exam'] })

  it('a higher priority wins where both fit', () => {
    const [o] = overlapsOf(shapeOf(rule({ id: 'me', priority: 5 })), [two])
    expect(o).toMatchObject({ outcome: 'used', feeTypes: ['tuition'] })
  })

  it('a rule for bigger families loses to a higher one that fits them too: never used', () => {
    const me = shapeOf(rule({ id: 'me', priority: 0, condition: { type: 'sibling', minSiblings: 3 } }))
    expect(overlapsOf(me, [two])[0]!.outcome).toBe('never')
    expect(neverUsed(me, [two])).toBe(true)
  })

  it('a higher rule for bigger families wins only from its size', () => {
    const three = rule({ id: 'three', priority: 9, condition: { type: 'sibling', minSiblings: 3 } })
    const [o] = overlapsOf(shapeOf(rule({ id: 'me', priority: 0 })), [three])
    expect(o).toMatchObject({ outcome: 'sometimes', from: 3 })
    expect(neverUsed(shapeOf(rule({ id: 'me' })), [three])).toBe(false)
  })

  it('the same priority is a tie', () => {
    expect(overlapsOf(shapeOf(rule({ id: 'me', priority: 1 })), [two])[0]!.outcome).toBe('tie')
  })

  it('ignores itself, other years, other fees and kinds invoices never apply', () => {
    const others = [
      rule({ id: 'me', priority: 9 }),
      rule({ id: 'x', academicYearId: 'y-old' }),
      rule({ id: 'y', applicableFeeTypes: ['transport'] }),
      rule({ id: 'z', condition: { type: 'staff_child', studentIds: ['s1'] } }),
    ]
    expect(overlapsOf(shapeOf(rule({ id: 'me' })), others)).toEqual([])
    expect(overlapsOf(shapeOf(rule({ id: 'z', condition: { type: 'staff_child', studentIds: ['s1'] } })), [two])).toEqual([])
  })
})

describe('the draft', () => {
  const filled = { ...emptyDraft('y-test'), name: '  Sibling discount ', valueText: '10', feeTypes: ['tuition' as const, 'exam' as const] }

  it('says what the server would refuse', () => {
    expect(validate(emptyDraft(''))).toEqual(['name', 'value', 'feeTypes', 'year'])
    expect(validate({ ...filled, valueText: '100.5' })).toEqual(['value'])
    expect(validate({ ...filled, capText: '0' })).toEqual(['cap'])
    expect(validate({ ...filled, priorityText: '1000' })).toEqual(['priority'])
    expect(validate({ ...filled, type: 'fixed', valueText: '500' })).toEqual([])
  })

  it('creates a sibling rule, the cap only on a percentage', () => {
    expect(toCreate({ ...filled, capText: '2000', minSiblings: 3, priorityText: '4' })).toEqual({
      name: 'Sibling discount',
      academicYearId: 'y-test',
      type: 'percentage',
      value: 10,
      applicableFeeTypes: ['tuition', 'exam'],
      condition: { type: 'sibling', minSiblings: 3 },
      priority: 4,
      maxDiscountAmount: 2000,
    })
    expect(toCreate({ ...filled, type: 'fixed', valueText: '500', capText: '2000' })).not.toHaveProperty('maxDiscountAmount')
  })

  it('updates only what changed, type and value together, a cleared cap as null', () => {
    const saved = rule({ maxDiscountAmount: 2000, description: 'Old' })
    expect(toUpdate(draftOf(saved), saved)).toEqual({})
    expect(toUpdate({ ...draftOf(saved), type: 'fixed', valueText: '10' }, saved)).toEqual({ type: 'fixed', value: 10, maxDiscountAmount: null })
    expect(toUpdate({ ...draftOf(saved), priorityText: '3', minSiblings: 3, feeTypes: ['exam'], description: '' }, saved)).toEqual({
      description: '',
      priority: 3,
      condition: { type: 'sibling', minSiblings: 3 },
      applicableFeeTypes: ['exam'],
    })
  })

  it('turns a kind invoices never apply into a sibling rule when saved', () => {
    const legacy = rule({ condition: { type: 'early_payment', daysBefore: 5 } })
    expect(toUpdate(draftOf(legacy), legacy)).toEqual({ condition: { type: 'sibling', minSiblings: 2 } })
  })
})

describe('serverValidation', () => {
  it('maps refused paths to fields and keeps the rest as the server wrote them', () => {
    const err = {
      response: {
        status: 400,
        data: {
          statusCode: 400,
          errorCode: 'BAD_REQUEST',
          message: 'Validation failed',
          errors: [
            { path: ['value'], message: 'Percentage discount value cannot exceed 100', code: 'custom' },
            { path: ['condition', 'minSiblings'], message: 'Number must be greater than or equal to 2', code: 'too_small' },
          ],
        },
      },
    }
    expect(serverValidation(err)).toEqual({ fields: ['value'], other: ['Number must be greater than or equal to 2'] })
  })
})
