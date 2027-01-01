#!/usr/bin/env node
/**
 * Landing-page parity for the production gate: every page a sidebar place opens, captured on the
 * review school for each device and theme its map entry lists, against the approved screen in
 * design/approved/ (scripts/ci/landing-parity.json lists the pages).
 *
 *   node scripts/ci/landing-parity.mjs [--out /tmp/landing-parity] [--record]
 *
 * Each capture must score at least calibration.json `faithful`. A page that does not yet carries a
 * documented gap (`gap`: what differs and the PR or backend ask that closes it) and a `floor` per
 * device/theme: below the pass mark it is reported as a known gap, below its floor it fails (a
 * regression). A page with no capture on uat yet is listed with its gap and checked once mapped.
 * --record writes today's scores as the floors of pages that have a gap (it never lowers a floor).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const argv = process.argv.slice(2)
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '/tmp/landing-parity'
const RECORD = argv.includes('--record')
const LEDGER = join(ROOT, 'scripts/ci/landing-parity.json')
const doc = JSON.parse(readFileSync(LEDGER, 'utf8'))
const map = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8')).screens
const { faithful } = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/calibration.json'), 'utf8'))

if (!process.env.DESIGN_SOURCE_DIR) {
  const sync = spawnSync('node', [join(ROOT, 'scripts/design-parity/sync-approved.mjs'), '--check'], { cwd: ROOT, stdio: 'inherit' })
  if (sync.status !== 0) process.exit(1)
}

const fail = []
const gaps = []
const keys = []
for (const p of doc.pages) {
  for (const k of p.keys ?? []) {
    if (!map[k] || map[k].status === 'not built yet') fail.push(`${p.page}: ${k} is not a built capture in map.json`)
    else keys.push(k)
  }
  if (!(p.keys ?? []).length) {
    if (!p.gap) fail.push(`${p.page}: no capture and no documented gap`)
    else gaps.push(`${p.page}: not captured on this branch: ${p.gap}`)
  }
}

if (keys.length) {
  const rx = `^(?:${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`
  spawnSync('node', [join(ROOT, 'scripts/design-parity/run.mjs'), 'parity', OUT, '--screens', rx, '--themes', 'light,dark'], { cwd: ROOT, stdio: 'inherit', env: process.env })
  const file = join(OUT, 'results.jsonl')
  const rows = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
  const last = new Map(rows.map((r) => [`${r.id}|${r.device}|${r.theme}`, r]))
  for (const p of doc.pages) {
    for (const k of p.keys ?? []) {
      for (const d of map[k]?.devices ?? []) {
        for (const t of map[k]?.themes ?? ['light', 'dark']) {
          const at = `${p.page} ${k} ${d} ${t}`
          const r = last.get(`${k}|${d}|${t}`)
          const floorKey = `${k}|${d}|${t}`
          if (!r || r.error) {
            fail.push(`${at}: no capture${r?.error ? ` (${String(r.error).slice(0, 120)})` : ''}`)
            continue
          }
          if (r.scored === false) continue
          if (r.score >= faithful) continue
          const floor = p.floors?.[floorKey]
          if (RECORD && p.gap) {
            p.floors = { ...(p.floors ?? {}), [floorKey]: Math.max(floor ?? 0, Math.floor(r.score)) }
            gaps.push(`${at}: ${r.score.toFixed(1)} < ${faithful}, floor recorded: ${p.gap}`)
          } else if (!p.gap || floor === undefined) fail.push(`${at}: ${r.score.toFixed(1)} < ${faithful} and no documented gap with a floor`)
          else if (r.score < floor) fail.push(`${at}: ${r.score.toFixed(1)} fell below its floor ${floor} (regression)`)
          else gaps.push(`${at}: ${r.score.toFixed(1)} < ${faithful} (floor ${floor}): ${p.gap}`)
        }
      }
    }
  }
}
if (RECORD) writeFileSync(LEDGER, JSON.stringify(doc, null, 2) + '\n')

console.log(`\n── Landing-page parity (pass mark ${faithful})`)
console.log(gaps.length ? `Known gaps (${gaps.length}):\n  ${gaps.join('\n  ')}` : 'no known gaps')
if (fail.length) console.log(`\nFailures (${fail.length}):\n  ${fail.join('\n  ')}`)
console.log(`\nlanding-parity: ${fail.length ? 'FAIL' : 'pass'} (${keys.length} captures; images in ${OUT})`)
process.exit(fail.length ? 1 : 0)
