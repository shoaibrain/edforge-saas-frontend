/**
 * Today on the locked v2 design (place `today`, /home). The shell renders this
 * page for the roles in `roles.ts` when the v2 switch is on (pages/v2/README.md);
 * every other role keeps the live page.
 */
import { useSearch } from '@tanstack/react-router'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useAssigned } from '../../../config/place-assignments'
import { useAcadFlag } from '@edforge/abac'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { placeHref, v2Role, type V2Role } from '../../../config/nav-v2'
import { useOffOffline } from './useOffOffline'
import { LeaderPage, type PlaceHref } from './LeaderPage'
import { AccountantPage } from './AccountantPage'
import { ParentPage } from './ParentPage'
import { StaffLensPage } from './StaffLensPage'
import { TeacherCountdown } from './TeacherCountdown'
import { units } from './roles'
import { StaffPage } from './StaffPage'
import { StudentPage } from './StudentPage'
import { StudentRoomPage } from './StudentRoomPage'
import { TeacherPage } from './TeacherPage'
import { NewSchoolToday } from './NewSchoolToday'

function lensOf(role: V2Role, schoolId: string, busPages: boolean) {
  const href: PlaceHref = (to, params) => placeHref(to, role, params, busPages)
  if (role === 'admin' || role === 'principal') return <NewSchoolToday who={role} schoolId={schoolId}><LeaderPage persona={role} schoolId={schoolId} href={href} /></NewSchoolToday>
  if (role === 'vice-principal') return <LeaderPage persona={role} schoolId={schoolId} href={href} />
  if (role === 'teacher') return <TeacherCountdown schoolId={schoolId}><TeacherPage schoolId={schoolId} href={href} /></TeacherCountdown>
  if (role === 'nurse' || role === 'counselor') return <StaffLensPage lens={role} schoolId={schoolId} href={href} />
  if (role === 'student') return <StudentPage schoolId={schoolId} href={href} />
  if (role === 'accountant') return <AccountantPage schoolId={schoolId} href={href} />
  if (role === 'parent') return <ParentPage schoolId={schoolId} href={href} />
  if (role === 'staff') return <StaffPage schoolId={schoolId} href={(to) => placeHref(to, role)} />
  return null
}

export default function TodayV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  useAssigned()
  const role = v2Role(user, schoolId)
  const { view } = useSearch({ strict: false }) as { view?: string }
  const { isOn } = useFeatureSwitches()
  const busPages = useAcadFlag('acadBusPages')
  const root = useOffOffline()
  if (!schoolId || !role) return null
  if (role === 'student' && view === 'my-room' && isOn('acadResidential') && isOn('acadResidentialFamily')) {
    return <div data-unit="people-residence-student-room"><StudentRoomPage schoolId={schoolId} /></div>
  }
  const unit = Object.entries(units).find(([, list]) => list.includes(role))?.[0]
  // Several views share this address: the root names the one drawn here, which the design gate reads.
  return <div ref={root} data-unit={unit} className="[&_[data-off]]:cursor-default [&_[data-off]]:opacity-45">{lensOf(role, schoolId, busPages)}</div>
}
