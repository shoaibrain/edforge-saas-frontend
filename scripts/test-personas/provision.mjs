#!/usr/bin/env node
/**
 * Create the agent persona accounts on the TEST tenant, signed in as the agent
 * admin, and finish each account's first sign-in (see provision-core.mjs).
 *
 *   node scripts/test-personas/provision.mjs [--school-code QASARAS] [--dry-run]
 *
 * The agent admin itself is made once by bootstrap-snippet.mjs. Output names
 * personas and outcomes only.
 */
import { provisionPersonas } from './provision-core.mjs'
import { apiCall, loadBundle, parseFlags, personaTokens } from './node.mjs'

const { flags } = parseFlags(process.argv.slice(2))

try {
  const bundle = loadBundle()
  const admin = await personaTokens(bundle, 'admin')
  const call = async (method, path, body) => {
    const res = await apiCall(admin, method, path, body)
    if (res.status >= 300) {
      const msg = typeof res.body === 'object' ? res.body?.message ?? res.body?.code : res.body
      throw new Error(`${method} ${path.split('?')[0]} -> ${res.status} ${JSON.stringify(msg ?? '')}`)
    }
    return res.body
  }
  const results = await provisionPersonas({
    bundle,
    call,
    schoolCode: typeof flags['school-code'] === 'string' ? flags['school-code'] : undefined,
    dryRun: Boolean(flags['dry-run']),
    log: (line) => console.log(line),
  })
  process.exit(Object.values(results).some((r) => r.startsWith('FAILED')) ? 1 : 0)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
