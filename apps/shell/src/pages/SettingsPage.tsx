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
import { Navigate, Outlet, useLocation } from '@tanstack/react-router'
import { useShellLayout } from '../hooks/useShellLayout'
import { PhoneSettingsRoot } from './settings/phone/PhoneSettingsRoot'

export default function SettingsPage() {
  const location = useLocation()
  const layout = useShellLayout()
  if (location.pathname.replace(/\/$/, '') !== '/settings') return <Outlet />
  if (layout === 'phone-portrait' || layout === 'phone-landscape') return <PhoneSettingsRoot />
  return <Navigate to="/settings/account" replace />
}
