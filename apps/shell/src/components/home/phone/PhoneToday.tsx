import { useIsPhonePortrait } from '@edforge/ui'
import type { PhonePersona } from '../../../lib/phone-persona'
import { AccountantToday } from './AccountantToday'
import { PortraitToday } from './PortraitToday'
import { SchoolToday } from './SchoolToday'
import { TeacherToday } from './TeacherToday'

/**
 * The phone's Home for each staff role. Upright, the role's card set
 * (#756 §6.1); on its side, the Today homes of #717 §10.2. Tablet and desktop
 * keep their dashboards.
 */
export function PhoneToday({ persona, schoolId }: { persona: PhonePersona; schoolId: string }) {
  const portrait = useIsPhonePortrait()
  if (portrait) return <PortraitToday persona={persona} schoolId={schoolId} />
  switch (persona) {
    case 'teacher':
      return <TeacherToday schoolId={schoolId} />
    case 'principal':
    case 'admin':
      return <SchoolToday schoolId={schoolId} persona={persona} />
    case 'accountant':
      return <AccountantToday schoolId={schoolId} />
  }
}
