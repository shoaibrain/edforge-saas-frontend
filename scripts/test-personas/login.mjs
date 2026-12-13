#!/usr/bin/env node
/**
 * Sign a persona in to the TEST tenant and hand back what a test needs, without
 * printing any secret:
 *   - the persona's tokens, cached at $EDFORGE_PERSONA_CACHE/<persona>.json (0600)
 *   - a Playwright storageState signed in as the persona (default
 *     e2e/.auth/live-<persona>.json, gitignored), for each --origin
 *
 *   node scripts/test-personas/login.mjs teacher
 *   node scripts/test-personas/login.mjs principal --origin https://<preview>.vercel.app
 *   node scripts/test-personas/login.mjs all
 */
import { resolve } from 'node:path'
import { PERSONAS, assertPersona, decodeJwt, storageStateFor } from './lib.mjs'
import { DEFAULT_ORIGIN, cacheDir, loadBundle, parseFlags, personaTokens, writePrivate } from './node.mjs'

const { positional, flags } = parseFlags(process.argv.slice(2))
const target = positional[0]
if (!target || flags.help) {
  console.log(`usage: login.mjs <${Object.keys(PERSONAS).join('|')}|all> [--origin <url>]... [--storage-state <path>] [--fresh]`)
  process.exit(target ? 0 : 2)
}

const origins = [].concat(flags.origin ?? DEFAULT_ORIGIN).map((o) => new URL(o).origin)
const personas = target === 'all' ? Object.keys(PERSONAS) : [target]
personas.forEach(assertPersona)

try {
  const bundle = loadBundle()
  let failed = 0
  for (const persona of personas) {
    try {
      const tokens = await personaTokens(bundle, persona, { fresh: Boolean(flags.fresh) })
      const claims = decodeJwt(tokens.IdToken)
      const statePath = resolve(personas.length === 1 && typeof flags['storage-state'] === 'string' ? flags['storage-state'] : `e2e/.auth/live-${persona}.json`)
      writePrivate(statePath, JSON.stringify(storageStateFor(origins, bundle.clientId, tokens), null, 2))
      const until = new Date(claims.exp * 1000).toISOString().slice(11, 16)
      console.log(`${persona}: signed in to the test tenant until ${until} UTC; browser session ${statePath}`)
    } catch (err) {
      failed++
      console.error(`${persona}: ${err.message}`)
    }
  }
  console.log(`tokens cached under ${cacheDir()}`)
  process.exit(failed ? 1 : 0)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
