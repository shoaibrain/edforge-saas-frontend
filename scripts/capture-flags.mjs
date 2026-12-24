#!/usr/bin/env node
/**
 * The design captures judge pages with the sample school's "internal" flags on, as the approved screens
 * draw them. Only the mocked build (the app answered by the test mocks at the e2e API address) treats the
 * sample school as internal; a build for a real API never does.
 *
 *   node scripts/capture-flags.mjs env            prints the env the mocked build runs with (the list, and turbo's flags)
 *   node scripts/capture-flags.mjs check <dir>    after a build: fails if a real-API build carries the sample school
 *   node scripts/capture-flags.mjs note <dir>     in the mocked build: writes <dir>/capture-flags.json for the captures
 *
 * The sample school's tenant id is a fixed id of the test data (sample-school.json), not a live tenant.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
export const MOCKED_API = 'http://localhost:9999'
export const NOTE = 'capture-flags.json'
/** The mark the mocked build writes into the app (apps/shell/bundler/sample-build.ts): 'sample' flags are on where it is. */
export const SAMPLE_MARK = 'edforge-sample-parts'
export const TURBO_FLAGS = '--env-mode=loose --cache=local:,remote:'

export function sampleTenantId(repo = REPO) {
  return JSON.parse(readFileSync(join(repo, 'test-utils/fixtures/sample-school/sample-school.json'), 'utf8')).tenant.id
}

/** The hash the app is given for a tenant (packages/config/src/tenant-hash.ts tenantHash). */
export const tenantHash = (id) => createHash('sha256').update(`edforge-internal-tenant:${id}`, 'utf8').digest('hex')

/** One shell word, single-quoted, since build-deploy.sh evals what `env` prints. */
export const shellQuote = (v) => `'${String(v).replaceAll("'", `'\\''`)}'`

export const isMockedBuild = (env) => env.VITE_API_URL === MOCKED_API

/** The internal tenant list for this build: the sample school is added only to the mocked build. */
export function internalIds(env, sample = sampleTenantId()) {
  const ids = (env.VITE_INTERNAL_TENANT_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return isMockedBuild(env) && !ids.includes(sample) ? [...ids, sample] : ids
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else if (/\.(js|mjs|html|json|css|map)$/.test(name)) yield p
  }
}

/** Problems with a built output: a real-API build must carry neither the sample school (its id or its hash) nor the note. */
export function check(dir, env, sample = sampleTenantId()) {
  if (isMockedBuild(env)) return []
  const out = []
  if ((env.VITE_INTERNAL_TENANT_IDS ?? '').includes(sample)) out.push('VITE_INTERNAL_TENANT_IDS names the sample school in a build for a real API')
  if (existsSync(join(dir, NOTE))) out.push(`${NOTE} is in a build for a real API`)
  const hash = tenantHash(sample)
  for (const f of files(dir)) {
    const text = readFileSync(f, 'utf8')
    if (text.includes(sample) || text.includes(hash)) out.push(`${f.slice(dir.length + 1)} carries the sample school`)
    if (text.includes(SAMPLE_MARK)) out.push(`${f.slice(dir.length + 1)} carries the sample-parts mark: 'sample' flags would be on`)
  }
  return out
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [mode, dir] = process.argv.slice(2)
  if (mode === 'env') {
    // turbo's strict env drops VITE_INTERNAL_TENANT_IDS, so the mocked build runs loose and neither reads nor writes the cache.
    if (isMockedBuild(process.env)) console.log(`export VITE_INTERNAL_TENANT_IDS=${shellQuote(internalIds(process.env).join(','))}\nexport CAPTURE_TURBO_FLAGS=${shellQuote(TURBO_FLAGS)}`)
  } else if (mode === 'check') {
    const problems = check(dir, process.env)
    for (const p of problems) console.error(`  FATAL: ${p}`)
    if (problems.length) process.exit(1)
  } else if (mode === 'note') {
    if (isMockedBuild(process.env)) writeFileSync(join(dir, NOTE), JSON.stringify({ sampleSchoolInternal: internalIds(process.env).includes(sampleTenantId()), sampleParts: true }) + '\n')
  } else {
    console.error('usage: capture-flags.mjs env | check <dir> | note <dir>')
    process.exit(2)
  }
}
