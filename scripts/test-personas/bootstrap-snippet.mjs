#!/usr/bin/env node
/**
 * Print the one-time bootstrap to run inside a browser tab signed in to
 * edforge.app as a TEST-tenant admin (devtools console, or an agent's
 * page-script tool). In that page it:
 *   1. refuses unless the signed-in session belongs to a test tenant;
 *   2. makes a random seed and creates the agent admin (TenantAdmin) with the
 *      seed's temporary password, through the app's own /api;
 *   3. finishes the first sign-in and enrols the admin's authenticator (TOTP);
 *   4. creates the other personas at the test school (provision-core.mjs);
 *   5. downloads the bundle as a file and shows a button that copies it.
 * The bundle never leaves the page any other way; the script returns a status
 * line only. Paste the bundle into the cloud environment's
 * EDFORGE_TEST_PERSONAS variable.
 *
 *   node scripts/test-personas/bootstrap-snippet.mjs > /tmp/bootstrap.js
 */
import { readFileSync } from 'node:fs'

const inline = (file) =>
  readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/^import [^\n]*\n/gm, '')
    .replace(/^export /gm, '')
const lib = inline('./lib.mjs') + inline('./provision-core.mjs')

const body = `
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('CognitoIdentityServiceProvider.') && k.endsWith('.LastAuthUser'))
  if (keys.length !== 1) return 'Refused: expected exactly one signed-in EdForge session in this tab'
  const clientId = keys[0].split('.')[1]
  const lastUser = localStorage.getItem(keys[0])
  const idToken = localStorage.getItem('CognitoIdentityServiceProvider.' + clientId + '.' + lastUser + '.idToken')
  if (!idToken) return 'Refused: no ID token in this tab'
  let claims
  try { claims = await assertTestTenant(idToken, { requireAgentEmail: false }) } catch (err) { return err.message }
  if (claims.exp * 1000 < Date.now() + 60000) return 'Refused: the session is about to expire; reload the page and run again'
  const region = new URL(claims.iss).hostname.split('.')[1]

  const seed = randomSeed()
  const email = personaEmail('admin')
  const res = await fetch('/api/users', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + idToken, 'X-Tenant-Id': claims['custom:tenantId'], 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, firstName: 'Agent', lastName: 'Admin', globalRole: 'TenantAdmin', temporaryPassword: await derivePassword(seed, 'admin', 'temporary') }),
  })
  if (res.status === 409) return 'Stopped: the agent admin already exists. To rotate, deactivate it in People first, then run again.'
  if (!res.ok) return 'Stopped: creating the agent admin answered HTTP ' + res.status

  // From here the account exists, so the bundle is always delivered, even if a later step fails.
  let totpSecret = ''
  let adminNote = 'admin ready'
  try {
    const first = await signIn({ region, clientId, username: email, password: await derivePassword(seed, 'admin', 'temporary'), newPassword: await derivePassword(seed, 'admin', 'final') })
    await assertTestTenant(first.IdToken)
    totpSecret = await enrolTotp(region, first.AccessToken)
  } catch (err) {
    totpSecret = err.totpSecret ?? ''
    adminNote = 'admin setup incomplete (' + err.message + ')'
  }
  const bundle = formatBundle({ region, clientId, seed, totpSecret })

  // Delivered before anything else can fail: a download that survives until pasted, the
  // clipboard, and this tab's memory (copy it again with navigator.clipboard.writeText(window.__edfTestPersonas)).
  window.__edfTestPersonas = bundle
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bundle], { type: 'text/plain' }))
  a.download = 'edforge-test-personas.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  // The clipboard needs a click, so a button in the page copies the bundle.
  const btn = document.createElement('button')
  btn.textContent = 'Copy the agent test key'
  Object.assign(btn.style, { position: 'fixed', top: '16px', right: '16px', zIndex: 2147483647, padding: '14px 20px', font: '600 16px system-ui', background: '#0a7d32', color: '#fff', border: '0', borderRadius: '10px', cursor: 'pointer' })
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(window.__edfTestPersonas)
      btn.textContent = 'Copied. Paste it into EDFORGE_TEST_PERSONAS'
    } catch {
      btn.textContent = 'Copy failed. Use the downloaded file'
    }
  }
  document.body.appendChild(btn)

  const call = async (method, path, payload) => {
    const r = await fetch('/api' + path, {
      method,
      headers: { Authorization: 'Bearer ' + idToken, 'X-Tenant-Id': claims['custom:tenantId'], 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    })
    const json = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(method + ' ' + path.split('?')[0] + ' -> ' + r.status + ' ' + JSON.stringify(json.message ?? json.code ?? ''))
    return json
  }
  let personas
  try {
    personas = await provisionPersonas({ bundle: parseBundle(bundle), call })
  } catch (err) {
    personas = { all: 'FAILED ' + err.message }
  }
  const summary = Object.entries(personas).map(([p, o]) => p + ': ' + o).join('; ')

  return 'Done: ' + adminNote + '; bundle downloaded as edforge-test-personas.txt and behind the copy button (delete the file after pasting). Personas: ' + summary
`

process.stdout.write(`(async () => {\n${lib}\n${body}\n})()\n`)
