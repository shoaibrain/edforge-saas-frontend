import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { draftOf, duplicateOf, emptyDraft, nextBillingDay, previewOf, toCreate, toUpdate, validate } from '../fee-form-model'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: 'Tuition · Primary', academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 2800, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: ['1', '2'], isActive: true, effectiveFrom: '2026-10-18', createdAt: '', updatedAt: '', ...over,
})

describe('nextBillingDay', () => {
  it('is the first day of the next school month', () => {
    expect(nextBillingDay('2026-11-22', 'bs')).toBe('2026-12-16')
    expect(nextBillingDay('2026-11-22', 'ad')).toBe('2026-12-01')
  })
})

describe('validate', () => {
  it('refuses what the server refuses', () => {
    const d = { ...emptyDraft({ academicYearId: 'y', today: '2026-11-22', kind: 'bs' }), effectiveTo: '2026-12-01' }
    expect(validate(d)).toEqual({ name: 'nameRequired', amount: 'amountRequired', grades: 'gradesRequired', effectiveTo: 'toAfterFrom' })
    expect(validate({ ...d, name: 'Lab', amountText: '10.555', allGrades: true, effectiveTo: '' })).toEqual({ amount: 'amountDecimals' })
    expect(validate({ ...d, name: 'Lab', amountText: '250', grades: ['3'], effectiveTo: '' })).toEqual({})
  })
})

describe('duplicateOf', () => {
  it('finds an active fee that bills exactly the same thing, not the one being edited', () => {
    const existing = fee('pri')
    const d = { ...draftOf(existing), name: ' tuition · primary ' }
    expect(duplicateOf(d, [existing])?.id).toBe('pri')
    expect(duplicateOf(d, [existing], 'pri')).toBeUndefined()
    expect(duplicateOf({ ...d, amountText: '3000' }, [existing])).toBeUndefined()
    expect(duplicateOf(d, [{ ...existing, isActive: false }])).toBeUndefined()
  })
})

describe('previewOf', () => {
  it('per bill with tax, a year, and the bills left from the start month', () => {
    const d = { ...draftOf(fee('pri')), taxType: 'VAT' as const }
    expect(previewOf(d, 8)).toEqual({ perBill: 3164, perYear: 37968, billsLeft: 4, restOfYear: 12656 })
    expect(previewOf({ ...d, taxType: 'none', frequency: 'quarterly' }, 8)).toMatchObject({ billsLeft: 1 })
    expect(previewOf({ ...d, taxType: 'none', frequency: 'annual' }, 8)).toMatchObject({ billsLeft: 1, perYear: 2800 })
  })
})

describe('toCreate and toUpdate', () => {
  it('builds the create request with the tax rate and who it is for', () => {
    const d = { ...emptyDraft({ academicYearId: 'y', today: '2026-11-22', kind: 'bs' }), name: 'Admission Fee', feeType: 'admission' as const, amountText: '20,000', frequency: 'one_time' as const, allGrades: true, newOnly: true, taxType: 'VAT' as const }
    expect(toCreate(d, '2083', 'NPR')).toMatchObject({ name: 'Admission Fee', amount: 20000, taxType: 'VAT', taxRate: 13, gradeLevels: [], enrollmentTypes: ['new_admission'], academicYear: '2083', currency: 'NPR', effectiveFrom: '2026-12-16' })
  })

  it('leaves the currency out when the school has not set one, so the server writes its own', () => {
    const d = { ...emptyDraft({ academicYearId: 'y', today: '2026-11-22', kind: 'bs' }), name: 'Tuition', amountText: '1000', allGrades: true }
    expect(toCreate(d, '2083', undefined)).not.toHaveProperty('currency')
  })

  it('sends only what changed, and never the price', () => {
    const f = fee('pri', { autoApplyOnEnrollment: false })
    const d = { ...draftOf(f), name: 'Tuition · Primary (1–3)', grades: ['1', '2', '3'], amountText: '9999', autoApply: true }
    expect(toUpdate(d, f)).toEqual({ name: 'Tuition · Primary (1–3)', gradeLevels: ['1', '2', '3'], autoApplyOnEnrollment: true })
    expect(toUpdate(draftOf(f), f)).toEqual({})
  })
})

describe('opt-in fees (#701)', () => {
  const base = { ...emptyDraft({ academicYearId: 'y', today: '2026-11-22', kind: 'bs' }), name: 'Bus · Route A', amountText: '1500', feeType: 'transport' as const }

  it('needs no grade: any student can be assigned', () => {
    expect(validate({ ...base, optIn: true })).toEqual({})
    expect(validate({ ...base, optIn: false })).toEqual({ grades: 'gradesRequired' })
  })

  it('creates with the assignment mode', () => {
    expect(toCreate({ ...base, optIn: true }, '2083', 'NPR')).toMatchObject({ assignmentMode: 'opt_in', gradeLevels: [] })
    expect(toCreate({ ...base, grades: ['1'] }, '2083', 'NPR')).toMatchObject({ assignmentMode: 'grade', gradeLevels: ['1'] })
  })

  it('reads the mode back and sends it only when it changed', () => {
    const bus = fee('bus', { feeType: 'transport', assignmentMode: 'opt_in', gradeLevels: [] })
    expect(draftOf(bus).optIn).toBe(true)
    expect(draftOf(fee('pri')).optIn).toBe(false)
    expect(toUpdate(draftOf(bus), bus)).toEqual({})
    expect(toUpdate({ ...draftOf(bus), optIn: false }, bus)).toEqual({ assignmentMode: 'grade' })
  })
})
