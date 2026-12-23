// The app's axios in Chromium's own XHR, configured as the shared client is (baseURL /api,
// JSON by default, a 30 s timeout). It covers what jsdom cannot show, so an axios upgrade that
// changes how bodies and query strings are sent, timeouts or blob downloads fails here (the
// rest is in api-client's axios-contract.test.ts). File uploads do not use axios
// (apps/academics/src/lib/presigned-upload.ts). No app is loaded: routes answer a stand-in page.

import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { test, expect } from '@playwright/test'

const AXIOS_BUNDLE = join(dirname(createRequire(new URL('../../../apps/shell/package.json', import.meta.url)).resolve('axios/package.json')), 'dist/axios.min.js')
const ORIGIN = 'http://client.test'

test.describe('HTTP client in the browser', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>client</title>' }))
    await page.route(`${ORIGIN}/api/save?**`, async (route) => {
      const req = route.request()
      await route.fulfill({ json: { contentType: req.headers()['content-type'] ?? '', body: req.postData(), query: new URL(req.url()).search } })
    })
    await page.route(`${ORIGIN}/api/report.pdf**`, (route) =>
      new URL(route.request().url()).searchParams.get('fail')
        ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ code: 'NO_STUDENTS', message: 'No students' }) })
        : route.request().headers()['accept'] === 'application/pdf'
          ? route.fulfill({ contentType: 'application/pdf', body: Buffer.from('%PDF-1.4 test') })
          : route.fulfill({ contentType: 'text/plain', body: 'JVBERi0=' }),
    )
    await page.route(`${ORIGIN}/api/slow`, async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.fulfill({ json: { ok: true } }).catch(() => undefined)
    })
    await page.goto(`${ORIGIN}/`)
    await page.addScriptTag({ path: AXIOS_BUNDLE })
    await page.evaluate(() => {
      const w = window as unknown as { axios: any; client: any }
      w.client = w.axios.create({ baseURL: '/api', timeout: 30000, headers: { 'Content-Type': 'application/json' } })
    })
  })

  test('sends a body as JSON and drops empty query values @smoke', async ({ page }) => {
    const res = await page.evaluate(async () =>
      (await (window as unknown as { client: any }).client.post('/save', { name: 'Ava', grades: ['9', '10'] }, { params: { schoolId: 's-1', include: 'a,b', order: undefined } })).data,
    )
    expect(res).toEqual({ contentType: 'application/json', body: '{"name":"Ava","grades":["9","10"]}', query: '?schoolId=s-1&include=a,b' })
  })

  test('reads a PDF as a blob, and a refusal as a blob holding the JSON error @smoke', async ({ page }) => {
    const res = await page.evaluate(async () => {
      const { client } = window as unknown as { client: any }
      const pdf = { responseType: 'blob', headers: { Accept: 'application/pdf' } }
      const ok = await client.get('/report.pdf', pdf)
      const refused = await client.get('/report.pdf', { ...pdf, params: { fail: 1 } }).catch((e: any) => e)
      return {
        ok: { isBlob: ok.data instanceof Blob, type: ok.data.type, text: await ok.data.text() },
        refused: { status: refused.response.status, isBlob: refused.response.data instanceof Blob, json: JSON.parse(await refused.response.data.text()) },
      }
    })
    expect(res.ok).toEqual({ isBlob: true, type: 'application/pdf', text: '%PDF-1.4 test' })
    expect(res.refused).toEqual({ status: 422, isBlob: true, json: { code: 'NO_STUDENTS', message: 'No students' } })
  })

  test('a timeout and a cancel reach the page as their own errors @smoke', async ({ page }) => {
    const res = await page.evaluate(async () => {
      const { axios, client } = window as unknown as { axios: any; client: any }
      const timedOut = await client.get('/slow', { timeout: 100 }).catch((e: any) => e)
      const controller = new AbortController()
      const pending = client.get('/slow', { signal: controller.signal })
      setTimeout(() => controller.abort(), 50)
      const cancelled = await pending.catch((e: any) => e)
      return {
        timeout: { code: timedOut.code, isAxiosError: axios.isAxiosError(timedOut), status: timedOut.response?.status ?? null, isCancel: axios.isCancel(timedOut) },
        cancel: { isCancel: axios.isCancel(cancelled), name: cancelled.name },
      }
    })
    expect(res.timeout).toEqual({ code: 'ECONNABORTED', isAxiosError: true, status: null, isCancel: false })
    expect(res.cancel).toEqual({ isCancel: true, name: 'CanceledError' })
  })
})
