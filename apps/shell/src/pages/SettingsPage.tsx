/**
 * Settings layout (/settings) — Apple HIG Settings (#711).
 *
 * One list, the settings module config, drives both layouts, so no link
 * appears twice:
 * - Phones: the grouped Settings screen (G1, `phone/PhoneSettingsRoot`). A row
 *   pushes its page, which draws its own "‹ Settings" bar.
 * - Tablet / desktop: the sidebar is the master list and the content pane the
 *   detail, so /settings opens on Your profile (as System Settings opens on
 *   the account pane).
 */
import { lazy, Suspense } from 'react'
import { useBreakpoint } from '@edforge/ui'
import { Navigate, Outlet, useLocation } from '@tanstack/react-router'
import { PhoneSettingsRoot } from './settings/phone/PhoneSettingsRoot'

const YourPicturePage = lazy(() => import('./YourPicturePage'))

export default function SettingsPage() {
  const location = useLocation()
  const layout = useBreakpoint()
  if (location.pathname.replace(/\/$/, '') !== '/settings') return <Outlet />
  // The student-photos place (design: settings/student-photos), at the Settings address.
  if ((location.search as { view?: string } | undefined)?.view === 'student-photos') return <Suspense fallback={null}><YourPicturePage /></Suspense>
  if (layout === 'phone') return <PhoneSettingsRoot />
  return <Navigate to="/settings/account" replace />
}
