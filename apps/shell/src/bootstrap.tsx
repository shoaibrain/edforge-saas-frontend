/**
 * EdForge Shell - Bootstrap
 *
 * The main host application that orchestrates all federated modules.
 * main.tsx imports it statically, so index.html names what a start needs.
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { configureAmplify } from '@edforge/auth'
import { i18nReady, initI18n } from '@edforge/i18n'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { privateAddress } from './lib/private-addresses'
import { installChunkErrorHandlers } from './lib/chunk-error-handler'
import { installCutTextTitles } from './lib/cut-text-titles'
import { installHostingChallengeRecovery } from './lib/hosting-challenge'
import { registerServiceWorker } from './sw/register'
import { listenForInstallPrompt } from './hooks/useInstallPrompt'
import { captureDeviceLanguage } from './lib/settings/language'
import { router } from './router'
import { queryClient } from './lib/query-client'
// index.css imports @edforge/theme itself. Importing the theme again here emitted it
// as a second stylesheet that could load after index.css and override its
// responsive utilities (e.g. list + quick-look grids collapsed to one column).
import '@fontsource-variable/inter/opsz.css'
import './index.css'

// Read the device's language choice before i18n caches the browser's over it.
captureDeviceLanguage()
// Initialize i18n for internationalization (must be before React render)
initI18n()

// Install global chunk load error handlers (stale deployment recovery)
installChunkErrorHandlers()
installCutTextTitles()
installHostingChallengeRecovery()
// Production builds only: the app shell offline, and "New version available" (S1-17, S1-18).
void registerServiceWorker({ onOpenNotice: (path) => router.history.push(path) })
listenForInstallPrompt()

// Initialize AWS Amplify for Cognito authentication
// This must be called before any auth operations
const amplifyConfigured = configureAmplify()
if (amplifyConfigured) {
  console.log('[EdForge] Amplify configured successfully')
} else {
  console.warn('[EdForge] Amplify not configured — authentication will not work')
}

// Bootstrap the application once the first language's strings are in (Nepali is its own chunk).
// A failed fetch still renders, in English, rather than leave the page blank.
void i18nReady()
  .catch(() => undefined)
  .then(render)

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        {/* In dev both load debug scripts from va.vercel-scripts.com, which the e2e host allowlist rejects. */}
        {import.meta.env.PROD && <Analytics beforeSend={privateAddress} />}
        {import.meta.env.PROD && <SpeedInsights beforeSend={privateAddress} />}
      </QueryClientProvider>
    </StrictMode>
  )
}
