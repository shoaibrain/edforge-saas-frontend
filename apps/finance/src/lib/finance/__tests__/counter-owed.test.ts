import { describe, expect, it } from 'vitest'
import { counterOwed } from '../counter-owed'

describe('counterOwed (S1-11)', () => {
  it('counts a fee billed twice once', () => {
    expect(
      counterOwed([
        { owed: 1000, duplicate: false },
        { owed: 500, duplicate: false },
        { owed: 500, duplicate: true },
      ]),
    ).toBe(1500)
  })

  it('is 0 with nothing owed, and for duplicates alone', () => {
    expect(counterOwed([])).toBe(0)
    expect(counterOwed([{ owed: 300, duplicate: true }])).toBe(0)
  })
})
