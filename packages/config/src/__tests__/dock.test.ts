import { describe, expect, it } from 'vitest'
import contract from '../dock-contract.json'
import { DOCK_DESIGN, dockFor, dockKind, dockKinds, dockMore, fillJob, type DockDevice, type DockRole, type DockSlot } from '../dock'

type Tokens = string[]
interface Kind {
  kind: string
  create: { label: string; roles: string[] } | null
  more: Record<string, Tokens>
  dock: { list: Record<string, Record<DockDevice, Tokens>> | null; record: Record<string, Record<string, Tokens | Record<DockDevice, Tokens>>> | null }
}
const KINDS = (contract as unknown as { kinds: Kind[] }).kinds
const MONEY = ['Invoice', 'Payment', 'Contact (family)', 'Fee']

function token(slot: DockSlot): string {
  if (slot.type !== 'job') return slot.type
  return `${slot.style === 'create' ? 'job' : slot.style}:${slot.job}`
}

describe('the dock contract (DK-16)', () => {
  it('names the design commit it was copied from', () => {
    expect(DOCK_DESIGN).toMatch(/^[0-9a-f]{40}$/)
  })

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
      expect(dockFor({ shape: 'list', kind, role: role as DockRole, device })!.map(token)).toEqual(tokens)
    },
  )

  it.each(
    KINDS.flatMap((k) =>
      Object.entries(k.dock.record ?? {}).flatMap(([role, byState]) =>
        Object.entries(byState).flatMap(([state, entry]) => (['phone', 'ipad'] as const).map((device) => [k.kind, role, state, device, Array.isArray(entry) ? entry : entry[device]] as const)),
      ),
    ),
  )('record %s for %s when %s on %s is the approved dock', (kind, role, state, device, tokens) => {
    expect(dockFor({ shape: 'record', kind, role: role as DockRole, device, state })!.map(token)).toEqual(tokens)
  })

  it.each(KINDS.flatMap((k) => Object.entries(k.more).map(([role, items]) => [k.kind, role, items] as const)))('More on %s for %s is the approved list', (kind, role, items) => {
    expect(dockMore(kind, role as DockRole)).toEqual(items)
  })

  it('names the student in More with a slot', () => {
    expect(dockMore('Student', 'admin')).toEqual(['Edit details', 'Print report card', 'Print ID card', '{name} is leaving the school'])
    expect(dockMore('Student', 'teacher')).toEqual([])
  })

  it('gives a role the contract does not name no job: Home, the places and Search on a list; Back, Home and Search on a record', () => {
    expect(dockFor({ shape: 'list', kind: 'Student', role: 'nurse', device: 'phone' })!.map(token)).toEqual(['home', 'tabs', 'search'])
    expect(dockFor({ shape: 'record', kind: 'Student', role: 'nurse', device: 'phone', state: 'owes' })!.map(token)).toEqual(['back', 'home', 'search'])
  })

  it('reads the contract’s wildcards as the design’s build does: *staff is every staff role, *all is everyone', () => {
    expect(dockFor({ shape: 'list', kind: 'Leave', role: 'teacher', device: 'phone' })!.map(token)).toEqual(['home', 'job:Ask for leave', 'search'])
    expect(dockFor({ shape: 'list', kind: 'Leave', role: 'nurse', device: 'ipad' })!.map(token)).toEqual(['home', 'tabs', 'job:Ask for leave', 'search'])
    expect(dockFor({ shape: 'list', kind: 'Leave', role: 'parent', device: 'phone' })!.map(token)).toEqual(['home', 'tabs', 'search'])
    expect(dockFor({ shape: 'list', kind: 'Message', role: 'teacher', device: 'phone' })!.map(token)).toEqual(['home', 'job:New conversation', 'search'])
    expect(dockFor({ shape: 'record', kind: 'Message', role: 'teacher', device: 'phone' })!.map(token)).toEqual(['back', 'more'])
    expect(dockMore('Message', 'teacher')).toEqual(['Mute'])
    expect(dockFor({ shape: 'record', kind: 'Message', role: 'parent', device: 'phone', state: 'school-segment' })!.map(token)).toEqual(['back', 'filled:Write to the office', 'more'])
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
    const role: DockRole = 'vice-principal'
    for (const k of KINDS.filter((x) => MONEY.includes(x.kind))) {
      expect(k.create?.roles ?? []).not.toContain(role)
      expect(dockMore(k.kind, role)).toEqual([])
      for (const device of ['phone', 'ipad'] as const) {
        const list = dockFor({ shape: 'list', kind: k.kind, role, device })
        expect(list?.some((s) => s.type === 'job') ?? false).toBe(false)
        for (const state of Object.keys(Object.assign({ default: [] }, ...Object.values(k.dock.record ?? {})))) {
          const record = dockFor({ shape: 'record', kind: k.kind, role, device, state })
          expect(record?.some((s) => s.type === 'job' || s.type === 'more') ?? false).toBe(false)
        }
      }
    }
    const vpJobs = KINDS.flatMap((k) => [...Object.values(k.dock.list?.[role] ?? {}), ...Object.values(k.dock.record?.[role] ?? {})].flat(2))
    expect(vpJobs.filter((t) => typeof t === 'string' && /^(job|filled|quiet):.*(Take|Pay|Bill|Refund|refund|receipt|credit|void)/.test(t))).toEqual([])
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
