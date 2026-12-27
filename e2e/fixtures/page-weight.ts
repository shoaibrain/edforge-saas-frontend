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

export interface Load {
  scripts: Script[]
  /** A script that didn't arrive, or an error the page threw: either would make the total too small. */
  failures: string[]
}

/** Call before page.goto; await the result once the page has settled. */
export function watchScripts(page: Page): () => Promise<Load> {
  const bodies: Promise<Script>[] = []
  const failures: string[] = []
  // /_vercel/ scripts exist only on the host, never in a local build.
  const isScript = (url: string) => {
    const { pathname } = new URL(url)
    return pathname.endsWith('.js') && !pathname.startsWith('/_vercel/')
  }
  page.on('response', (res) => {
    if (!isScript(res.url())) return
    const { pathname } = new URL(res.url())
    if (!res.ok()) return void failures.push(`${res.status()} ${pathname}`)
    bodies.push(res.body().then((body) => ({ path: pathname, kb: gzipSync(body, { level: 9 }).length / 1024 })))
  })
  page.on('requestfailed', (req) => {
    if (isScript(req.url())) failures.push(`${req.failure()?.errorText ?? 'failed'} ${new URL(req.url()).pathname}`)
  })
  page.on('pageerror', (error) => failures.push(error.message))
  return async () => ({ scripts: await Promise.all(bodies), failures })
}

export const totalKb = (scripts: Script[]): number => Math.round(scripts.reduce((n, s) => n + s.kb, 0) * 10) / 10

/** Why a page is over its cap, naming its largest scripts; null when within. */
export function overWeight(page: string, scripts: Script[], capKb: number): string | null {
  const total = totalKb(scripts)
  if (total <= capKb) return null
  const largest = [...scripts].sort((a, b) => b.kb - a.kb).slice(0, 8)
  return [`${page} downloads ${total} KB of scripts, cap ${capKb} KB (e2e/page-weight-budgets.json).`, ...largest.map((s) => `  ${s.kb.toFixed(1)} KB  ${s.path}`)].join('\n')
}
