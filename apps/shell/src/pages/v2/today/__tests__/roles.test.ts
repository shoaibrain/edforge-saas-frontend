import { describe, expect, it } from 'vitest'
import { hasV2Page } from '../../../../config/nav-v2-pages'
import type { V2Role } from '../../../../config/nav-v2'
import NAV from '../../../../config/nav-v2.json'
import { roles } from '../roles'

const EVERY_ROLE = Object.keys(NAV.personas) as V2Role[]

describe('Today lands dark', () => {
  it('serves no role yet, so every role still gets today’s page', () => {
    expect(roles).toEqual([])
    const source = { roles: { today: roles }, loaders: { today: async () => ({ default: () => null }) } }
    expect(EVERY_ROLE.length).toBeGreaterThan(10)
    for (const role of EVERY_ROLE) expect(hasV2Page('today', role, source)).toBe(false)
  })
})
