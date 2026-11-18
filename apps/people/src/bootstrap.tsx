/**
 * People Module Bootstrap
 *
 * Entry point for the People federated module.
 * Bootstraps the internal router.
 *
 * Note: StrictMode is handled by the Shell.
 * MFE modules should not wrap in StrictMode.
 *
 * The Shell also owns the only <Toaster>. `sonner` is a shared singleton, so
 * every mounted Toaster draws every toast; a second one here would render each
 * toast twice and give screen readers two live regions.
 */

import { RouterProvider } from '@tanstack/react-router'
import { router } from './router'

export function PeopleModule() {
  return <RouterProvider router={router} />
}

export default PeopleModule
