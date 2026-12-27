#!/usr/bin/env node
/**
 * The internal tenant list never ships: the app gets only one-way hashes of it (apps/shell/bundler/
 * internal-tenants.ts). This fails a build whose output holds any listed id as written.
 *
 *   node scripts/check-internal-ids-hidden.mjs <dir>
 *
 * It reads the list as the bundler can: VITE_INTERNAL_TENANT_IDS from the environment and from every
 * .env file Rsbuild's loadEnv reads in apps/shell (production and development modes), all together.
 *
 * It prints pass or fail and how many files it read, never an id or the file that held one, so the
 * build log stays as private as the list.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAW = 'VITE_INTERNAL_TENANT_IDS'
const SHELL = fileURLToPath(new URL('../apps/shell', import.meta.url))

export function listedIds(raw) {
  return (raw ?? '').split(',').map((id) => id.trim()).filter(Boolean)
}

/** Every id the build could be given: the environment's list and each mode's .env files in the shell. */
export async function buildList(shellDir = SHELL, env = process.env) {
  const { loadEnv } = await import(pathToFileURL(createRequire(join(SHELL, 'package.json')).resolve('@rsbuild/core')).href)
  const ids = new Set(listedIds(env[RAW]))
  for (const mode of ['production', 'development']) {
    const loaded = loadEnv({ cwd: shellDir, mode, prefixes: ['VITE_'], processEnv: {} })
    for (const id of listedIds(loaded.parsed[RAW])) ids.add(id)
  }
  return [...ids]
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else yield p
  }
}

/** { read, found }: how many files were read, and whether any holds a listed id. */
export function scan(dir, ids) {
  let read = 0
  let found = false
  for (const f of files(dir)) {
    read++
    if (!found && ids.length) {
      const text = readFileSync(f, 'latin1')
      found = ids.some((id) => text.includes(id))
    }
  }
  return { read, found }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2]
  if (!dir) {
    console.error('usage: check-internal-ids-hidden.mjs <dir>')
    process.exit(2)
  }
  const ids = await buildList()
  const { read, found } = scan(dir, ids)
  if (found) {
    console.error(`  FATAL: internal tenant list: FAIL, a listed id is in the build output (${read} files read)`)
    process.exit(1)
  }
  console.log(`==> Internal tenant list: pass (${ids.length ? 'hashed only' : 'none listed'}, ${read} files read)`)
}
