#!/usr/bin/env node
/**
 * The design lock (G-1): which approved design files the checks compare against, by sha256.
 *
 *   node scripts/design-lock/lock.mjs fetch [--out <dir>]     get every locked file from the private
 *                                                              design source into <dir> (default
 *                                                              /tmp/design-locked) and check its hash
 *   node scripts/design-lock/lock.mjs check                   the same, writing nothing: exit 1 when a
 *                                                              locked file is missing or has changed
 *   node scripts/design-lock/lock.mjs write <module> --tag <tag> --commit <sha> <file> [<file> …]
 *                                                              lock a module's files as they are now in
 *                                                              the source (only on Shoaib's approval)
 *   node scripts/design-lock/lock.mjs pin                     print "<repo> <commit>": what CI checks out
 *
 * The approved design is private until launch, and this repository is public, so only
 * design.lock.json is committed here: the private design repository and the commit it is pinned
 * to, and per module its tag and the sha256 of each locked file. The files are read at run time
 * from DESIGN_SOURCE_DIR: the design repository built at the pinned commit (CI checks it out with
 * a read-only deploy key), or the project's own copy when an agent runs the gate. A file that
 * changed since its module was locked fails until it is locked again on approval.
 * Output names files and counts only, because CI logs on a public repository are public, and
 * <dir> must be outside the repository so a locked file can never be committed by accident.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The tree under test: this repository, or the one gate.mjs --app names (read as data). */
const ROOT = resolve(process.env.DESIGN_GATE_APP ?? fileURLToPath(new URL('../..', import.meta.url)))
const LOCK = process.env.DESIGN_LOCK_FILE ?? join(ROOT, 'design.lock.json')
const argv = process.argv.slice(2)
const cmd = argv.shift()
const opt = (name, fallback) => (argv.includes(name) ? argv.splice(argv.indexOf(name), 2)[1] : fallback)

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

export function readLock(path = LOCK) {
  if (!existsSync(path)) return { version: 1, modules: {} }
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** Every locked file as { module, tag, path, hash }. Two modules may not lock one path differently. */
export function lockedFiles(lock) {
  const seen = new Map()
  const out = []
  for (const [module, m] of Object.entries(lock.modules ?? {})) {
    for (const [path, hash] of Object.entries(m.files ?? {})) {
      const prev = seen.get(path)
      if (prev && prev.hash !== hash) throw new Error(`design.lock.json: ${path} is locked by ${prev.module} and ${module} with different hashes`)
      if (prev) continue
      seen.set(path, { module, hash })
      out.push({ module, tag: m.tag, path, hash })
    }
  }
  return out
}

/** Reads one design file from DESIGN_SOURCE_DIR, or null when none is set. */
export function source(env = process.env) {
  if (!env.DESIGN_SOURCE_DIR) return null
  const dir = resolve(env.DESIGN_SOURCE_DIR)
  return { name: dir, read: async (path) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path)) : null) }
}

async function run() {
  if (cmd === 'fetch' || cmd === 'check') {
    const lock = readLock()
    const files = lockedFiles(lock)
    if (!files.length) {
      console.log('design lock: no module is locked yet; nothing to fetch')
      return 0
    }
    const src = source() ?? (cmd === 'check' ? source({ DESIGN_SOURCE_DIR: process.env.DESIGN_LOCKED_DIR }) : null)
    if (!src && cmd === 'check') {
      // The fast PR gate has no design checkout: check the lock's shape; design-gate checks the files.
      const bad = [
        !/^[\w.-]+\/[\w.-]+$/.test(lock.design?.repo ?? '') && 'design.repo is not owner/name',
        !/^[0-9a-f]{40}$/.test(lock.design?.commit ?? '') && 'design.commit is not a full 40-character sha',
        ...files.filter((f) => !/^[0-9a-f]{64}$/.test(f.hash ?? '')).map((f) => `${f.path}: hash is not a sha256`),
        ...files.filter((f) => f.path.startsWith('/') || f.path.split('/').includes('..')).map((f) => `${f.path}: not a path inside the design`),
      ].filter(Boolean)
      if (bad.length) {
        console.error(`design lock: design.lock.json is malformed:\n  ${bad.join('\n  ')}`)
        return 1
      }
      console.log(`design lock: ${files.length} locked files well formed; design files not checked here (no checkout), design-gate checks them`)
      return 0
    }
    if (!src) {
      console.error(`design lock: set DESIGN_SOURCE_DIR to the design repository built at ${lock.design?.commit ?? 'its pinned commit'}`)
      return 2
    }
    const out = cmd === 'fetch' ? resolve(opt('--out', '/tmp/design-locked')) : null
    if (out && (out === ROOT || out.startsWith(ROOT + '/'))) {
      console.error(`design lock: ${out} is inside the repository; the approved design is never written here`)
      return 2
    }
    const problems = []
    for (const f of files) {
      const buf = await src.read(f.path)
      if (!buf) problems.push(`${f.path} (${f.module} ${f.tag}): missing from the design source`)
      else if (sha256(buf) !== f.hash) problems.push(`${f.path} (${f.module} ${f.tag}): changed since it was locked; an approved change needs a new lock`)
      else if (out) {
        mkdirSync(dirname(join(out, f.path)), { recursive: true })
        writeFileSync(join(out, f.path), buf)
      }
    }
    const modules = [...new Set(files.map((f) => `${f.module} ${f.tag}`))].join(', ')
    if (problems.length) {
      console.error(`design lock: ${problems.length} of ${files.length} locked files fail (${modules}):\n  ${problems.join('\n  ')}`)
      return 1
    }
    console.log(`design lock: ${files.length} files match (${modules})${out ? `; written to ${out}` : ''}`)
    return 0
  }
  if (cmd === 'pin') {
    const { design } = readLock()
    if (!design?.repo || !design?.commit) {
      console.error('design lock: no design commit is pinned yet')
      return 1
    }
    console.log(`${design.repo} ${design.commit}`)
    return 0
  }
  if (cmd === 'write') {
    const module = argv.shift()
    const tag = opt('--tag')
    const commit = opt('--commit')
    if (!module || !tag || !/^[0-9a-f]{40}$/.test(commit ?? '') || !argv.length) {
      console.error('usage: lock.mjs write <module> --tag <tag> --commit <40-character sha> <file> [<file> …]')
      return 2
    }
    const src = source()
    if (!src) {
      console.error(`design lock: set DESIGN_SOURCE_DIR to the design repository built at ${commit}`)
      return 2
    }
    const files = {}
    for (const path of argv.sort()) {
      const buf = await src.read(path)
      if (!buf) {
        console.error(`design lock: ${path} is not in the design source`)
        return 1
      }
      files[path] = sha256(buf)
    }
    const lock = readLock()
    lock.design = { repo: lock.design?.repo ?? 'shoaibrain/edforge-design-v2', commit }
    lock.modules = { ...lock.modules, [module]: { tag, lockedAt: new Date().toISOString().slice(0, 10), files } }
    lockedFiles(lock)
    writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n')
    console.log(`design lock: ${module} locked at ${tag} (${argv.length} files)`)
    return 0
  }
  console.error('usage: lock.mjs fetch|check|write (see the header)')
  return 2
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().then((code) => process.exit(code), (e) => {
    console.error(`design lock: ${e.message}`)
    process.exit(1)
  })
}
