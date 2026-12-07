/**
 * Home Page: Today for staff, the portal Home for students and parents.
 *
 * Staff see the Today of their role on every width: the phone's cards
 * (#717 §10.2), and on a tablet or desktop the same figures in one band (P-1).
 * Staff with no school yet see Today's title and, for an admin, the setup row
 * (S9-07). Students keep their dashboard; parents and unknown roles keep the
 * widget layout (no parent-specific APIs exist yet).
 */

import { useEffect } from 'react'
import { useAuthStore, getUserRoleCategory } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useHomeStore } from '../stores/home.store'
import { useTranslation } from '@edforge/i18n'
import { getGreeting } from '../lib/greeting'
import { useOptionalShell } from '../lib/shell-context'
import { phonePersona } from '../lib/phone-persona'
import { useShellLayout } from '../hooks/useShellLayout'
import { PhoneToday } from '../components/home/phone/PhoneToday'
import { NoSchoolToday, WideToday } from '../components/today/WideToday'
import {
  DynamicPageLayout,
  GreetingHeader,
  QuickActionsWidget,
} from '../components/dynamic-page'
import { StudentDashboard } from '../components/home/StudentDashboard'

export default function HomePage() {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const setHomeV2Active = useHomeStore((s) => s.setHomeV2Active)
  const { t } = useTranslation('dashboard')

  const roleCategory = getUserRoleCategory(user, activeSchoolId)
  const firstName = user?.displayName || user?.name?.split(' ')[0]
  // The school's clock, as on every Home header and the Academics overview (#752 CAL-3).
  const timeZone = useOptionalShell()?.resolvedSettings?.timezone
  const greeting = getGreeting(firstName, t, timeZone)
  const isV2Role = roleCategory === 'administrator' || roleCategory === 'educator' || roleCategory === 'student'
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const persona = phonePersona(user, activeSchoolId)

  // Signal to Header that V2 home page is active (all V2 roles)
  useEffect(() => {
    if (isV2Role) {
      setHomeV2Active(true)
      return () => setHomeV2Active(false)
    }
  }, [isV2Role, setHomeV2Active])

  if (persona) {
    if (!activeSchoolId) return <NoSchoolToday persona={persona} />
    return phone ? <PhoneToday persona={persona} schoolId={activeSchoolId} /> : <WideToday persona={persona} schoolId={activeSchoolId} />
  }

  if (roleCategory === 'student') {
    return <StudentDashboard schoolId={activeSchoolId} />
  }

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
