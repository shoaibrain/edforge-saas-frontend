import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'
const shouldStartServer = process.env.PLAYWRIGHT_START_SERVER === '1'

// E2E_CAPTURE=1 forces full recording (trace + video + screenshots) for every
// test — for a proof/debug run whose artifacts an operator reviews in the
// trace viewer / HTML report (see docs/testing/agent-e2e-guide.md, "Watching
// the browser"). Default stays lean (on-failure only) so CI is fast.
const capture = process.env.E2E_CAPTURE === '1'

// Vercel Deployment Protection guards Preview URLs behind a Vercel login wall.
// When targeting a protected Preview, pass the project's automation-bypass secret
// (Vercel → Project → Settings → Deployment Protection → Protection Bypass for
// Automation) so Playwright requests clear the wall. No-op for local runs.
const vercelBypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
const bypassHeaders = vercelBypassSecret
  ? {
      'x-vercel-protection-bypass': vercelBypassSecret,
      'x-vercel-set-bypass-cookie': 'true',
    }
  : undefined

export default defineConfig({
  testDir: './e2e/tests',
  outputDir: './e2e/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: capture ? 'on' : 'retain-on-failure',
    video: capture ? 'on' : 'retain-on-failure',
    screenshot: capture ? 'on' : 'only-on-failure',
    ...(bypassHeaders ? { extraHTTPHeaders: bypassHeaders } : {}),
    // Sandboxed agent environments ship a pre-installed Chromium whose
    // revision may not match this Playwright version and forbid downloads —
    // point PLAYWRIGHT_CHROMIUM_PATH at it (e.g. /opt/pw-browsers/chromium).
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
      : {}),
  },
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      threshold: 0.2,
    },
  },
  projects: [
    // Default project — existing invocations (test:e2e, test:e2e:visual,
    // env-gated suites) keep working unchanged. Includes the @seed harness
    // because the test agents' planner/generator setup runs it here.
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      grepInvert: /@phone/,
    },
    // PR gate: critical-path tests only (tagged @smoke, mocked API, fast).
    {
      name: 'smoke',
      use: { ...devices['Desktop Chrome'] },
      grep: /@smoke/,
      grepInvert: /@seed/,
    },
    // Phone gate (#711): @phone specs on a touch phone in portrait and in
    // landscape — the two viewports every mobile PR is measured at.
    {
      name: 'phone-portrait',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      grep: /@phone/,
    },
    {
      name: 'phone-landscape',
      use: { ...devices['Desktop Chrome'], viewport: { width: 727, height: 400 }, isMobile: true, hasTouch: true },
      grep: /@phone/,
    },
    // The smallest phone the designs are checked at (#717 plan §2.7).
    {
      name: 'phone-small',
      use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true },
      grep: /@phone/,
    },
    // Agent-checkable demos on a built deploy (S0-05): the Vercel preview of the
    // integration branch when PREVIEW_URL is set (pass VERCEL_AUTOMATION_BYPASS_SECRET
    // if the preview is protected), else the CI build output on PLAYWRIGHT_BASE_URL.
    // Mocked session + parity school; never a real login or tenant data.
    {
      name: 'preview',
      testDir: './e2e/preview',
      use: { ...devices['Desktop Chrome'], baseURL: process.env.PREVIEW_URL ?? baseURL },
    },
    // Signed-in screenshots for parity evidence (S0-06): routes in e2e/screens/routes.ts
    // at 375 / 820 / 1280 in light and dark → e2e/screens/out/*.png (CI artifact).
    {
      name: 'screens',
      testDir: './e2e/screens',
      use: { ...devices['Desktop Chrome'] },
    },
    // Nightly / on-demand: everything except the agent seed harness.
    {
      name: 'full',
      use: { ...devices['Desktop Chrome'] },
      grepInvert: /@seed|@phone/,
    },
  ],
  webServer: shouldStartServer
    ? {
        command: 'pnpm dev:mvp',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Mocked specs cover charge adjustments (FIN-5.8 / 5.9); a deploy turns them on separately.
        env: {
          ...(process.env as Record<string, string>),
          PUBLIC_FINANCE_CHARGE_ADJUSTMENTS: process.env.PUBLIC_FINANCE_CHARGE_ADJUSTMENTS ?? 'true',
          // Wave-4 academics pages ship dark behind frontend flags; e2e turns them on
          // (non-production builds only, packages/config/src/acad-flags.ts).
          VITE_ACAD_UI_FLAG_OVERRIDES:
            process.env.VITE_ACAD_UI_FLAG_OVERRIDES ??
            JSON.stringify({ acadCourseDetail: 'all', acadOverviewToday: 'all' }),
          // The calendar homes ship behind calendarHomes (packages/config/src/calendar-flags.ts).
          VITE_CALENDAR_UI_FLAG_OVERRIDES: process.env.VITE_CALENDAR_UI_FLAG_OVERRIDES ?? JSON.stringify({ calendarHomes: 'all' }),
        },
      }
    : undefined,
})
