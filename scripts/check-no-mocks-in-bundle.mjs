#!/usr/bin/env node
/**
 * Production-bundle assertion: no MSW or mock-fixture code ships in the built output.
 *
 *   node scripts/check-no-mocks-in-bundle.mjs [dir]     dir defaults to apps/shell/dist
 *
 * Scans every text file for MSW runtime markers and fails on a hit; fails too when
 * a mockServiceWorker file is in the output. Data paths that merely contain the
 * word "fixtures" (pilot data) are not markers.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const dir = process.argv[2] ?? join(REPO, 'apps/shell/dist')
if (!existsSync(dir)) {
  console.error(`no-mocks: ${dir} does not exist; build first`)
  process.exit(2)
}

const MARKERS = [
  /mockServiceWorker/,
  /\bsetupWorker\b/,
  /\bsetupServer\b/,
  /@mswjs\//,
  /\[MSW\]/,
  /msw\/(browser|node)/,
  /\bHttpResponse\.(json|text|error)\b/,
  /\bgraphql\.(query|mutation)\(/,
  /__mocks__/,
  /mock-api-server/,
]
const TEXT = /\.(js|mjs|cjs|css|html|json|map|txt)$/

const hits = []
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name)
    if (statSync(p).isDirectory()) walk(p)
    else {
      const rel = relative(dir, p)
      if (/mockServiceWorker/i.test(name)) hits.push(`${rel}: MSW worker script in the output`)
      else if (TEXT.test(name)) {
        const text = readFileSync(p, 'utf8')
        for (const re of MARKERS) if (re.test(text)) hits.push(`${rel}: matches ${re}`)
      }
    }
  }
}
walk(dir)

if (hits.length) {
  console.error('no-mocks: FAIL, mock code in the production bundle\n  ' + hits.join('\n  '))
  process.exit(1)
}
console.log(`no-mocks: clean (${relative(REPO, dir) || dir})`)
