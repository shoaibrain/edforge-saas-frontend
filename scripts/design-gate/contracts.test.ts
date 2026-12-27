// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { compareRights, readKindRights } from './contracts.mjs'

const SOURCE = `
const LEAD = ['admin', 'principal', 'vice-principal'] as const
const each = <T>(holders: readonly Holder[], value: T): Partial<Record<Holder, T>> =>
  Object.fromEntries(holders.map((h) => [h, value])) as Partial<Record<Holder, T>>
const j = (...actions: string[]): Job => ({ actions })
const quiet = (action: string): Job => ({ actions: [action], quiet: true })
export const KIND_RIGHTS: Record<KindId, KindRights> = {
  leave: { create: [...LEAD], job: each(LEAD, { waiting: j('approve', 'decline') }), more: {} },
  payment: { create: ['accountant'], job: { principal: { owes: quiet('remind') } }, more: { accountant: ['ask-to-refund'] } },
}
`
const KINDS = [
  { kind: 'Leave', create: { roles: ['admin', 'principal', 'vice-principal'] }, job: { admin: { waiting: ['Approve', 'Decline'] }, principal: { waiting: ['Approve', 'Decline'] }, 'vice-principal': { waiting: ['Approve', 'Decline'] } }, more: {} },
  { kind: 'Payment', create: { roles: ['accountant'] }, job: { principal: { owes: ['Remind (quiet)'] } }, more: { accountant: ['Ask to refund'] } },
]

describe('rights contract (contracts.mjs)', () => {
  it('reads KIND_RIGHTS as data and matches the dock contract', () => {
    expect(compareRights(KINDS, readKindRights(SOURCE))).toEqual([])
  })

  it('fails a role given money rights the design does not give', () => {
    const r = readKindRights(SOURCE.replace("create: ['accountant']", "create: ['accountant', 'vice-principal']"))
    expect(compareRights(KINDS, r)).toEqual([expect.stringContaining('Payment: who creates')])
  })

  it('never runs the app code: anything but data fails closed', () => {
    expect(() => readKindRights(SOURCE.replace("more: {} },\n  payment", "more: globalThis.x },\n  payment"))).toThrow(/not plain data/)
    expect(() => readKindRights(SOURCE.replace('({ actions })', '(steal(), { actions })'))).toThrow(/helper j changed/)
  })
})
