import { canProposeMoney, isMoneyApprover, MONEY_REQUESTS, type MoneyRequest } from '@edforge/abac'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { describe, expect, it } from 'vitest'
import { decides, financePersonasAt, moneyRightAt, type MoneyAction } from '../rights'

type Who = Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'>

const user = (o: Partial<Who> = {}): Who => ({ globalRole: 'User', assignments: {}, schoolRoles: {}, ...o }) as Who
const ROLES: SchoolRole[] = ['Principal', 'VicePrincipal', 'Accountant', 'Teacher', 'Nurse', 'Counselor', 'Staff', 'Parent', 'Student']

const ACTION: Record<MoneyRequest, MoneyAction> = {
  'credit-note': 'credit-note',
  refund: 'refund',
  'invoice-void': 'void-invoice',
  'payment-void-after-close': 'void-payment-after-close',
  'payment-plan': 'payment-plan',
}

/** Every single role, every pair at one school, each with and without TenantAdmin. */
function people(): Who[] {
  const out: Who[] = []
  for (const admin of [false, true]) {
    const g = admin ? 'TenantAdmin' : 'User'
    out.push(user({ globalRole: g as Who['globalRole'] }))
    for (const a of ROLES) {
      out.push(user({ globalRole: g as Who['globalRole'], assignments: { s1: a } }))
      for (const b of ROLES) if (a !== b) out.push(user({ globalRole: g as Who['globalRole'], assignments: { s1: a }, schoolRoles: { s1: [b] } }))
    }
  }
  return out
}

describe('Finance and @edforge/abac hold one money rule', () => {
  it('asking and approving agree with canProposeMoney and isMoneyApprover for every role mix', () => {
    expect(Object.keys(ACTION).sort()).toEqual([...MONEY_REQUESTS].sort())
    for (const who of people()) {
      for (const req of MONEY_REQUESTS) {
        const right = moneyRightAt(who, 's1', ACTION[req])
        expect({ who, req, asks: right === 'ask' }).toEqual({ who, req, asks: canProposeMoney(who, 's1', req) })
        expect({ who, req, decides: decides(right) }).toEqual({ who, req, decides: isMoneyApprover(who, 's1') })
      }
    }
  })

  it("the principal of another school is not this school's principal", () => {
    const elsewhere = user({ assignments: { s2: 'Principal' } })
    expect(financePersonasAt(elsewhere, 's1')).toEqual([])
    expect(moneyRightAt(elsewhere, 's1', 'refund')).toBe('none')
    expect(moneyRightAt(elsewhere, 's2', 'refund')).toBe('approve-or-do')
  })

  it('no user or no school is nobody', () => {
    expect(moneyRightAt(null, 's1', 'take-payment')).toBe('none')
    expect(moneyRightAt(user({ assignments: { s1: 'Accountant' } }), null, 'take-payment')).toBe('none')
  })
})
