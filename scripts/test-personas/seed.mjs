#!/usr/bin/env node
/**
 * Seed the test school for the persona logins. A dry run by default: it reads
 * and lists what it would write. `--apply` writes, and refuses unless both test
 * sinks are on.
 *
 *   node scripts/test-personas/seed.mjs
 *   node scripts/test-personas/seed.mjs --apply
 *   node scripts/test-personas/seed.mjs --wide [--apply]   # second round
 *
 * `--history` (with either round) first moves each seeded seat's begin date back
 * three months, then marks attendance from there. It needs the backend's
 * begin-date correction to be live.
 */
import { apiCall, loadBundle, parseFlags, personaTokens } from './node.mjs'
import { seed } from './seed-core.mjs'
import { seedWide } from './seed-wide-core.mjs'

const { flags } = parseFlags(process.argv.slice(2))
const PAUSE_MS = 500
const bundle = loadBundle()
const tokens = {}

async function call(persona, method, path, body, headers) {
  tokens[persona] ??= await personaTokens(bundle, persona)
  await new Promise((r) => setTimeout(r, method === 'GET' ? 100 : PAUSE_MS))
  return apiCall(tokens[persona], method, path, body, { headers })
}

try {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date())
  const apply = Boolean(flags.apply)
  const report = await (flags.wide ? seedWide : seed)({ call, bundle, today, apply, history: Boolean(flags.history), log: (line) => console.log(line) })
  for (const [name, rows] of Object.entries(report)) {
    console.log(`\n${name}: ${rows.length}`)
    if (name !== 'made') for (const row of rows) console.log(`  ${row}`)
  }
  if (!apply) console.log('\nDry run: nothing was written.')
  process.exit(report.failed.length ? 1 : 0)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
