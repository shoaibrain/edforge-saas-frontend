import { defineConfig, devices } from '@playwright/test'

// Run against a served production build: PLAYWRIGHT_BASE_URL=http://localhost:3000.
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH
const sizes = { iphone: devices['iPhone 13'], 'iphone-small': devices['iPhone SE'], ipad: devices['iPad Mini'], 'ipad-landscape': devices['iPad Mini landscape'] }

export default defineConfig({
  testDir: './e2e/webkit',
  globalSetup: './e2e/global-setup.ts',
  outputDir: './e2e/test-results',
  workers: 2,
  reporter: [['list']],
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000', serviceWorkers: 'block' },
  projects: Object.entries(sizes).flatMap(([size, device]) =>
    (['webkit', 'chromium'] as const).map((engine) => ({
      name: `${size}-${engine}`,
      use: {
        ...device,
        browserName: engine,
        ...(engine === 'chromium' && chromiumPath ? { launchOptions: { executablePath: chromiumPath } } : {}),
      },
    })),
  ),
})
