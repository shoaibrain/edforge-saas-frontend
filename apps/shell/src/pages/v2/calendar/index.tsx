/**
 * Calendar on the locked v2 design (place `calendar`). The shell renders this
 * page for the roles in `roles.ts` when the v2 switch is on (pages/v2/README.md).
 * Week is built first; the nurse and the parent open on Schedule and the
 * accountant on Month, which come next.
 */
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { v2Role } from '../../../config/nav-v2'
import { CalendarWeekPage } from './CalendarWeekPage'

export default function CalendarV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  if (!schoolId || !role) return null
  return <CalendarWeekPage persona={role} />
}
