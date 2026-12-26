/** The new school's Today while it holds; otherwise the page it was given. */
import type { ReactNode } from 'react'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '../../../lib/shell-context'
import { Countdown, FirstMorning } from './NewSchoolFirstDays'
import { NewSchoolSetup } from './NewSchoolSetup'
import { useNewSchool } from './useNewSchool'
import { useSchoolClock } from './useSchoolClock'

export function NewSchoolToday({ who, schoolId, children }: { who: 'admin' | 'principal'; schoolId: string; children: ReactNode }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = useSchoolClock(settings.timezone)
  const school = useNewSchool(schoolId, today)
  if (school.state === 'ordinary') return children
  if (school.state === 'countdown') return <Countdown school={school} schoolId={schoolId} today={today} now={now} />
  if (school.state === 'first-morning') return <FirstMorning schoolId={schoolId} today={today} now={now}>{children}</FirstMorning>
  return <NewSchoolSetup school={school} who={who} today={today} now={now} />
}
