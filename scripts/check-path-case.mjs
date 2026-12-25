#!/usr/bin/env node
/**
 * Fails when two tracked paths differ only by letter case. macOS and Windows take them as one
 * path, so a build there breaks while Linux passes. A module is imported without its extension,
 * so `Overview.tsx` beside `overview/` counts too.
 */
import { execFileSync } from 'node:child_process'

export function caseClashes(files) {
  const seen = new Map()
  for (const file of files) {
    const parts = file.split('/')
    parts.forEach((part, i) => {
      const name = i === parts.length - 1 ? part.replace(/(\.d)?\.(tsx?|jsx?|mjs|cjs)$/, '') : part
      const spelled = [...parts.slice(0, i), name].join('/')
      const key = spelled.toLowerCase()
      if (!seen.has(key)) seen.set(key, new Map())
      seen.get(key).set(spelled, parts.slice(0, i + 1).join('/'))
    })
  }
  return [...seen.values()].filter((v) => v.size > 1).map((v) => [...v.values()].sort())
}

if (process.argv[1]?.endsWith('check-path-case.mjs')) {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)
  const clashes = caseClashes(files)
  for (const pair of clashes) console.error(`path-case: these differ only by letter case: ${pair.join('  ')}`)
  if (clashes.length) process.exit(1)
  console.log(`path-case: ${files.length} paths, no clash`)
}
