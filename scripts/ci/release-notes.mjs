#!/usr/bin/env node
/**
 * The production gate needs release notes: the uat -> main PR adds or changes a file in
 * docs/releases/ (one per release, named by date, e.g. docs/releases/2026-12-21.md) that says,
 * for the people using EdForge, what changed and what is still behind a flag.
 *
 *   node scripts/ci/release-notes.mjs [<base ref>]     base defaults to origin/main
 * Without git history it accepts any non-empty notes file dated within the last 7 days.
 * On the push build of main itself the base is HEAD, so the release is what the push landed:
 * its notes must be in <tip before the push>..HEAD (HEAD^1..HEAD without the push's event).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const DIR = 'docs/releases'
const rev = (ref) => spawnSync('git', ['rev-parse', '-q', '--verify', `${ref}^{commit}`], { cwd: ROOT, encoding: 'utf8' }).stdout.trim()
const beforePush = () => {
  if (process.env.GITHUB_EVENT_NAME !== 'push') return ''
  try {
    return rev(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).before)
  } catch {
    return ''
  }
}
const asked = process.argv[2] || 'origin/main'
const onItself = rev(asked) && rev(asked) === rev('HEAD')
const base = onItself ? beforePush() || (rev('HEAD^1') ? 'HEAD^1' : asked) : asked
const NAME = /^\d{4}-\d{2}-\d{2}(-[a-z0-9-]+)?\.md$/
const ok = (f) => NAME.test(f.split('/').pop()) && readFileSync(`${ROOT}/${f}`, 'utf8').replace(/^#.*$/gm, '').trim().length > 40

let found = []
const diff = spawnSync('git', ['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`, '--', DIR], { cwd: ROOT, encoding: 'utf8' })
if (diff.status === 0) found = diff.stdout.split('\n').filter(Boolean).filter((f) => existsSync(`${ROOT}/${f}`) && ok(f))
else {
  const week = Date.now() - 7 * 86_400_000
  found = (existsSync(`${ROOT}/${DIR}`) ? readdirSync(`${ROOT}/${DIR}`) : []).map((f) => `${DIR}/${f}`).filter((f) => ok(f) && Date.parse(f.split('/').pop().slice(0, 10)) >= week)
  console.log(`release-notes: no diff against ${base}; checked for notes dated in the last 7 days`)
}
if (!found.length) {
  console.error(`release-notes: none. Add ${DIR}/<yyyy-mm-dd>.md to the release PR: what changed for schools, what stays behind a flag, known gaps.`)
  process.exit(1)
}
console.log(`release-notes: ${found.join(', ')}`)
