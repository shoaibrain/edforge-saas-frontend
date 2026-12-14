/**
 * /home on typical Nepal 4G and a mid-range phone (#755, spike N-1).
 *
 * Throttles the page through CDP (10 Mbps down, 3 Mbps up, 150 ms RTT, 4x CPU)
 * at a 375x812 viewport, against the same mocked school the request-budget
 * spec uses, and checks the last API response lands inside the time budget
 * (E2E_SLOW_BUDGET_MS, default 5000, the proposed "Home data <= 5.0 s").
 * Mocked server time is near zero, so this measures bundle, parse and the
 * chained request waves; it does not replace a live run.
 *
 * Skipped unless E2E_SLOW_NETWORK=1. Chromium only (CDP).
 */

import { test, expect } from '../fixtures/test'
import { mockSchoolAtScale } from '../fixtures/scale'
import { SCHOOL_DAY, freezeSchoolDay } from '../fixtures/core-routes'

const BUDGET_MS = Number(process.env.E2E_SLOW_BUDGET_MS ?? 5_000)
const QUIET_MS = 1_500
const CAP_MS = 30_000

const NP_4G_TYPICAL = {
  offline: false,
  downloadThroughput: (10 * 1024 * 1024) / 8,
  uploadThroughput: (3 * 1024 * 1024) / 8,
  latency: 150,
}

test.describe('slow network @perf', () => {
  test.skip(process.env.E2E_SLOW_NETWORK !== '1', 'set E2E_SLOW_NETWORK=1 to run')

  test('/home has its data inside the budget on typical Nepal 4G with 4x CPU', async ({ page, context }) => {
    await freezeSchoolDay(page)
    await mockSchoolAtScale(page, 'TenantAdmin', { today: SCHOOL_DAY })
    await page.setViewportSize({ width: 375, height: 812 })

    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', NP_4G_TYPICAL)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

    let inFlight = 0
    let lastApiDone = 0
    const isApi = (url: string) => new URL(url).pathname.startsWith('/api/')
    page.on('request', (r) => {
      if (isApi(r.url())) inFlight++
    })
    const done = (r: { url(): string }) => {
      if (!isApi(r.url())) return
      inFlight = Math.max(0, inFlight - 1)
      lastApiDone = Date.now()
    }
    page.on('requestfinished', done)
    page.on('requestfailed', done)

    const started = Date.now()
    await page.goto('/home')
    while (Date.now() - started < CAP_MS) {
      if (inFlight === 0 && lastApiDone > 0 && Date.now() - lastApiDone >= QUIET_MS) break
      await page.waitForTimeout(250)
    }

    const dataMs = lastApiDone - started
    console.log(`slow 4G /home: data complete at ${dataMs} ms (budget ${BUDGET_MS} ms)`)
    expect(lastApiDone, 'the page made no API request').toBeGreaterThan(0)
    expect(dataMs).toBeLessThanOrEqual(BUDGET_MS)
  })
})
