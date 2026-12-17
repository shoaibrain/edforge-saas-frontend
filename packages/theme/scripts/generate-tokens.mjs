#!/usr/bin/env node
/**
 * Writes packages/theme/src/tokens.css from packages/theme/tokens/tokens.json.
 *
 *   node packages/theme/scripts/generate-tokens.mjs           write the file
 *   node packages/theme/scripts/generate-tokens.mjs --check   fail when it is stale
 *
 * The JSON is a copy of the design language's tokens.json; source.json stamps
 * which copy it is, and the check fails when the two disagree.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'
import { PATHS, readSource, readTokens, renderTokensCss } from '../src/token-themes.mjs'

const CHECK = process.argv.includes('--check')
const { json, sha256 } = readTokens()
const source = readSource()

if (source.sha256 !== sha256) {
  console.error(
    `tokens.json sha256 ${sha256} does not match tokens/source.json (${source.sha256}).\n` +
      'Copy tokens.json from the design language and update source.json with its sha256 and change date.',
  )
  process.exit(1)
}

const css = renderTokensCss(json, source)
const target = relative(process.cwd(), PATHS.css)

if (CHECK) {
  let current = ''
  try {
    current = readFileSync(PATHS.css, 'utf8')
  } catch {
    // missing file: reported as stale below
  }
  if (current !== css) {
    console.error(`${target} differs from tokens.json. Run \`pnpm tokens:generate\` and commit the result.`)
    process.exit(1)
  }
  console.log(`✓ ${target} matches tokens.json`)
} else {
  writeFileSync(PATHS.css, css)
  console.log(`wrote ${target}`)
}
