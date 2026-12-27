import { describe, expect, it } from 'vitest'
import { accountsLens, defaultRemindSet, heldBackFromReminder, recheckRemind, rowsFor, type AccountRow } from '../accounts'

const TODAY = '2027-02-10' // Wednesday

const row = (id: string, o: Partial<AccountRow> = {}): AccountRow => ({
  id,
  owed: 1000,
  daysLate: 0,
  plan: 'none',
  promisedOn: null,
  remindedOn: null,
  ...o,
})

describe('accountsLens', () => {
  it('the accountant opens on 30+ days late with the parent and phone, and can print statements', () => {
    expect(accountsLens(['accountant'])).toEqual({
      presets: ['all', 'late-30', 'promised-this-week', 'on-plan', 'credit'],
      opensOn: 'late-30',
      columns: 'parent-phone',
      billedTwice: true,
      printStatements: true,
    })
  })

  it('the principal, admin and vice principal open on 60+ days late with the plan column', () => {
    for (const p of ['principal', 'admin', 'vice-principal'] as const) {
      const lens = accountsLens([p])
      expect(lens.opensOn).toBe('late-60')
      expect(lens.columns).toBe('plan')
      expect(lens.printStatements).toBe(false)
    }
  })

  it('the vice principal never sees Billed twice (R-5)', () => {
    expect(accountsLens(['vice-principal']).billedTwice).toBe(false)
    expect(accountsLens(['admin']).billedTwice).toBe(true)
    expect(accountsLens(['principal']).billedTwice).toBe(true)
  })

  it('Plan waits for you is the principal’s and the admin’s, and only once approvals are live (edforge #2357)', () => {
    expect(accountsLens(['principal']).presets).toEqual(['all', 'late-60', 'credit'])
    expect(accountsLens(['principal'], true).presets).toEqual(['all', 'late-60', 'plan-waits', 'credit'])
    expect(accountsLens(['admin'], true).presets).toEqual(['all', 'late-60', 'plan-waits', 'credit'])
    expect(accountsLens(['vice-principal'], true).presets).toEqual(['all', 'late-60', 'credit'])
  })
})

describe('rowsFor', () => {
  const rows = [
    row('a', { daysLate: 72, owed: 15300 }),
    row('b', { daysLate: 72, owed: 23850 }),
    row('c', { daysLate: 42 }),
    row('d', { daysLate: 12, promisedOn: '2027-02-12' }),
    row('e', { daysLate: 0, plan: 'up-to-date' }),
    row('f', { daysLate: 31, plan: 'waits-for-principal', promisedOn: '2027-02-15' }),
  ]

  it('most days late first, then most owed', () => {
    expect(rowsFor('all', rows, TODAY).map((r) => r.id)).toEqual(['b', 'a', 'c', 'f', 'd', 'e'])
  })

  it('30+ and 60+ days late', () => {
    expect(rowsFor('late-30', rows, TODAY).map((r) => r.id)).toEqual(['b', 'a', 'c', 'f'])
    expect(rowsFor('late-60', rows, TODAY).map((r) => r.id)).toEqual(['b', 'a'])
  })

  it('promised this week runs Monday to Sunday', () => {
    expect(rowsFor('promised-this-week', rows, TODAY).map((r) => r.id)).toEqual(['d'])
  })

  it('on a plan, and plans waiting for the principal', () => {
    expect(rowsFor('on-plan', rows, TODAY).map((r) => r.id)).toEqual(['e'])
    expect(rowsFor('plan-waits', rows, TODAY).map((r) => r.id)).toEqual(['f'])
  })
})

describe('who a reminder goes to', () => {
  it('leaves out a family reminded in the last 7 days, on an up-to-date plan, or with a promise not yet due', () => {
    expect(heldBackFromReminder(row('x', { remindedOn: '2027-02-04' }), TODAY)).toBe('reminded-this-week')
    expect(heldBackFromReminder(row('x', { remindedOn: '2027-02-03' }), TODAY)).toBeNull()
    expect(heldBackFromReminder(row('x', { plan: 'up-to-date' }), TODAY)).toBe('plan-up-to-date')
    expect(heldBackFromReminder(row('x', { plan: 'behind' }), TODAY)).toBeNull()
    expect(heldBackFromReminder(row('x', { promisedOn: '2027-02-10' }), TODAY)).toBe('promise-not-due')
    expect(heldBackFromReminder(row('x', { promisedOn: '2027-02-09' }), TODAY)).toBeNull()
  })

  it('ticking every row ticks only the families that should hear from the school', () => {
    const shown = [row('a'), row('b', { plan: 'up-to-date' }), row('c', { owed: 0 }), row('d', { promisedOn: '2027-02-12' })]
    expect(defaultRemindSet(shown, TODAY)).toEqual(['a'])
  })

  it('reads the balance again on Remind and counts the families left out', () => {
    const fresh = [row('a'), row('b', { owed: 0 })]
    expect(recheckRemind(['a', 'b', 'gone'], fresh)).toEqual({ send: ['a'], paidSince: 2 })
  })
})
