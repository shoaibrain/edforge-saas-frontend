import { describe, it, expect, beforeAll } from 'vitest'
import { z } from 'zod'
import { initI18n, i18n } from '@edforge/i18n'
import { assignStaffToSchoolSchema, createCredentialSchema } from '@aibrains/shared-types'
import type { ResolverOptions } from 'react-hook-form'
import { friendlyIssueMessage, friendlyZodResolver, stripBlankValues } from '../form-validation'

const t = ((key: string, opts?: Record<string, unknown>) => i18n.t(key, { ns: 'people', ...opts })) as never
const OPTIONS = { fields: {}, shouldUseNativeValidation: false } as ResolverOptions<Record<string, unknown>>

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const firstIssue = (schema: z.ZodTypeAny, value: unknown) => {
  const result = schema.safeParse(value)
  if (result.success) throw new Error('expected a failure')
  return result.error.issues[0]
}

describe('friendlyIssueMessage', () => {
  it('maps the raw Zod messages seen live to plain copy', () => {
    const role = firstIssue(z.enum(['teacher', 'principal']), '')
    expect(role.message).toMatch(/^Invalid enum value/)
    expect(friendlyIssueMessage(role, t)).toBe('Pick one')
    expect(friendlyIssueMessage({ ...role, path: ['role'] }, t, { role: 'Pick a role' })).toBe('Pick a role')

    const uuid = firstIssue(z.string().uuid(), '')
    expect(uuid.message).toBe('Invalid uuid')
    expect(friendlyIssueMessage({ ...uuid, path: ['schoolId'] }, t, { schoolId: 'Pick a school' })).toBe('Pick a school')

    const date = firstIssue(assignStaffToSchoolSchema.shape.beginDate, '')
    expect(date.message).toBe('Date must be in YYYY-MM-DD format')
    expect(friendlyIssueMessage(date, t)).toBe('Pick a date')

    const short = firstIssue(z.string().min(1), '')
    expect(short.message).toBe('String must contain at least 1 character(s)')
    expect(friendlyIssueMessage(short, t)).toBe('Required')
  })

  it('reads limits and number problems plainly', () => {
    expect(friendlyIssueMessage(firstIssue(z.string().max(5), 'too long'), t)).toBe('Keep it under 5 characters')
    expect(friendlyIssueMessage(firstIssue(z.number().max(1), 2), t)).toBe('Must be at most 1')
    expect(friendlyIssueMessage(firstIssue(z.number(), Number.NaN), t)).toBe('Enter a number')
    expect(friendlyIssueMessage(firstIssue(z.number().int(), 1.5), t)).toBe('Enter a whole number')
    expect(friendlyIssueMessage(firstIssue(z.string().url(), 'nope'), t)).toBe('Enter a full link starting with https://')
  })
})

describe('stripBlankValues', () => {
  it('drops blanks, NaN and emptied objects but keeps false, 0 and real values', () => {
    expect(
      stripBlankValues({ a: '', b: '  ', c: Number.NaN, d: false, e: 0, f: 'x', g: { name: '', phone: '' }, h: { name: 'A', phone: '' }, i: ['', 'k'] }),
    ).toEqual({ d: false, e: 0, f: 'x', h: { name: 'A' }, i: ['k'] })
  })
})

describe('friendlyZodResolver', () => {
  it('passes blank optionals and returns a body without them', async () => {
    const resolver = friendlyZodResolver(assignStaffToSchoolSchema, { t })
    const result = await resolver(
      { schoolId: '7d4a1f9e-2b3c-4d5e-8f60-112233445566', role: 'teacher', departmentId: '', beginDate: '2026-04-14', endDate: '', positionTitle: '', isPrimary: false },
      undefined,
      OPTIONS,
    )
    expect(result.errors).toEqual({})
    expect(result.values).not.toHaveProperty('departmentId')
    expect(result.values).not.toHaveProperty('endDate')
    expect(result.values).not.toHaveProperty('positionTitle')
  })

  it('flags an end date before the start date on the end field', async () => {
    const resolver = friendlyZodResolver(assignStaffToSchoolSchema, { t, dateOrder: [['beginDate', 'endDate']] })
    const result = await resolver(
      { schoolId: '7d4a1f9e-2b3c-4d5e-8f60-112233445566', role: 'teacher', beginDate: '2026-04-14', endDate: '2026-04-01' },
      undefined,
      OPTIONS,
    )
    expect(result.errors).toMatchObject({ endDate: { message: 'End date is before the start date' } })
  })

  it('reads a missing required pick with the field-specific copy', async () => {
    const resolver = friendlyZodResolver(createCredentialSchema, { t, pick: { credentialTypeDescriptor: 'Pick a type' } })
    const result = await resolver({ credentialTypeDescriptor: '', name: '' }, undefined, OPTIONS)
    expect(result.errors).toMatchObject({
      credentialTypeDescriptor: { message: 'Pick a type' },
      name: { message: 'Required' },
      issuanceDate: { message: 'Pick a date' },
    })
  })
})
