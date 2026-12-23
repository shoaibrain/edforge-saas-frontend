/**
 * Calendar on the locked v2 design (place `calendar`). The shell renders this
 * page for the roles in `roles.ts` when the v2 switch is on (pages/v2/README.md).
 */
import { v2Role } from '../../../config/nav-v2'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { CalendarPage } from './CalendarPage'

export default function CalendarV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  if (!schoolId || !role) return null
  return <CalendarPage key={schoolId} role={role} />
}
