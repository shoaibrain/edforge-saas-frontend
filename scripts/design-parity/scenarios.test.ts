// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Page, Route } from '@playwright/test'
import { scenarios as MSW_SCENARIOS } from '../../test-utils/scenarios'
import { SCENARIOS, api, applyScenario } from './scenarios'

const MAP = JSON.parse(readFileSync(fileURLToPath(new URL('./map.json', import.meta.url)), 'utf8')) as {
  screens: Record<string, { status: string; scenario?: string; scenarios?: Record<string, string>; state?: string }>
}
const TODAY = '2026-12-07'

type Handler = (route: Route) => unknown
/** A page that only records its routes, and asks them as a browser request would. */
function fakePage() {
  const routes: { match: (url: URL) => boolean; handler: Handler }[] = []
  const page = { route: vi.fn(async (match: (url: URL) => boolean, handler: Handler) => void routes.push({ match, handler })) }
  /** Last registered first, as Playwright does; undefined when no route answers. */
  async function ask(path: string, method = 'GET') {
    const url = new URL(`http://localhost${path}`)
    const hit = [...routes].reverse().find((r) => r.match(url))
    if (!hit) return undefined
    const seen: { fulfilled?: { status: number; body: unknown }; fellBack?: boolean } = {}
    const route = {
      request: () => ({ method: () => method, url: () => url.href }),
      fulfill: async (r: { status: number; body: string }) => void (seen.fulfilled = { status: r.status, body: JSON.parse(r.body) }),
      fallback: async () => void (seen.fellBack = true),
    } as unknown as Route
    await hit.handler(route)
    return seen
  }
  return { page: page as unknown as Page, ask }
}

describe('design-parity scenarios', () => {
  it('names each scenario after the screen and state it stands for', () => {
    for (const name of Object.keys(SCENARIOS)) {
      const [screen, state] = name.split(':')
      expect(MAP.screens[screen], `${name}: no screen ${screen} in map.json`).toBeDefined()
      expect(MAP.screens[screen].scenarios?.[state], `${screen} does not list ${name} under scenarios`).toBe(name)
    }
  })

  it('gives every map entry and screen a scenario that exists, for its own state', () => {
    for (const [id, e] of Object.entries(MAP.screens)) {
      if (e.scenario) {
        expect(SCENARIOS[e.scenario], `${id} names ${e.scenario}`).toBeTypeOf('function')
        expect(e.scenario, id).toBe(id.replace(/--([^-].*)$/, ':$1'))
        expect(e.scenario.split(':')[1]).toBe(e.state)
      }
      for (const [state, name] of Object.entries(e.scenarios ?? {})) {
        // A screen's scenarios come from either registry: the parity harness's per-entry mocks or the MSW scenarios.
        expect(SCENARIOS[name] ?? MSW_SCENARIOS[name], `${id} lists ${name}`).toBeDefined()
        expect(name).toBe(`${id}:${state}`)
      }
    }
  })

  it('maps the two states that needed a per-entry mock', () => {
    expect(MAP.screens['academics-students-record--error']).toMatchObject({ status: 'mapped', scenario: 'academics-students-record:error' })
    expect(MAP.screens['finance-payments-payments--empty']).toMatchObject({ status: 'mapped', scenario: 'finance-payments-payments:empty' })
  })

  it('matches one path segment per star, against the /api path only', () => {
    const m = api('/academics/students/*/profile')
    expect(m(new URL('http://x/api/academics/students/abc/profile'))).toBe(true)
    expect(m(new URL('http://x/api/academics/students/abc/def/profile'))).toBe(false)
    expect(m(new URL('http://x/academics/students/abc/profile'))).toBe(false)
  })

  it('fails the record read with a 500 and leaves writes to the suite', async () => {
    const { page, ask } = fakePage()
    await applyScenario(page, 'academics-students-record:error', { today: TODAY })
    expect((await ask('/api/academics/students/s1/profile'))?.fulfilled?.status).toBe(500)
    expect((await ask('/api/academics/students/s1/profile', 'PATCH'))?.fellBack).toBe(true)
    expect(await ask('/api/academics/students/s1')).toBeUndefined()
  })

  it('answers an empty list, or none at all, for the list reads', async () => {
    const empty = fakePage()
    await applyScenario(empty.page, 'academics-classes-list:empty', { today: TODAY })
    expect((await empty.ask('/api/academics/sections?schoolId=s'))?.fulfilled).toEqual({ status: 200, body: { items: [], hasMore: false } })
    const noCourses = fakePage()
    await applyScenario(noCourses.page, 'academics-curriculum-courses:empty', { today: TODAY })
    expect((await noCourses.ask('/api/academics/courses?isActive=true&limit=1'))?.fulfilled?.body).toEqual({ items: [], hasMore: false, total: 0 })

    const held = fakePage()
    await applyScenario(held.page, 'academics-curriculum-courses:loading', { today: TODAY })
    expect(await held.ask('/api/academics/courses')).toEqual({})
    expect((await held.ask('/api/academics/courses/usage'))?.fulfilled?.body).toEqual({ items: [], hasMore: false })
  })

  it('opens the counter with no payments and three families expected today, one paying it all', async () => {
    const { page, ask } = fakePage()
    await applyScenario(page, 'finance-payments-payments:empty', { today: TODAY })
    expect((await ask('/api/finance/schools/s/payments'))?.fulfilled?.body).toEqual({ items: [], hasMore: false })
    const accounts = (await ask('/api/finance/schools/s/student-accounts'))?.fulfilled?.body as {
      items: { studentName: string; balance: number; promise: { amount: number; promisedDate: string; state: string } }[]
    }
    expect(accounts.items).toHaveLength(3)
    expect(new Set(accounts.items.map((a) => a.studentName)).size).toBe(3)
    expect(accounts.items.every((a) => a.promise.promisedDate === TODAY && a.promise.state === 'pending')).toBe(true)
    expect(accounts.items.map((a) => a.promise.amount === a.balance)).toEqual([false, true, false])
  })

  it('refuses a scenario the module does not define', async () => {
    await expect(applyScenario(fakePage().page, 'nope:error', { today: TODAY })).rejects.toThrow(/does not define/)
  })
})
