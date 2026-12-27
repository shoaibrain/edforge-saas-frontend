/**
 * /academics: the Academics overview. Leaders and teachers get the design's
 * page; everyone else keeps the earlier one until their view is built.
 */
import { usePersonas } from '@edforge/abac'
import { LeaderOverview } from '../components/overview-v2/LeaderOverview'
import { TeacherOverview } from '../components/overview-v2/TeacherOverview'
import { OverviewToday } from './OverviewToday'

const LEADERS = ['admin', 'principal', 'vice-principal']

export function Overview() {
  const personas = usePersonas()
  if (personas.some((p) => LEADERS.includes(p))) return <LeaderOverview />
  return personas.includes('teacher') ? <TeacherOverview /> : <OverviewToday />
}
