/**
 * Sprint C Gap 3 — schemas factory archetype-awareness.
 *
 * Locks in the Step 1 Zod schema's two branches:
 *   - PABSON  → emisSchoolCode (Government school ID) required
 *   - anything else → emisSchoolCode optional
 * Whenever a value is entered it must be digits only: exactly 9 for PABSON, 8 to 10 otherwise (the server's rule).
 *
 * Without this, someone refactoring `makeBasicInfoSchema` could silently
 * flip the requirement and the wizard would either block every tenant
 * (bad UX) or accept PABSON creates that the backend then rejects (worse
 * UX — four wasted steps before the server 400).
 */
import { describe, it, expect } from 'vitest'
import { makeBasicInfoSchema, makeLocationContactSchema, provinceOfDistrict } from '../school-wizard.schemas'

const t = (key: string) => key

const baseValid = {
  name: 'Test School',
  schoolCode: 'TST',
  schoolType: 'elementary' as const,
  'gradeRange.start': 'K',
  'gradeRange.end': '5',
}

describe('makeBasicInfoSchema(archetype)', () => {
  describe('archetype=PABSON', () => {
    const schema = makeBasicInfoSchema('PABSON', t)

    it('rejects payload without emisSchoolCode', () => {
      const result = schema.safeParse({ ...baseValid })
      expect(result.success).toBe(false)
      if (!result.success) {
        const issue = result.error.issues.find((i) => i.path[0] === 'emisSchoolCode')
        expect(issue).toBeDefined()
        expect(issue!.message).toBe('wizard.validation.governmentIdRequired')
      }
    })

    it('rejects empty-string emisSchoolCode', () => {
      const result = schema.safeParse({ ...baseValid, emisSchoolCode: '' })
      expect(result.success).toBe(false)
    })

    it('accepts payload with emisSchoolCode', () => {
      const result = schema.safeParse({ ...baseValid, emisSchoolCode: '310123456' })
      expect(result.success).toBe(true)
    })

    it('rejects emisSchoolCode over 32 chars even for PABSON', () => {
      const result = schema.safeParse({
        ...baseValid,
        emisSchoolCode: 'X'.repeat(33),
      })
      expect(result.success).toBe(false)
    })
  })

  describe('archetype=GENERIC (and all non-PABSON)', () => {
    const schema = makeBasicInfoSchema('GENERIC', t)

    it('accepts payload without emisSchoolCode', () => {
      const result = schema.safeParse({ ...baseValid })
      expect(result.success).toBe(true)
    })

    it('accepts payload with emisSchoolCode', () => {
      const result = schema.safeParse({ ...baseValid, emisSchoolCode: '310123456' })
      expect(result.success).toBe(true)
    })

    it('rejects a malformed emisSchoolCode', () => {
      const result = schema.safeParse({
        ...baseValid,
        emisSchoolCode: 'X'.repeat(33),
      })
      expect(result.success).toBe(false)
    })
  })

  describe('archetype=null (fallback / pre-hydration)', () => {
    const schema = makeBasicInfoSchema(null, t)

    it('treats emisSchoolCode as optional', () => {
      // Matches the back-compat basicInfoSchema export; pre-hydration
      // render must not block "Continue" just because archetype hasn't
      // resolved yet.
      const result = schema.safeParse({ ...baseValid })
      expect(result.success).toBe(true)
    })
  })

  describe('shared invariants across archetypes', () => {
    it('still rejects reversed grade ranges', () => {
      const schema = makeBasicInfoSchema('GENERIC', t)
      const result = schema.safeParse({
        ...baseValid,
        'gradeRange.start': '12',
        'gradeRange.end': 'K',
      })
      expect(result.success).toBe(false)
    })

    it('still rejects mismatched schoolType × gradeRange', () => {
      const schema = makeBasicInfoSchema('GENERIC', t)
      const result = schema.safeParse({
        ...baseValid,
        schoolType: 'elementary' as const,
        'gradeRange.start': '9',
        'gradeRange.end': '12',
      })
      expect(result.success).toBe(false)
    })
  })
})

describe('school code', () => {
  const schema = makeBasicInfoSchema('GENERIC', t, ['RIV'])
  it('takes only A–Z and 0–9', () => {
    expect(schema.safeParse({ ...baseValid, schoolCode: 'Qशजमव' }).success).toBe(false)
    expect(schema.safeParse({ ...baseValid, schoolCode: 'SUN2' }).success).toBe(true)
  })
  it('refuses a code another school uses', () => {
    const result = schema.safeParse({ ...baseValid, schoolCode: 'RIV' })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((i) => i.message)).toContain('wizard.validation.schoolCodeTaken')
  })
})

describe('makeLocationContactSchema (Nepal)', () => {
  const schema = makeLocationContactSchema(t)
  const nepal = { 'address.country': 'NPL', 'address.street1': 'Lakeside', 'address.district': 'Kaski', 'address.province': 'Gandaki' }
  const messages = (data: Record<string, unknown>) => {
    const result = schema.safeParse(data)
    return result.success ? [] : result.error.issues.map((i) => i.message)
  }
  it('accepts a consistent address', () => {
    expect(messages({ ...nepal, 'address.wardNumber': '5', phone: '+977 9800000000' })).toEqual([])
  })
  it('refuses a district outside the province, a ward over the limit and a short phone', () => {
    expect(messages({ ...nepal, 'address.district': 'Kathmandu', 'address.province': 'Koshi' })).toContain('wizard.validation.provinceMismatch')
    expect(messages({ ...nepal, 'address.wardNumber': '99' })).toContain('wizard.validation.ward')
    expect(messages({ ...nepal, phone: '123' })).toContain('wizard.validation.phone')
  })
  it('finds the province of a district', () => {
    expect(provinceOfDistrict('Kathmandu')).toBe('Bagmati')
    expect(provinceOfDistrict('Nowhere')).toBeUndefined()
  })
})
