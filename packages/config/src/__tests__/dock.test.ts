import { describe, expect, it } from 'vitest'
import contract from '../dock-contract.json'
import { dockFor, dockKind, dockKinds, fillJob, type DockDevice, type DockRole, type DockSlot } from '../dock'

type Tokens = string[]
interface Kind {
  kind: string
  create: { label: string; roles: string[] } | null
  dock: { list: Record<string, Record<DockDevice, Tokens>> | null; record: Record<string, Record<string, Tokens>> | null }
}
const KINDS = (contract as unknown as { kinds: Kind[] }).kinds
const MONEY = ['Invoice', 'Payment', 'Contact (family)', 'Fee']

function token(slot: DockSlot): string {
  if (slot.type !== 'job') return slot.type
  return `${slot.style === 'create' ? 'job' : slot.style}:${slot.job}`
}

describe('the dock contract (DK-16)', () => {
  it('carries every Ed-Fi kind the design names', () => {
    expect(dockKinds()).toHaveLength(24)
    expect(dockKind('Student')?.create?.label).toBe('Admit a student')
  })

  it('keeps no sample-school values in the job words', () => {
    const text = JSON.stringify(contract)
    expect(text).not.toMatch(/\$\d|Sarah|Ethan|bed N|\d+ families/)
  })

  it.each(KINDS.flatMap((k) => Object.entries(k.dock.list ?? {}).flatMap(([role, byDevice]) => (['phone', 'ipad'] as const).map((device) => [k.kind, role, device, byDevice[device]] as const))))(
    'list %s for %s on %s is the approved dock',
    (kind, role, device, tokens) => {
      const expected = role === 'vice-principal' && MONEY.includes(kind) ? ['home', 'tabs', 'search'] : tokens
      expect(dockFor({ shape: 'list', kind, role: role as DockRole, device })!.map(token)).toEqual(expected)
    },
  )

  it.each(KINDS.flatMap((k) => Object.entries(k.dock.record ?? {}).flatMap(([role, byState]) => Object.entries(byState).map(([state, tokens]) => [k.kind, role, state, tokens] as const))))(
    'record %s for %s when %s is the approved dock',
    (kind, role, state, tokens) => {
      const expected = role === 'vice-principal' && MONEY.includes(kind) ? ['back', 'home', 'search'] : tokens
      expect(dockFor({ shape: 'record', kind, role: role as DockRole, device: 'phone', state })!.map(token)).toEqual(expected)
    },
  )

  it('gives a role the contract does not name no job: Home, the places and Search on a list; Back, Home and Search on a record', () => {
    expect(dockFor({ shape: 'list', kind: 'Student', role: 'nurse', device: 'phone' })!.map(token)).toEqual(['home', 'tabs', 'search'])
    expect(dockFor({ shape: 'record', kind: 'Student', role: 'nurse', device: 'phone', state: 'owes' })!.map(token)).toEqual(['back', 'home', 'search'])
  })

  it('reads an unknown state as the default', () => {
    expect(dockFor({ shape: 'record', kind: 'Student', role: 'admin', device: 'phone', state: 'graduated' })!.map(token)).toEqual(['back', 'more'])
  })

  it('has no shape a kind does not have', () => {
    expect(dockFor({ shape: 'list', kind: 'Score', role: 'teacher', device: 'phone' })).toBeNull()
    expect(dockFor({ shape: 'record', kind: 'Incident', role: 'admin', device: 'phone' })).toBeNull()
    expect(dockFor({ shape: 'list', kind: 'Nothing', role: 'admin', device: 'phone' })).toBeNull()
  })

  it('never gives the vice principal a money job (R-9)', () => {
    const roles: DockRole[] = ['vice-principal']
    for (const kind of MONEY) {
      for (const role of roles) {
        for (const device of ['phone', 'ipad'] as const) {
          const list = dockFor({ shape: 'list', kind, role, device })
          expect(list?.some((s) => s.type === 'job') ?? false).toBe(false)
          for (const state of ['default', 'owes', 'paid', 'void-asked']) {
            const record = dockFor({ shape: 'record', kind, role, device, state })
            expect(record?.some((s) => s.type === 'job') ?? false).toBe(false)
          }
        }
      }
    }
  })

  it('keeps the money jobs of the roles that act on money', () => {
    expect(dockFor({ shape: 'record', kind: 'Invoice', role: 'accountant', device: 'phone', state: 'owes' })!.map(token)).toEqual(['back', 'quiet:Remind', 'filled:Take {amount}', 'more'])
    expect(dockFor({ shape: 'list', kind: 'Payment', role: 'principal', device: 'phone' })!.map(token)).toEqual(['home', 'job:Take a payment', 'search'])
  })

  it('fills a job with the page’s values and leaves an unknown slot as it is', () => {
    expect(fillJob('Take {amount}', { amount: '$4,500' })).toBe('Take $4,500')
    expect(fillJob('Remind {name}')).toBe('Remind {name}')
  })
})
