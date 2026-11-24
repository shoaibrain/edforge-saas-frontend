import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatDate } from '../utils'

const originalTz = process.env.TZ

describe('formatDate', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
  })

  afterEach(() => {
    process.env.TZ = originalTz
  })

  it('keeps a birthday or hire date on its day west of UTC', () => {
    expect(formatDate('1990-05-10')).toBe('May 10, 1990')
    expect(formatDate('2024-01-15T00:00:00.000Z')).toBe('Jan 15, 2024')
    expect(formatDate(undefined)).toBe('—')
  })
})
