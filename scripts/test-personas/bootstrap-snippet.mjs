#!/usr/bin/env node
/**
 * Print the bootstrap (first set-up or reset) to run inside a browser tab signed in to
 * edforge.app as a TEST-tenant admin (devtools console, or an agent's
 * page-script tool). In that page it:
 *   1. refuses unless the signed-in session belongs to a test tenant;
 *   2. makes a random seed and a new account generation, and creates that
 *      generation's agent admin (TenantAdmin) through the app's own /api;
 *   3. finishes the first sign-in and enrols the admin's authenticator (TOTP);
 *   4. creates the other personas at the test school (provision-core.mjs);
 *   5. checks the admin signs in with its authenticator, then deactivates
 *      the agent accounts of earlier generations.
 * The bundle is complete before it is handed over, and the only hand-over is
 * a file, edforge-test-personas-<generation>.txt, in Downloads. Progress (no
 * secrets) is kept in window.__edfReset for an agent to poll.
 * Paste the file's line into the cloud environment's EDFORGE_TEST_PERSONAS
 * variable, then delete the file.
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
  const progress = (step, extra = {}) => { window.__edfReset = { step, at: new Date().toISOString(), ...extra } }
  progress('starting')
  const keys = Object.keys(localStorage).filter((k) => k.startsWith('CognitoIdentityServiceProvider.') && k.endsWith('.LastAuthUser'))
  if (keys.length !== 1) return progress('refused: expected exactly one signed-in EdForge session in this tab'), window.__edfReset
  const clientId = keys[0].split('.')[1]
  const lastUser = localStorage.getItem(keys[0])
  const idToken = localStorage.getItem('CognitoIdentityServiceProvider.' + clientId + '.' + lastUser + '.idToken')
  if (!idToken) return progress('refused: no ID token in this tab'), window.__edfReset
  let claims
  try { claims = await assertTestTenant(idToken, { requireAgentEmail: false }) } catch (err) { return progress(err.message), window.__edfReset }
  if (claims.exp * 1000 < Date.now() + 10 * 60000) return progress('refused: the session expires within 10 minutes; reload the page and run again'), window.__edfReset
  const region = new URL(claims.iss).hostname.split('.')[1]

  const generation = newGeneration()
  const seed = randomSeed()
  const email = personaEmail('admin', generation)
  progress('creating agent admin')
  const res = await fetch('/api/users', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + idToken, 'X-Tenant-Id': claims['custom:tenantId'], 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, firstName: 'Agent', lastName: 'Admin', globalRole: 'TenantAdmin', temporaryPassword: await derivePassword(seed, 'admin', 'temporary') }),
  })
  if (!res.ok) return progress('stopped: creating the agent admin answered HTTP ' + res.status), window.__edfReset

  // From here the account exists: the key is downloaded whatever happens next.
  let totpSecret = ''
  let adminNote = 'authenticator enrolled'
  try {
    const first = await signIn({ region, clientId, username: email, password: await derivePassword(seed, 'admin', 'temporary'), newPassword: await derivePassword(seed, 'admin', 'final') })
    await assertTestTenant(first.IdToken)
    totpSecret = await enrolTotp(region, first.AccessToken)
  } catch (err) {
    totpSecret = err.totpSecret ?? ''
    adminNote = 'authenticator NOT enrolled (' + err.message + ')'
  }
  const bundle = formatBundle({ generation, region, clientId, seed, totpSecret })

  // The one hand-over: a file in Downloads, written once the key is complete.
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([bundle + '\\n'], { type: 'text/plain' }))
  a.download = 'edforge-test-personas-' + generation + '.txt'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  progress('key downloaded; creating personas', { file: a.download, admin: adminNote })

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
  const parsed = parseBundle(bundle)
  let personas
  try {
    personas = await provisionPersonas({ bundle: parsed, call })
  } catch (err) {
    personas = { all: 'FAILED ' + err.message }
  }

  progress('checking the agent admin signs in with its authenticator', { file: a.download, admin: adminNote, personas })
  try {
    await signInPersona(parsed, 'admin')
    personas.admin = 'sign-in ok (with authenticator)'
  } catch (err) {
    personas.admin = 'FAILED ' + err.message
  }

  const allOk = Object.values(personas).every((o) => !String(o).startsWith('FAILED'))
  let retired = 'kept (something failed)'
  if (allOk) {
    try { retired = (await retireOldGenerations({ bundle: parsed, call })) + ' old agent accounts deactivated' } catch (err) { retired = 'FAILED ' + err.message }
  }
  progress(allOk ? 'done' : 'done with failures', { file: a.download, admin: adminNote, personas, oldAccounts: retired })
  return window.__edfReset
`

process.stdout.write(`(async () => {\n${lib}\n${body}\n})()\n`)
