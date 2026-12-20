#!/usr/bin/env node
/**
 * Dependency pins that must not drift (backend CLAUDE.md, "Dependency pins"): every zod in a
 * package.json is exactly ~3.24.4. zod 3.25+ ships a v4 preview at the main export that breaks
 * bundlers silently at module init. Moved here from the GitHub Actions "pin & env script guards"
 * job, which never ran (Actions is not paid for), so the guard runs in every Cloud Build gate.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const SKIP = new Set(['node_modules', '.git', 'output', 'dist', '.turbo'])
const files = []
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP.has(e.name)) walk(join(dir, e.name))
    } else if (e.name === 'package.json') files.push(join(dir, e.name))
  }
}
walk(ROOT)
const bad = []
for (const f of files) {
  const pkg = JSON.parse(readFileSync(f, 'utf8'))
  for (const sec of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    const z = pkg[sec]?.zod
    if (z && z !== '~3.24.4') bad.push(`${f.slice(ROOT.length + 1)}: ${sec}.zod = ${JSON.stringify(z)} (must be "~3.24.4")`)
  }
  const o = pkg.pnpm?.overrides?.zod
  if (o && o !== '~3.24.4') bad.push(`${f.slice(ROOT.length + 1)}: pnpm.overrides.zod = ${JSON.stringify(o)} (must be "~3.24.4")`)
}
if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
console.log(`pins: zod is ~3.24.4 in all ${files.length} package.json files`)
