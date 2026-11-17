/**
 * CORE-0.F01 — the route fixture the contract suite reads is the API-B
 * spec's method + path list. The freshness check runs where the backend spec
 * is on disk (this repo nested in the backend checkout, or EDFORGE_API_SPEC);
 * elsewhere it is skipped, and `node scripts/sync-route-fixture.mjs --check`
 * is the gate.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import fixture from './api-b-routes.json'
import { resolveRoute } from './harness'
import { buildRouteFixture, defaultSpecPath } from '../../scripts/sync-route-fixture.mjs'

const specPath: string = defaultSpecPath()

describe('API-B route fixture', () => {
  it('lists each route once, as METHOD /path', () => {
    expect(new Set(fixture.routes).size).toBe(fixture.routes.length)
    for (const route of fixture.routes) expect(route).toMatch(/^(GET|POST|PUT|PATCH|DELETE|HEAD) \/\S*$/)
  })

  it('resolves a literal segment ahead of a path parameter, as API Gateway does', () => {
    expect(resolveRoute('/users/me')?.path).toBe('/users/me')
    expect(resolveRoute('/users/abc')?.path).toBe('/users/{id}')
    expect(resolveRoute('/staff/by-email')?.path).toBe('/staff/by-email')
    expect(resolveRoute('/no/such/route')).toBeUndefined()
  })

  it.skipIf(!existsSync(specPath))('matches the backend API-B spec', () => {
    const fresh = buildRouteFixture(JSON.parse(readFileSync(specPath, 'utf8')))
    expect(fixture, 'stale: run node scripts/sync-route-fixture.mjs <spec>').toEqual(fresh)
  })
})
