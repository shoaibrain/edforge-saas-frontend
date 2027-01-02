/**
 * /academics: the Academics overview. Leaders and teachers get the design's
 * page; everyone else keeps the earlier one until their view is built.
 */
import { usePersonas } from '@edforge/abac'
import { LeaderOverview, OverviewRefused } from '../components/overview-v2/LeaderOverview'
import { TeacherOverview } from '../components/overview-v2/TeacherOverview'
import { OverviewToday } from './OverviewToday'

const LEADERS = ['admin', 'principal', 'vice-principal']

export function Overview() {
  const personas = usePersonas()
  if (personas.some((p) => LEADERS.includes(p))) return <LeaderOverview />
  if (personas.includes('teacher')) return <TeacherOverview />
  return personas.length > 0 && personas.every((p) => p === 'nurse') ? <OverviewRefused /> : <OverviewToday />
}
