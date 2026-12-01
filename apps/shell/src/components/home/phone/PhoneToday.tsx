import type { PhonePersona } from '../../../lib/phone-persona'
import { AccountantToday } from './AccountantToday'
import { SchoolToday } from './SchoolToday'
import { TeacherToday } from './TeacherToday'

/** The phone's Home for each staff role (HIG spec §10.2). Tablet and desktop keep their dashboards. */
export function PhoneToday({ persona, schoolId }: { persona: PhonePersona; schoolId: string }) {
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
