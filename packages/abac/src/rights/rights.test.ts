import { describe, it, expect } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { KIND_RIGHTS, type KindId } from './kinds'
import { personasAt } from './personas'
import { canCreate, dockJob, moreActions, readsOnly } from './rights'
import { MONEY_REQUESTS, canProposeMoney, isMoneyApprover, paymentVoidNeedsApproval, seesMoneyApprovals } from './money'

const user = (over: Partial<UserIdentity>): UserIdentity =>
  ({ id: 'u', email: 'e', name: 'n', globalRole: 'StandardUser', tenantId: 't', assignments: {}, ...over }) as UserIdentity
const at = (role: UserIdentity['assignments'][string], extra?: Partial<UserIdentity>) => user({ assignments: { s1: role }, ...extra })

describe('personasAt', () => {
  it('transport crew hold no persona but driver, and only when a bus names them', () => {
    expect(personasAt(at('TransportCrew' as never), 's1')).toEqual([])
    expect(personasAt(at('TransportCrew' as never), 's1', { driver: true, warden: true })).toEqual(['driver'])
  })

  it('maps server roles to personas, leaders first', () => {
    expect(personasAt(at('VicePrincipal'), 's1')).toEqual(['vice-principal'])
    expect(personasAt(at('Teacher', { schoolRoles: { s1: ['Teacher', 'Principal'] } }), 's1')).toEqual(['principal', 'teacher'])
    expect(personasAt(user({ globalRole: 'TenantAdmin' }), 's1')).toEqual(['admin'])
  })
  it('adds warden, driver and librarian from record facts, for staff only', () => {
    expect(personasAt(at('Teacher'), 's1', { warden: true })).toEqual(['teacher', 'warden'])
    expect(personasAt(at('Staff'), 's1', { driver: true, librarian: true })).toEqual(['librarian', 'staff', 'driver'])
    expect(personasAt(at('Parent'), 's1', { warden: true })).toEqual(['parent'])
  })
  it('nobody without a user or a school, or at another school', () => {
    expect(personasAt(null, 's1')).toEqual([])
    expect(personasAt(at('Teacher'), null)).toEqual([])
    expect(personasAt(at('Teacher'), 's2')).toEqual([])
  })
})

describe('dock rights by kind', () => {
  it('the invoice job differs by persona and state', () => {
    expect(dockJob('invoice', 'owes', { personas: ['accountant'] })).toEqual({ actions: ['take-payment', 'remind'] })
    expect(dockJob('invoice', 'owes', { personas: ['principal'] })).toEqual({ actions: ['remind'], quiet: true })
    expect(dockJob('invoice', 'void-asked', { personas: ['principal'] })?.actions).toEqual(['approve', 'decline'])
    expect(dockJob('invoice', 'void-asked', { personas: ['admin'] })?.actions).toEqual(['approve', 'decline'])
    expect(dockJob('invoice', 'void-asked', { personas: ['accountant'] })).toBeNull()
    expect(dockJob('invoice', 'owes', { personas: ['vice-principal'] })).toBeNull()
  })
  it('a persona not named gets no job and no More: the record reads as text', () => {
    expect(readsOnly('invoice', 'owes', { personas: ['vice-principal'] })).toBe(true)
    expect(readsOnly('student', 'owes', { personas: ['vice-principal'] })).toBe(false)
  })
  it('default is the job in any state; self comes first', () => {
    expect(dockJob('payment', 'anything', { personas: ['accountant'] })).toEqual({ actions: ['share', 'print'] })
    expect(dockJob('staff', null, { personas: ['admin'], self: true })?.actions).toEqual(['ask-for-leave'])
    expect(dockJob('staff', null, { personas: ['parent'], self: true })).toBeNull()
    expect(dockJob('staff', 'no-login', { personas: ['admin'] })?.actions).toEqual(['give-login'])
  })
  it('create follows the contract, with *staff for any staff persona', () => {
    expect(canCreate('invoice', { personas: ['vice-principal'] })).toBe(false)
    expect(canCreate('payment', { personas: ['vice-principal'] })).toBe(false)
    expect(canCreate('payment', { personas: ['vice-principal', 'accountant'] })).toBe(true)
    expect(canCreate('message', { personas: ['teacher'], supervised: true })).toBe(false)
    expect(canCreate('message', { personas: ['nurse'] })).toBe(true)
    expect(canCreate('leave', { personas: ['nurse'] })).toBe(false)
    expect(canCreate('leave', { personas: ['principal'] })).toBe(true)
    expect(dockJob('staff', null, { personas: ['nurse'], self: true })?.actions).toEqual(['ask-for-leave'])
    expect(canCreate('message', { personas: ['student'] })).toBe(false)
  })
  it('More is the union across personas, destructive last', () => {
    expect(moreActions('student', { personas: ['admin', 'principal'] })).toEqual(['edit-details', 'print-report-card', 'print-id-card', 'start-leaving'])
    expect(moreActions('message', { personas: ['teacher'] })).toEqual(['mute'])
    expect(moreActions('message', { personas: ['teacher'], colleagueGroup: true })).toEqual(['mute', 'leave-conversation'])
    expect(moreActions('message', { personas: ['parent'], colleagueGroup: true })).toEqual(['mute'])
  })
  it('a supervised conversation is read only', () => {
    expect(moreActions('message', { personas: ['principal'], supervised: true })).toEqual([])
    expect(dockJob('message', 'school-segment', { personas: ['parent'], supervised: true })).toBeNull()
  })
})

