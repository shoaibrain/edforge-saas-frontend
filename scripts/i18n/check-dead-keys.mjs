#!/usr/bin/env node
/**
 * check-dead-keys: lists locale keys that no source file in apps/ or
 * packages/ refers to (S2-17). `pnpm i18n:audit` finds hard-coded strings;
 * this finds the opposite, strings left behind when a screen is deleted.
 *
 * A key counts as used when
 *   - its dotted path appears in a source file (plural suffixes such as
 *     `_one` / `_other` are dropped first), or
 *   - a template or concatenated prefix covers it (`t(\`sidebar.${id}\`)`,
 *     `t('group.' + id)`, `const k = (key) => t(\`overview.${key}\`)`) and the
 *     first segment after that prefix appears as a quoted literal or an
 *     object key somewhere, as the variable part of a dynamic key does.
 * Tests are not counted as use: a key only a test reads is still dead.
 *
 * Usage:
 *   node scripts/i18n/check-dead-keys.mjs                 # every dead key
 *   node scripts/i18n/check-dead-keys.mjs nav:sidebar.x settings:schoolPages.overview.facts
 *                                                        # only keys under these
 *   --json  prints the list as JSON; --strict exits 1 when anything is dead.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..')
const LOCALE_DIR = join(ROOT, 'packages/i18n/src/locales/en')
const SOURCE_ROOTS = ['apps', 'packages']
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '__tests__', '__snapshots__', 'locales', '.turbo'])
const SOURCE_EXT = /\.(tsx?|jsx?|mjs|cjs)$/
const TEST_FILE = /\.(test|spec)\.[tj]sx?$/
const PLURAL = /_(zero|one|two|few|many|other)$/

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path, out)
    else if (SOURCE_EXT.test(name) && !TEST_FILE.test(name) && !name.endsWith('.d.ts')) out.push(path)
  }
  return out
}

function leaves(value, prefix = '', out = []) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) leaves(v, prefix ? `${prefix}.${k}` : k, out)
  } else out.push(prefix)
  return out
}

const files = SOURCE_ROOTS.flatMap((r) => walk(join(ROOT, r)))
const source = files.map((f) => readFileSync(f, 'utf8')).join('\n')

// Prefixes of dynamic keys: `a.b.${x}`, 'a.b.' + x, "a.b." + x.
const prefixes = new Set()
for (const m of source.matchAll(/[`'"]((?:[A-Za-z0-9_-]+\.)+)(?:\$\{|['"]\s*\+)/g)) {
  // Every tail too: "schoolPages.overview." inside "settings:schoolPages.overview." still covers it.
  const segs = m[1].slice(0, -1).split('.')
  for (let i = 0; i < segs.length; i++) prefixes.add(`${segs.slice(i).join('.')}.`)
}
// Literals and object keys: the variable parts of dynamic keys.
const literals = new Set()
for (const m of source.matchAll(/['"`]([A-Za-z0-9_.-]+)['"`]/g)) {
  literals.add(m[1])
  literals.add(m[1].split('.')[0])
}
for (const m of source.matchAll(/(?:^|[\s{,])([A-Za-z_][A-Za-z0-9_]*)\s*:/gm)) literals.add(m[1])

// Every dotted run in the source, and each run of its segments, so a path is a set lookup.
const runs = new Set()
for (const m of source.matchAll(/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+/g)) {
  const segs = m[0].split('.')
  for (let i = 0; i < segs.length; i++) for (let j = i + 2; j <= segs.length; j++) runs.add(segs.slice(i, j).join('.'))
}

function used(path) {
  const parts = path.split('.')
  parts[parts.length - 1] = parts[parts.length - 1].replace(PLURAL, '')
  const bare = parts.join('.')
  if (parts.length === 1 ? literals.has(bare) : runs.has(bare)) return true
  for (let i = parts.length - 1; i > 0; i--) {
    const prefix = `${parts.slice(0, i).join('.')}.`
    if (prefixes.has(prefix) && literals.has(parts[i])) return true
  }
  return false
}

const args = process.argv.slice(2)
const json = args.includes('--json')
const strict = args.includes('--strict')
const only = args.filter((a) => !a.startsWith('--')).map((a) => {
  const [ns, key] = a.includes(':') ? a.split(':') : [null, a]
  return { ns, key }
})

const dead = []
for (const file of readdirSync(LOCALE_DIR).filter((f) => f.endsWith('.json')).sort()) {
  const ns = file.replace(/\.json$/, '')
  const keys = leaves(JSON.parse(readFileSync(join(LOCALE_DIR, file), 'utf8')))
  for (const key of keys) {
    if (only.length && !only.some((o) => (!o.ns || o.ns === ns) && (key === o.key || key.startsWith(`${o.key}.`) || key.replace(PLURAL, '') === o.key))) continue
    if (!used(key)) dead.push(`${ns}:${key}`)
  }
}

if (json) console.log(JSON.stringify(dead, null, 2))
else {
  for (const k of dead) console.log(k)
  console.log(`\n${dead.length} dead key${dead.length === 1 ? '' : 's'}${only.length ? ` under ${only.map((o) => (o.ns ? `${o.ns}:${o.key}` : o.key)).join(', ')}` : ''} (scanned ${files.length} files in ${SOURCE_ROOTS.join(', ')}; ${relative(ROOT, LOCALE_DIR)})`)
}
if (strict && dead.length) process.exit(1)
