#!/usr/bin/env node
/**
 * Keeps design/approved/ (the approved screens CI compares against) in step with map.json.
 *
 *   node scripts/design-parity/sync-approved.mjs            copy every design file a built capture
 *                                                            maps, plus ds/, from DESIGN_REVIEW_DIR
 *                                                            (default /mnt/project-files/design-review/)
 *   node scripts/design-parity/sync-approved.mjs --check    exit 1 when a mapped design is missing
 *
 * The approved design is locked (review 1797537947-1549), so these files change only with an
 * approved erratum. CI has no project folder: without design/approved/ it can't run parity.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '')
const DEST = join(ROOT, 'design/approved')
const SOURCE = process.env.DESIGN_REVIEW_DIR ?? '/mnt/project-files/design-review/'
const map = JSON.parse(readFileSync(join(ROOT, 'scripts/design-parity/map.json'), 'utf8')).screens
const needed = [...new Set(Object.values(map).filter((e) => e.status !== 'not built yet' && e.design).map((e) => e.design))].sort()

if (process.argv.includes('--check')) {
  const missing = needed.filter((d) => !existsSync(join(DEST, d)))
  if (!existsSync(join(DEST, 'ds'))) missing.push('ds/')
  if (missing.length) {
    console.error(`design/approved/ is missing ${missing.length} mapped design file(s); run node scripts/design-parity/sync-approved.mjs:\n  ${missing.join('\n  ')}`)
    process.exit(1)
  }
  console.log(`design/approved/: all ${needed.length} mapped designs present`)
  process.exit(0)
}
if (!existsSync(join(SOURCE, 'screens'))) {
  console.error(`no screens/ in ${SOURCE}; set DESIGN_REVIEW_DIR`)
  process.exit(2)
}
for (const d of needed) {
  mkdirSync(dirname(join(DEST, d)), { recursive: true })
  cpSync(join(SOURCE, d), join(DEST, d))
}
cpSync(join(SOURCE, 'ds'), join(DEST, 'ds'), { recursive: true })
console.log(`design/approved/: ${needed.length} designs + ds/ (${readdirSync(join(DEST, 'ds')).length} files) from ${SOURCE}`)
