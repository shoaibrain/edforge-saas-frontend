#!/usr/bin/env node
/**
 * Copies the method + path pairs of the backend's generated API-B spec
 * (`server/lib/tenant-api-lambda.json` in the edforge backend repo) into
 * test/contract/api-b-routes.json, which the contract suite checks every
 * frontend request against.
 *
 *   node scripts/sync-route-fixture.mjs [spec]          rewrite the fixture
 *   node scripts/sync-route-fixture.mjs --check [spec]  exit 1 when it is stale
 *
 * The spec path defaults to $EDFORGE_API_SPEC, then to
 * ../server/lib/tenant-api-lambda.json (this repo nested in the backend
 * checkout). The backend is a separate repo, so CI has no spec to read; the
 * check exits 2 when the spec cannot be found rather than passing silently.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const FIXTURE_PATH = resolve(ROOT, 'test/contract/api-b-routes.json')
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head']

export function defaultSpecPath() {
  return process.env.EDFORGE_API_SPEC
    ? resolve(process.env.EDFORGE_API_SPEC)
    : resolve(ROOT, '../server/lib/tenant-api-lambda.json')
}

export function buildRouteFixture(spec) {
  const routes = []
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      if (item[method]) routes.push({ method: method.toUpperCase(), path })
    }
  }
  routes.sort((a, b) => (a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path)))
  return {
    source: 'edforge:server/lib/tenant-api-lambda.json',
    routes: routes.map((r) => `${r.method} ${r.path}`),
  }
}

export function serializeFixture(fixture) {
  return `${JSON.stringify(fixture, null, 2)}\n`
}

function main(argv) {
  const check = argv.includes('--check')
  const specArg = argv.find((a) => !a.startsWith('--'))
  const specPath = specArg ? resolve(specArg) : defaultSpecPath()

  if (!existsSync(specPath)) {
    console.error(`API-B spec not found at ${specPath}. Pass its path or set EDFORGE_API_SPEC.`)
    process.exit(2)
  }

  const next = serializeFixture(buildRouteFixture(JSON.parse(readFileSync(specPath, 'utf8'))))

  if (!check) {
    writeFileSync(FIXTURE_PATH, next)
    console.log(`Wrote ${FIXTURE_PATH}`)
    return
  }

  const current = existsSync(FIXTURE_PATH) ? readFileSync(FIXTURE_PATH, 'utf8') : ''
  if (current !== next) {
    console.error(
      'test/contract/api-b-routes.json is stale against the API-B spec.\n' +
        'Run: node scripts/sync-route-fixture.mjs <path-to-tenant-api-lambda.json>',
    )
    process.exit(1)
  }
  console.log('OK — the route fixture matches the API-B spec.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2))
}
