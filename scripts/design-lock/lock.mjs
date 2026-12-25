#!/usr/bin/env node
/**
 * The design lock (G-1): which approved design files the checks compare against, by sha256.
 *
 *   node scripts/design-lock/lock.mjs on-main                 refuse a pin move to a commit not on the design's main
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
 * A pull request may move the pin (design-gate.yml checks the pull request out at ../pr): pin then
 * takes the pull request's design.lock.json, and copies it over this tooling's, only when it names
 * the same repository, a newer design version, and no proposal this lock does not already approve.
 * fetch and check then hold the checkout to it: design.json's version is the lock's name, and the
 * lock is exactly what v2.mjs builds from that checkout, so the design files decide the rest.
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
import { execFileSync } from 'node:child_process'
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

const semver = (name) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(name ?? '')?.slice(1).map(Number) ?? null
const newer = (a, b) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/**
 * Why a pull request's lock may not move the pin from `base` (this tooling's), or [] when it may.
 * Same pin: nothing to decide, the pull request's lock is checked against the base pin as before.
 */
export function pinMoveProblems(base, head) {
  const b = base?.design ?? {}
  const h = head?.design ?? {}
  if (!h.commit || h.commit === b.commit) return []
  const problems = []
  if (h.repo !== b.repo) problems.push(`it names the design repository ${h.repo}, not ${b.repo}`)
  if (!/^[0-9a-f]{40}$/.test(h.commit)) problems.push('its commit is not a full 40-character sha')
  const [bv, hv] = [semver(b.name), semver(h.name)]
  if (!hv || !bv || !newer(hv, bv)) problems.push(`its design version ${h.name ?? 'none'} is not newer than ${b.name ?? 'none'}`)
  const approved = new Set(b.approvedProposals ?? [])
  const added = (h.approvedProposals ?? []).filter((k) => !approved.has(k))
  if (added.length) problems.push(`it approves ${added.join(', ')}, which only an approval recorded on uat can do`)
  const held = new Set(b.notApproved ?? [])
  const holds = (h.notApproved ?? []).filter((k) => !held.has(k))
  if (holds.length) problems.push(`it holds ${holds.join(', ')} out of the gate, which only a hold recorded on uat can do`)
  return problems
}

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

/** The checkout is the version the lock names, and the lock is what v2.mjs builds from it. */
/** The commit uat's own lock pins, when the lock on disk names another one (the pin step took a pull request's move). */
function movedFrom(lock) {
  try {
    const committed = JSON.parse(execFileSync('git', ['show', 'HEAD:design.lock.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
    return committed.design?.commit && committed.design.commit !== lock.design?.commit ? committed.design.commit : null
  } catch {
    return null
  }
}

export function onMain(dir, commit) {
  for (const ref of ['origin/main']) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', commit, ref], { cwd: dir, stdio: 'ignore' })
      return true
    } catch {
      // not an ancestor of this ref, or the ref is missing
    }
  }
  return false
}

async function versionProblems(lock, dir) {
  if (lock.version !== 2 || !existsSync(join(dir, 'places/places.json'))) return []
  const problems = []
  const meta = existsSync(join(dir, 'design.json')) ? JSON.parse(readFileSync(join(dir, 'design.json'), 'utf8')) : {}
  if (`v${meta.version}` !== lock.design?.name) problems.push(`design.json says version ${meta.version ?? 'none'}, the lock names ${lock.design?.name ?? 'none'}`)
  if (movedFrom(lock) && !onMain(dir, lock.design.commit)) {
    problems.push(`the pin moves to ${lock.design.commit}, which is not on the design repository's main (or the checkout has no main history to show it)`)
  }
  const { build } = await import('./v2.mjs')
  const record = { repository: lock.design.repo, commit: lock.design.commit, name: lock.design.name, approvedKeys: lock.design.approvedProposals ?? [], notApproved: lock.design.notApproved ?? [] }
  const want = (await build(dir, record)).lock
  // A lock written before `routes` has none; one that has them must hold exactly the places.json's.
  const routesDiffer = ['routes', 'decidedRoutes'].some((k) => lock[k] !== undefined && JSON.stringify(want[k]) !== JSON.stringify(lock[k]))
  if (routesDiffer || JSON.stringify(want.design) !== JSON.stringify(lock.design) || JSON.stringify(want.modules) !== JSON.stringify(lock.modules)) {
    problems.push(`design.lock.json is not what scripts/design-lock/v2.mjs builds from ${lock.design.name} (run it with the lock record)`)
  }
  return problems
}

async function run() {
  if (cmd === 'on-main') {
    // Before anything in the design checkout runs: a pin move must name a commit on the design's main.
    const lock = readLock()
    const dir = process.env.DESIGN_SOURCE_DIR
    if (movedFrom(lock) && !(dir && onMain(dir, lock.design.commit))) {
      console.error(`design lock: the pin moves to ${lock.design.commit}, which is not on the design repository's main (or the checkout has no main history to show it); nothing from that commit runs`)
      return 1
    }
    console.log('design lock: the pinned commit may be built')
    return 0
  }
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
        ...[...(lock.routes ?? []), ...(lock.decidedRoutes ?? [])].filter((h) => !/^[0-9a-f]{64}$/.test(h)).map(() => 'routes: an entry is not a sha256'),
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
    const problems = [...(await versionProblems(lock, src.name))]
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
    const pr = join(process.env.DESIGN_GATE_PR ?? join(ROOT, '../pr'), 'design.lock.json')
    if (existsSync(pr)) {
      const base = readLock()
      const head = readLock(pr)
      const problems = pinMoveProblems(base, head)
      if (problems.length) {
        console.error(`design lock: the pull request moves the pin, and may not:\n  ${problems.join('\n  ')}`)
        return 1
      }
      if (head.design?.commit && head.design.commit !== base.design?.commit) {
        writeFileSync(LOCK, JSON.stringify(head, null, 2) + '\n')
        console.error(`design lock: the pull request moves the pin from ${base.design.name} to ${head.design.name}`)
      }
    }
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
