/**
 * S1-15: the offline page the service worker falls back to. It must work with
 * nothing else loaded: no external URL, no script (the CSP refuses inline
 * script), both languages, light and dark, and a Retry that needs no JS.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'offline.html')

describe('offline.html (S1-15)', () => {
  it('exists', () => {
    expect(existsSync(FILE)).toBe(true)
  })

  const html = existsSync(FILE) ? readFileSync(FILE, 'utf8') : ''

  it('loads nothing from elsewhere: no URL, no stylesheet or script file, no web font', () => {
    expect(html).not.toMatch(/https?:\/\//i)
    expect(html).not.toMatch(/\/\/[a-z0-9-]+\.[a-z]/i)
    expect(html).not.toMatch(/<link\b/i)
    expect(html).not.toMatch(/<script\b/i)
    expect(html).not.toMatch(/@import|@font-face|url\(/i)
  })

  it('says it in English and Nepali', () => {
    expect(html).toContain('You are offline')
    expect(html).toContain('तपाईं अफलाइन हुनुहुन्छ')
    expect(html).toMatch(/lang="ne"/)
  })

  it('has light and dark colours and the EdForge mark', () => {
    expect(html).toMatch(/@media \(prefers-color-scheme: dark\)/)
    expect(html).toMatch(/<svg[^>]*viewBox="0 0 200 200"/)
  })

  it('retries with a plain GET of the same address', () => {
    expect(html).toMatch(/<form method="get">\s*<button type="submit">Try again/)
  })
})
