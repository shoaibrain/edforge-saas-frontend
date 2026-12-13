#!/usr/bin/env node
/**
 * Call the EdForge API as a persona on the TEST tenant.
 *
 *   node scripts/test-personas/api.mjs teacher GET /users/me
 *   node scripts/test-personas/api.mjs admin POST /academics/... '{"json":"body"}'
 *   node scripts/test-personas/api.mjs principal GET /schools --origin https://<preview>.vercel.app
 *
 * Prints the HTTP status, then the JSON body. Exit 0 for 2xx, 1 otherwise.
 */
import { assertPersona } from './lib.mjs'
import { DEFAULT_ORIGIN, apiCall, loadBundle, parseFlags, personaTokens } from './node.mjs'

const { positional, flags } = parseFlags(process.argv.slice(2))
const [persona, method, path, body] = positional
if (!persona || !method || !path) {
  console.error('usage: api.mjs <persona> <METHOD> </path> [json-body] [--origin <url>]')
  process.exit(2)
}

try {
  assertPersona(persona)
  const tokens = await personaTokens(loadBundle(), persona)
  const res = await apiCall(tokens, method.toUpperCase(), path, body === undefined ? undefined : JSON.parse(body), {
    origin: typeof flags.origin === 'string' ? new URL(flags.origin).origin : DEFAULT_ORIGIN,
  })
  console.log(res.status)
  console.log(typeof res.body === 'string' ? res.body : JSON.stringify(res.body, null, 2))
  process.exit(res.status >= 200 && res.status < 300 ? 0 : 1)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
