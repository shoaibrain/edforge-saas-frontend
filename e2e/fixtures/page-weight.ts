/**
 * What opening a page downloads: the gzipped bytes of every script the browser
 * fetched for it, from a cold start. Caps are in e2e/page-weight-budgets.json.
 */
import { gzipSync } from 'node:zlib'
import type { Page } from '@playwright/test'

export interface Script {
  path: string
  kb: number
}

/** Call before page.goto; await the result once the page has settled. */
export function watchScripts(page: Page): () => Promise<Script[]> {
  const bodies: Promise<Script>[] = []
  page.on('response', (res) => {
    const { pathname } = new URL(res.url())
    if (!pathname.endsWith('.js') || !res.ok()) return
    bodies.push(res.body().then((body) => ({ path: pathname, kb: gzipSync(body, { level: 9 }).length / 1024 })))
  })
  return () => Promise.all(bodies)
}

export const totalKb = (scripts: Script[]): number => Math.round(scripts.reduce((n, s) => n + s.kb, 0) * 10) / 10

/** Why a page is over its cap, naming its largest scripts; null when within. */
export function overWeight(page: string, scripts: Script[], capKb: number): string | null {
  const total = totalKb(scripts)
  if (total <= capKb) return null
  const largest = [...scripts].sort((a, b) => b.kb - a.kb).slice(0, 8)
  return [`${page} downloads ${total} KB of scripts, cap ${capKb} KB (e2e/page-weight-budgets.json).`, ...largest.map((s) => `  ${s.kb.toFixed(1)} KB  ${s.path}`)].join('\n')
}
