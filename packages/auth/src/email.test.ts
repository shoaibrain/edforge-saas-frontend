import { describe, expect, it } from 'vitest'
import { isValidEmail, normalizeEmail } from './email'

describe('normalizeEmail', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeEmail('  asha@school.edu \n')).toBe('asha@school.edu')
  })

  it('strips zero-width characters picked up when pasting', () => {
    expect(normalizeEmail('asha\u200B@school.edu\uFEFF')).toBe('asha@school.edu')
  })

  it('keeps the original letter case', () => {
    expect(normalizeEmail('Asha.Sharma@School.edu')).toBe('Asha.Sharma@School.edu')
  })
})

describe('isValidEmail', () => {
  it.each([
    'asha@school.edu',
    'asha.sharma@school.edu.np',
    'teacher+grade5@kathmandu-academy.org',
    "o'brien@school.ie",
    'ADMIN@SCHOOL.EDU',
    'a@b.co',
    'parent_01@mail.example.com',
    'asha@school.xn--p1ai',
    '  asha@school.edu  ',
  ])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['no @', 'asha.school.edu'],
    ['two @', 'asha@@school.edu'],
    ['@ in domain', 'asha@school@edu.np'],
    ['no local part', '@school.edu'],
    ['no domain', 'asha@'],
    ['domain without a dot', 'asha@school'],
    ['single-letter TLD', 'asha@school.e'],
    ['numeric TLD', 'asha@school.123'],
    ['trailing dot in domain', 'asha@school.edu.'],
    ['leading dot in domain', 'asha@.school.edu'],
    ['empty domain label', 'asha@school..edu'],
    ['label starting with a hyphen', 'asha@-school.edu'],
    ['label ending with a hyphen', 'asha@school-.edu'],
    ['leading dot in local part', '.asha@school.edu'],
    ['trailing dot in local part', 'asha.@school.edu'],
    ['consecutive dots in local part', 'asha..sharma@school.edu'],
    ['space inside', 'asha sharma@school.edu'],
    ['comma typo', 'asha@school,edu'],
    ['quoted local part', '"asha"@school.edu'],
    ['IP literal', 'asha@[192.168.0.1]'],
    ['local part over 64 characters', `${'a'.repeat(65)}@school.edu`],
    ['domain label over 63 characters', `asha@${'a'.repeat(64)}.edu`],
    ['address over 254 characters', `asha@${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.edu`],
  ])('rejects %s', (_label, email) => {
    expect(isValidEmail(email)).toBe(false)
  })
})
