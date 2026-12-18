/**
 * Warm a local dev server before the first test. The dev server answers its
 * readiness URL before the first page has been served, and that first page
 * took longer than a test's 5 s expectations: the first test on each worker
 * failed on the boot loader. One full page load here takes that cost once.
 * Remote targets (preview, live) are already built and are left alone.
 */
import { chromium, type FullConfig } from '@playwright/test'

export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL
  if (!baseURL || !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(baseURL)) return

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH
  const browser = await chromium.launch(executablePath ? { executablePath } : {})
  try {
    const page = await browser.newPage()
    await page.goto(baseURL, { timeout: 120_000 })
    await page.locator('#root > *').first().waitFor({ state: 'attached', timeout: 120_000 })
  } finally {
    await browser.close()
  }
}
