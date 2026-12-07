/**
 * Settings › Organization groups schools from the hierarchy read. A reply
 * that leaves out its lists (seen on the prod build's e2e run as a
 * `.forEach` of undefined) groups what it has instead of crashing the page.
 */
import { describe, expect, it } from 'vitest'
import { groupSchools } from '../organization'

type H = Parameters<typeof groupSchools>[0]

describe('groupSchools', () => {
  it('takes a hierarchy without educationServiceCenters, unassigned or children', () => {
    const lea = { id: 'lea-1', type: 'localEducationAgency', name: 'Kathmandu', status: 'active' }
    const out = () => groupSchools({ sea: { id: 'sea', type: 'stateEducationAgency', name: 'Org', status: 'active', children: [lea] } } as unknown as H, [{ id: 's1', name: 'One' }])
    expect(out).not.toThrow()
    expect(() => groupSchools({} as unknown as H, [])).not.toThrow()
    const all = JSON.stringify(out())
    expect(all).toContain('One')
  })
})