describe('nobody at the school', () => {
  it.each(Object.keys(KIND_RIGHTS) as KindId[])('%s: no create, no job in any state, no More', (kind) => {
    const states = new Set(Object.values(KIND_RIGHTS[kind].job).flatMap((by) => Object.keys(by ?? {})))
    for (const flags of [{}, { self: true, colleagueGroup: true }]) {
      const nobody = { personas: [], ...flags }
      expect(canCreate(kind, nobody)).toBe(false)
      for (const state of [null, ...states]) expect(readsOnly(kind, state, nobody)).toBe(true)
    }
  })
})

describe('the money rule (R-9)', () => {
  it('a principal who is also the admin or accountant is offered no request to themselves', () => {
    // The admin and the principal void alone; only the accountant asks.
    for (const [asker, voids] of [['admin', 'void-invoice'], ['accountant', 'ask-to-void']] as const) {
      expect(moreActions('invoice', { personas: [asker] })).toEqual(['print-invoice', 'propose-credit-note', voids])
      expect(moreActions('invoice', { personas: [asker, 'principal'] })).toEqual(['print-invoice', 'void-invoice'])
      expect(dockJob('payment', 'refund-asked', { personas: [asker] })?.actions)
        .toEqual(asker === 'admin' ? ['approve', 'decline'] : ['share', 'print'])
      expect(dockJob('payment', 'refund-asked', { personas: ['principal'] })?.actions).toEqual(['approve', 'decline'])
    }
  })
  it('the principal and the tenant admin approve', () => {
    expect(isMoneyApprover(at('Principal'), 's1')).toBe(true)
    expect(isMoneyApprover(at('Principal'), 's2')).toBe(false)
    expect(isMoneyApprover(user({ globalRole: 'TenantAdmin' }), 's1')).toBe(true)
    expect(isMoneyApprover(user({ globalRole: 'TenantAdmin', assignments: { s1: 'Principal' } }), 's1')).toBe(true)
    for (const r of ['VicePrincipal', 'Accountant', 'Teacher'] as const) expect(isMoneyApprover(at(r), 's1')).toBe(false)
  })
  it('the accountant asks; the admin, the vice principal and teachers ask for nothing', () => {
    expect(canProposeMoney(at('Accountant'), 's1', 'refund')).toBe(true)
    expect(canProposeMoney(user({ globalRole: 'TenantAdmin' }), 's1', 'credit-note')).toBe(false)
    expect(canProposeMoney(at('Accountant'), 's1', 'payment-plan')).toBe(true)
    expect(canProposeMoney(at('Principal'), 's1', 'refund')).toBe(false)
    for (const r of ['VicePrincipal', 'Teacher'] as const) {
      for (const request of MONEY_REQUESTS) expect(canProposeMoney(at(r), 's1', request)).toBe(false)
    }
  })
  it('a same-day void before the close needs no approval', () => {
    expect(paymentVoidNeedsApproval('2027-02-10', false, '2027-02-10')).toBe(false)
    expect(paymentVoidNeedsApproval('2027-02-10', true, '2027-02-10')).toBe(true)
    expect(paymentVoidNeedsApproval('2027-02-09', false, '2027-02-10')).toBe(true)
  })
})

it('money approvals show for the principal and the admin, never the vice principal', () => {
  expect(seesMoneyApprovals(['principal'])).toBe(true)
  expect(seesMoneyApprovals(['admin'])).toBe(true)
  expect(seesMoneyApprovals(['vice-principal', 'teacher'])).toBe(false)
  expect(seesMoneyApprovals(['accountant'])).toBe(false)
})
