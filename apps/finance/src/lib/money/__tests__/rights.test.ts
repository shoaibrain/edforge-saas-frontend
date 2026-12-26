import { describe, expect, it } from 'vitest'
import {
  APPROVALS_LIVE,
  canStart,
  decides,
  extraMoneyChoices,
  moneyRight,
  offeredNow,
  seesBilledTwice,
  type FinancePersona,
  type MoneyAction,
  type MoneyRight,
} from '../rights'

const STAFF: FinancePersona[] = ['admin', 'accountant', 'principal', 'vice-principal']

/** modules/finance.md section 1, with rulings R-9, 20:30 and 20:56: [admin, accountant, principal, vice principal]. */
const EXPECTED: Record<MoneyAction, [MoneyRight, MoneyRight, MoneyRight, MoneyRight]> = {
  'take-payment': ['do', 'do', 'do', 'none'],
  'take-payment-from-family-record': ['do', 'do', 'none', 'none'],
  'void-payment-same-day': ['do', 'do', 'do', 'none'],
  'void-payment-after-close': ['approve', 'ask', 'approve', 'none'],
  refund: ['approve-or-do', 'ask', 'approve-or-do', 'none'],
  'credit-note': ['approve-or-do', 'ask', 'approve-or-do', 'none'],
  'void-invoice': ['approve', 'ask', 'approve', 'none'],
  'fix-billed-twice': ['approve', 'ask', 'approve', 'none'],
  'payment-plan': ['approve-or-do', 'ask', 'approve-or-do', 'none'],
  'bill-students': ['do', 'do', 'do', 'none'],
  'remind-from-accounts': ['do', 'do', 'do', 'none'],
  'remind-from-family-record': ['do', 'do', 'do', 'none'],
  'mark-check': ['do', 'do', 'do', 'none'],
  'fee-setup': ['do', 'do', 'do', 'none'],
  'pay-online': ['none', 'none', 'none', 'none'],
}

describe('moneyRight', () => {
  for (const [action, rights] of Object.entries(EXPECTED) as [MoneyAction, MoneyRight[]][]) {
    it(`${action} follows the money rule for each staff role`, () => {
      expect(STAFF.map((p) => moneyRight([p], action))).toEqual(rights)
    })
  }

  it('only the principal and the admin approve anything', () => {
    for (const action of Object.keys(EXPECTED) as MoneyAction[]) {
      for (const p of ['accountant', 'vice-principal', 'parent'] as FinancePersona[]) {
        expect(decides(moneyRight([p], action))).toBe(false)
      }
    }
  })

  it('the vice principal acts on no money, reminders included (RULINGS-build 4 and d)', () => {
    const acts = (Object.keys(EXPECTED) as MoneyAction[]).filter((a) => moneyRight(['vice-principal'], a) !== 'none')
    expect(acts).toEqual([])
  })

  it('a parent only pays online', () => {
    const acts = (Object.keys(EXPECTED) as MoneyAction[]).filter((a) => moneyRight(['parent'], a) !== 'none')
    expect(acts).toEqual(['pay-online'])
  })

  it('a principal who is also the accountant approves and is never offered a request', () => {
    expect(moneyRight(['accountant', 'principal'], 'refund')).toBe('approve-or-do')
    expect(moneyRight(['principal', 'admin'], 'void-invoice')).toBe('approve')
  })

  it('a vice principal who is also the accountant asks, as the accountant does', () => {
    expect(moneyRight(['vice-principal', 'accountant'], 'credit-note')).toBe('ask')
  })

  it('no role means no right', () => {
    expect(moneyRight([], 'take-payment')).toBe('none')
  })
})

describe('canStart and decides', () => {
  it('approve alone does not start an action', () => {
    expect(canStart('approve')).toBe(false)
    expect(canStart('approve-or-do')).toBe(true)
    expect(canStart('ask')).toBe(true)
    expect(canStart('none')).toBe(false)
  })
})

describe('offeredNow', () => {
  it('asks and approvals stay off until the server holds the rule (edforge #2357)', () => {
    expect(APPROVALS_LIVE).toBe(false)
    expect(offeredNow('do')).toBe(true)
    expect(offeredNow('ask')).toBe(false)
    expect(offeredNow('approve')).toBe(false)
    expect(offeredNow('approve-or-do')).toBe(false)
    expect(offeredNow('none', true)).toBe(false)
    expect(offeredNow('ask', true)).toBe(true)
  })
})

describe('seesBilledTwice', () => {
  it('the vice principal never sees Billed twice (R-5)', () => {
    expect(seesBilledTwice(['vice-principal'])).toBe(false)
    expect(seesBilledTwice(['accountant'])).toBe(true)
    expect(seesBilledTwice(['admin'])).toBe(true)
    expect(seesBilledTwice(['principal'])).toBe(true)
  })
})

describe('extraMoneyChoices', () => {
  it('cash over the bills: credit or change, for every staff role', () => {
    for (const p of ['admin', 'accountant', 'principal'] as const) expect(extraMoneyChoices([p], true)).toEqual(['credit', 'change'])
  })

  it('non-cash over the bills: the principal and admin refund, the accountant asks', () => {
    expect(extraMoneyChoices(['principal'], false, true)).toEqual(['credit', 'refund'])
    expect(extraMoneyChoices(['accountant'], false, true)).toEqual(['credit', 'ask-refund'])
    expect(extraMoneyChoices(['admin'], false, true)).toEqual(['credit', 'refund'])
  })

  it('until the server holds requests, the accountant keeps it as credit and the principal and admin can still refund', () => {
    expect(extraMoneyChoices(['accountant'], false)).toEqual(['credit'])
    expect(extraMoneyChoices(['admin'], false)).toEqual(['credit', 'refund'])
    expect(extraMoneyChoices(['principal'], false)).toEqual(['credit', 'refund'])
  })

  it('only someone who takes payments gets a choice', () => {
    for (const cash of [true, false]) {
      expect(extraMoneyChoices([], cash)).toEqual([])
      expect(extraMoneyChoices(['parent'], cash)).toEqual([])
      expect(extraMoneyChoices(['vice-principal'], cash)).toEqual([])
    }
  })
})
