/** The new school's Today while it holds; otherwise the page it was given. */
import type { ReactNode } from 'react'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '../../../lib/shell-context'
import { NewSchoolSetup } from './NewSchoolSetup'
import { useNewSchool } from './useNewSchool'
import { useSchoolClock } from './useSchoolClock'

export function NewSchoolToday({ who, schoolId, href, children }: { who: 'admin' | 'principal'; schoolId: string; href: (to: string) => string | null; children: ReactNode }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = useSchoolClock(settings.timezone)
  const school = useNewSchool(schoolId, today)
  if (school.state === 'ordinary') return children
  return <NewSchoolSetup school={school} who={who} today={today} now={now} href={href} />
}
