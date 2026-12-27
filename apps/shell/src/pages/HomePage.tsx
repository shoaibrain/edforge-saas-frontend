/**
 * Home Page: Today for staff, the portal Home for students and parents.
 *
 * Staff see Today built from their jobs at the school (Round 4 C-01), at
 * every width: the phone's cards, and from 768 px the same figures in one band.
 * Staff with no school yet see Today's title and, for an admin, the setup row
 * (S9-07). Students go to their portal; parents and unknown roles keep the
 * widget layout (no parent-specific APIs exist yet).
 */

import { Navigate } from '@tanstack/react-router'
import { useAuthStore, getUserRoleCategory } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useTranslation } from '@edforge/i18n'
import { getGreeting } from '../lib/greeting'
import { useOptionalShell } from '../lib/shell-context'
import { phonePersona } from '../lib/phone-persona'
import { NoSchoolToday } from '../components/today/WideToday'
import { TodayPage } from '../components/today/TodayPage'
import {
  DynamicPageLayout,
  GreetingHeader,
  QuickActionsWidget,
} from '../components/dynamic-page'
import { ProfileLoadError } from '../components/layout/ProfileLoadError'

export default function HomePage() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { t } = useTranslation('dashboard')

  const roleCategory = getUserRoleCategory(user, activeSchoolId)
  const firstName = user?.displayName || user?.name?.split(' ')[0]
  // The school's clock, as on every Home header and the Academics overview (#752 CAL-3).
  const shell = useOptionalShell()
  const timeZone = shell?.resolvedSettings?.timezone
  const greeting = getGreeting(firstName, t, timeZone)
  const persona = phonePersona(user, activeSchoolId)

  if (persona) {
    if (!activeSchoolId) return <NoSchoolToday persona={persona} />
    return <TodayPage schoolId={activeSchoolId} />
  }

  // Without the school roles (no connection, or the read failed) it is unknown which Today is theirs.
  if (shell?.profileLoadFailed) return <ProfileLoadError onRetry={shell.retryProfileLoad} />

  // Marks, attendance and classwork are on the student portal.
  if (roleCategory === 'student') return <Navigate to="/student-portal" replace />

  return (
    <DynamicPageLayout
      pageId="home"
      pageType="home"
      header={<GreetingHeader greeting={greeting} />}
      showVisibilityMenu={true}
    >
      <QuickActionsWidget />
    </DynamicPageLayout>
  )
}
