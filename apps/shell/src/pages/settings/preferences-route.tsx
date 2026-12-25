import { useSearch } from '@tanstack/react-router'
import NotificationSettingsPage from '../v2/notifications'
import PreferencesPage from './preferences'

/** /settings/preferences, and its Notifications section. */
export default function PreferencesRoute() {
  const { view } = useSearch({ strict: false }) as { view?: string }
  return view === 'notifications' ? <NotificationSettingsPage /> : <PreferencesPage />
}
