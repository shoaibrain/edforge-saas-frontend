/**
 * Academics Module Bootstrap
 *
 * Entry point for the Academics federated module.
 * Bootstraps the internal router.
 *
 * Note: StrictMode and QueryClientProvider are handled by the Shell.
 * MFE modules should not wrap in their own providers.
 *
 * The Shell also owns the only <Toaster>. `sonner` is a shared singleton, so
 * every mounted Toaster draws every toast; a second one here would render each
 * toast twice and give screen readers two live regions.
 */

import { RouterProvider } from '@tanstack/react-router'
import { installUnauthorizedHandler } from '@edforge/api-client'
import { router } from './router'

installUnauthorizedHandler()

export function AcademicsModule() {
  return <RouterProvider router={router} />
}

export default AcademicsModule
