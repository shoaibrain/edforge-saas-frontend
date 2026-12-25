/**
 * Today on the locked v2 design (place `today`, /home). The shell renders this
 * page for the roles in `roles.ts` when the v2 switch is on (pages/v2/README.md);
 * every other role keeps the live page.
 */
import { useAssigned } from '../../../config/place-assignments'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { placeHref, v2Role } from '../../../config/nav-v2'
import { LeaderPage } from './LeaderPage'
import { AccountantPage } from './AccountantPage'
import { DriverPage } from './DriverPage'
import { ParentPage } from './ParentPage'
import { StaffPage } from './StaffPage'
import { StudentPage } from './StudentPage'
import { TeacherPage } from './TeacherPage'
import { WardenPage } from './WardenPage'

export default function TodayV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  useAssigned()
  const role = v2Role(user, schoolId)
  if (!schoolId || !role) return null
  if (role === 'admin' || role === 'principal' || role === 'vice-principal') {
    return <LeaderPage persona={role} schoolId={schoolId} href={(to, params) => placeHref(to, role, params)} />
  }
  if (role === 'teacher') return <TeacherPage schoolId={schoolId} href={(to, params) => placeHref(to, role, params)} />
  if (role === 'student') return <StudentPage schoolId={schoolId} href={(to, params) => placeHref(to, role, params)} />
  if (role === 'accountant') return <AccountantPage schoolId={schoolId} href={(to, params) => placeHref(to, role, params)} />
  if (role === 'parent') return <ParentPage schoolId={schoolId} href={(to, params) => placeHref(to, role, params)} />
  if (role === 'driver') return <DriverPage schoolId={schoolId} href={(to) => placeHref(to, role)} />
  if (role === 'warden') return <WardenPage schoolId={schoolId} href={(to) => placeHref(to, role)} />
  if (role === 'staff') return <StaffPage schoolId={schoolId} href={(to) => placeHref(to, role)} />
  return null
}
