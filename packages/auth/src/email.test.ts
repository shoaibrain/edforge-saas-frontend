import { describe, expect, it } from 'vitest'
import { isValidEmail, normalizeEmail } from './email'

describe('normalizeEmail', () => {
  it('trims surrounding whitespace', () => {
    expect(normalizeEmail('  asha@school.example \n')).toBe('asha@school.example')
  })

  it('strips zero-width characters picked up when pasting', () => {
    expect(normalizeEmail('asha\u200B@school.example\uFEFF')).toBe('asha@school.example')
  })

  it('keeps the original letter case', () => {
    expect(normalizeEmail('Asha.Sharma@School.example')).toBe('Asha.Sharma@School.example')
  })
})

describe('isValidEmail', () => {
  it.each([
    'asha@school.example',
    'asha.sharma@school.example.np',
    'teacher+grade5@academy.example.org',
    "o'brien@example.ie",
    'ADMIN@SCHOOL.EXAMPLE',
    'a@b.test',
    'parent_01@mail.example.com',
    'asha@example.xn--p1ai',
    '  asha@school.example  ',
  ])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['no @', 'asha.school.example'],
    ['two @', 'asha@@school.example'],
    ['@ in domain', 'asha@school@example.np'],
    ['no local part', '@school.example'],
    ['no domain', 'asha@'],
    ['domain without a dot', 'asha@school'],
    ['single-letter TLD', 'asha@school.e'],
    ['numeric TLD', 'asha@school.123'],
    ['trailing dot in domain', 'asha@school.example.'],
    ['leading dot in domain', 'asha@.school.example'],
    ['empty domain label', 'asha@school..example'],
    ['label starting with a hyphen', 'asha@-school.example'],
    ['label ending with a hyphen', 'asha@school-.example'],
    ['leading dot in local part', '.asha@school.example'],
    ['trailing dot in local part', 'asha.@school.example'],
    ['consecutive dots in local part', 'asha..sharma@school.example'],
    ['space inside', 'asha sharma@school.example'],
    ['comma typo', 'asha@school,edu'],
    ['quoted local part', '"asha"@school.example'],
    ['IP literal', 'asha@[192.168.0.1]'],
    ['local part over 64 characters', `${'a'.repeat(65)}@school.example`],
    ['domain label over 63 characters', `asha@${'a'.repeat(64)}.edu`],
    ['address over 254 characters', `asha@${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.edu`],
  ])('rejects %s', (_label, email) => {
    expect(isValidEmail(email)).toBe(false)
  })
})
