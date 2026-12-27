/**
 * Fees on the locked v2 design (place `family-fees`, /parent-portal/fees). The
 * shell renders this page for the roles in `roles.ts` (pages/v2/README.md);
 * every other role keeps the live page.
 */
import { useAppStore } from '../../../stores/app.store'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { FeesPage } from './FeesPage'

export default function FamilyFeesV2() {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  if (!schoolId) return null
  return (
    <PortalRoleProvider value="Parent">
      <FeesPage schoolId={schoolId} />
    </PortalRoleProvider>
  )
}
