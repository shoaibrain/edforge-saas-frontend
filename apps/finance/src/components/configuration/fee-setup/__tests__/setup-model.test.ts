import { describe, expect, it } from 'vitest'
import type { DiscountRule, FeeStructure } from '@edforge/types'
import { catalogEntries } from '../../../../lib/finance'
import { classFees, discountGroups, monthlyForMost, monthlyTuition, whoPays } from '../setup-model'
import { merchantOf } from '../gateway-fields'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: id, academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 1000, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: [], isActive: true, effectiveFrom: '2026-04-14', createdAt: '2026-04-01T00:00:00Z', updatedAt: '', ...over,
})
const entries = catalogEntries(
  [
    fee('t6', { name: 'Tuition', amount: 3500, gradeLevels: ['6'] }),
    fee('t1', { name: 'Tuition', amount: 2600, gradeLevels: ['1'] }),
    fee('lab', { name: 'Computer lab', feeType: 'lab', amount: 400 }),
    fee('bus', { name: 'Transport', feeType: 'transport', amount: 800, assignmentMode: 'opt_in' }),
    fee('exam', { name: 'Exam fee', feeType: 'exam', frequency: 'quarterly', amount: 600 }),
    fee('annual', { name: 'Annual fee', feeType: 'miscellaneous', frequency: 'annual', amount: 6000 }),
    fee('adm', { name: 'Admission', feeType: 'admission', frequency: 'one_time', amount: 15000, enrollmentTypes: ['new_admission'] }),
    fee('old', { name: 'Library', feeType: 'library', isActive: false }),
    fee('smk', { name: 'New Admission Fee #pe38qm', feeType: 'admission', frequency: 'one_time' }),
  ],
  null,
)

describe('classFees', () => {
  it("lists a class's fees most often billed first, tuition leading, never a test record or a retired fee", () => {
    expect(classFees(entries, '6').map((e) => e.fee.id)).toEqual(['t6', 'lab', 'bus', 'exam', 'annual', 'adm'])
    expect(classFees(entries, '1').map((e) => e.fee.id)).toContain('t1')
    expect(classFees(entries, '1').map((e) => e.fee.id)).not.toContain('t6')
  })
  it('lists retired fees only when asked', () => {
    expect(classFees(entries, '6', true).map((e) => e.fee.id)).toEqual(['old'])
  })
})

describe('class figures', () => {
  it("monthly tuition is the class's own; most families pay every monthly fee billed to everyone", () => {
    expect(monthlyTuition(entries, '6')).toBe(3500)
    expect(monthlyTuition(entries, '9')).toBe(0)
    // Transport is opt-in, so it is not what most pay.
    expect(monthlyForMost(entries, '6')).toBe(3900)
  })
})

describe('whoPays', () => {
  it('reads assignment and enrolment kinds', () => {
    expect(whoPays({})).toBe('everyone')
    expect(whoPays({ assignmentMode: 'opt_in' })).toBe('chosen')
    expect(whoPays({ enrollmentTypes: ['new_admission'] })).toBe('new')
    expect(whoPays({ enrollmentTypes: ['transfer', 'new_admission'] })).toBe('some')
    expect(whoPays({ enrollmentTypes: ['returning'] })).toBe('returning')
    expect(whoPays({ enrollmentTypes: ['returning', 're_enrollment'] })).toBe('returning')
  })
})

describe('discountGroups', () => {
  const rule = (id: string, condition: DiscountRule['condition'], priority = 0) => ({ id, name: id, priority, condition }) as unknown as DiscountRule
  it('keeps sibling rules apart from the ones granted to named students', () => {
    const g = discountGroups([rule('scholar', { type: 'scholarship', studentIds: ['a'] }), rule('sib', { type: 'sibling', minSiblings: 2 }), rule('staff', { type: 'staff_child', studentIds: ['b'] }, 5)])
    expect(g.automatic.map((r) => r.id)).toEqual(['sib'])
    expect(g.granted.map((r) => r.id)).toEqual(['staff', 'scholar'])
  })
})

describe('merchantOf', () => {
  it("is a connected method's key that is not secret, and nothing while the server masks it", () => {
    expect(merchantOf('esewa', { credentials: { merchantCode: '9801xxxx21', secretKey: '****' } })).toBe('9801xxxx21')
    expect(merchantOf('khalti', { credentials: { publicKey: 'live_public_1', secretKey: '****' } })).toBe('live_public_1')
    expect(merchantOf('esewa', { credentials: { merchantCode: '****', secretKey: '****' } })).toBe('')
    expect(merchantOf('esewa', null)).toBe('')
  })
})
