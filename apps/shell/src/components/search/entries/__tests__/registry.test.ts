import { Home } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { placesFor } from '../places'
import { createSearchRegistry } from '../registry'
import type { EntryDef } from '../types'

const job = (id: string, more: Partial<EntryDef> = {}): EntryDef => ({ id, kind: 'action', title: id, icon: Home, href: `/${id}`, ...more })

describe('the search registry', () => {
  const registry = createSearchRegistry([
    { id: 'finance', lists: [{ source: 'invoice', path: '/finance/invoices', label: 'in invoices' }], entries: [job('bill', { roles: ['admin'], usual: { admin: 2 } }), job('pay')] },
    { id: 'academics', entries: [job('admit', { usual: { admin: 1 } })] },
  ])

  it('gives a role what is registered for it, each with its module', () => {
    expect(registry.entries('teacher').map((e) => [e.id, e.module])).toEqual([['pay', 'finance'], ['admit', 'academics']])
  })
  it("orders a role's usual jobs across modules", () => {
    expect(registry.usual('admin').map((e) => e.id)).toEqual(['admit', 'bill'])
    expect(registry.usual('teacher')).toEqual([])
  })
  it('starts in a list on its own page only', () => {
    expect(registry.listAt('/finance/invoices/')?.source).toBe('invoice')
    expect(registry.listAt('/finance/invoices/i-1')).toBeNull()
    expect(registry.listAt('/home')).toBeNull()
  })
  it('refuses the same id or the same list twice', () => {
    expect(() => createSearchRegistry([{ id: 'finance', entries: [job('pay')] }, { id: 'people', entries: [job('pay')] }])).toThrow('"pay"')
    const list = { source: 'staff', path: '/people/staff', label: 'x' } as const
    expect(() => createSearchRegistry([{ id: 'people', lists: [list] }, { id: 'academics', lists: [list] }])).toThrow('/people/staff')
  })
})

describe('placesFor', () => {
  it('has each place once, in the module it sits in', () => {
    const places = placesFor('admin')
    const ids = places.map((p) => p.place.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(places.find((p) => p.place.id === 'payments')?.within).toBe('finance')
    expect(places.find((p) => p.place.id === 'finance')?.within).toBeUndefined()
    expect(ids.some((id) => id.endsWith('overview'))).toBe(false)
  })
  it("reaches the places of a module that is not in the role's dock", () => {
    expect(placesFor('admin').map((p) => p.place.id)).toContain('students')
  })
  it('keeps a teacher out of finance', () => {
    expect(placesFor('teacher').some((p) => p.place.href.startsWith('/finance'))).toBe(false)
  })
})
