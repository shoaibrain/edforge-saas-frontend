import { describe, expect, it } from 'vitest'
import { gradeName } from '../labels'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key)

describe('gradeName', () => {
  it('says the grade is not known when a record has none', () => {
    for (const code of [undefined, null, '', '  ']) expect(gradeName(code, t)).toBe('school.grade.unknown')
  })

  it('names a grade it has', () => {
    expect(gradeName('08', t)).toBe('school.grade.one:{"grade":"8"}')
    expect(gradeName('custom', t)).toBe('custom')
  })
})
