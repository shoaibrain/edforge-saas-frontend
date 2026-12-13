#!/usr/bin/env node
/**
 * Prints a page script that installs `window.edforgeSeed` in a tab signed in to
 * edforge.app as a test-tenant admin. The runner's guard still refuses any other
 * tenant before its first write.
 *
 *   node scripts/test-seed/page-snippet.mjs > /tmp/seed.js
 *   // in the page: await edforgeSeed({ dryRun: true }).run(['rooms', 'courses'])
 */
import { readFileSync } from 'node:fs'

const inline = (file) =>
  readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import [\s\S]*?from '[^']+'\n/gm, '')
    .replace(/^export /gm, '')

process.stdout.write(`(() => {
${inline('./spec.mjs')}
${inline('./run.mjs')}
function pageApi() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('CognitoIdentityServiceProvider.') && k.endsWith('.LastAuthUser'))
  if (keys.length !== 1) throw new Error('expected exactly one signed-in EdForge session in this tab')
  const clientId = keys[0].split('.')[1]
  const user = localStorage.getItem(keys[0])
  const token = () => localStorage.getItem('CognitoIdentityServiceProvider.' + clientId + '.' + user + '.idToken')
  const tenantId = () => JSON.parse(atob(token().split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))['custom:tenantId']
  return async (method, path, body, extra) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch('/api' + path, {
        method,
        headers: { Authorization: 'Bearer ' + token(), 'X-Tenant-Id': tenantId(), Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra },
        body: body ? JSON.stringify(body) : undefined,
      })
      if ((res.status === 429 || res.status === 503) && method === 'GET' && attempt < 4) { await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); continue }
      if (method !== 'GET') await new Promise((r) => setTimeout(r, 120))
      let parsed = null
      try { parsed = await res.json() } catch {}
      return { status: res.status, body: parsed }
    }
  }
}
window.edforgeSeed = (opts = {}) => createSeed({ api: pageApi(), log: (m) => (window.__seedLog = [...(window.__seedLog ?? []), m]), ...opts })
return 'edforgeSeed installed'
})()
`)
